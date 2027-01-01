// src/app/api/growth-programme-application/route.ts
//
// PUBLIC endpoint behind the application form on /growth-programme. Same pattern as /api/growth-support-application.
//
// Stored in the existing contact_submissions table, with the column values the other public forms write; `service` marks the row.
// The answers go to the optional `application_answers` column (scripts/growth-programme-answers-01-forward.sql) and, as plain text,
// to `message`. It records an application and nothing else: it does not accept, reject or score anyone, or count places.
//
// ORDER (cheapest rejection first): rate limit → open/closed → honeypot → Turnstile → validation → duplicate check → insert →
// best-effort emails. Once the row exists, no email problem can fail the request.
//
// `error` is a code; the page shows the approved error message, plus `detail` when there is something specific to say.

import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { verifyTurnstileToken, turnstileFailureMessage } from '@/lib/turnstile'
import { checkRateLimitStrict, getTrustedClientIp, rateLimitMessage } from '@/lib/rate-limit'
import { PROGRAMME_SERVICE, buildProgrammeMessage, validateProgrammeApplication } from '@/lib/growth-programme/application'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import { sendProgrammeConfirmation, sendProgrammeNotification } from '@/lib/emails/growth-programme-application'

const HONEYPOT_FIELD = 'hb_extra'
const DUPLICATE_WINDOW_MS = 10 * 60_000
/** What PostgREST and PostgreSQL answer when a named column is not there. */
const MISSING_COLUMN = ['PGRST204', '42703']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const refuse = (status: number, error: string, extra: Record<string, unknown> = {}, headers?: Record<string, string>) =>
  NextResponse.json({ error, ...extra }, { status, headers })

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      console.error('[growth-programme] Supabase environment variables are not set')
      return refuse(500, 'not_saved')
    }

    const rawBody = await req.json().catch(() => null)
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) return refuse(400, 'invalid_body')
    const body = rawBody as Record<string, unknown>

    const clientIp = getTrustedClientIp(req)
    const limit = await checkRateLimitStrict('growth_programme', clientIp)
    if (!limit.available) return refuse(503, 'unavailable')
    if (!limit.ok) {
      return refuse(
        429,
        'rate_limited',
        { detail: rateLimitMessage(limit.retryAfterSeconds) },
        limit.retryAfterSeconds ? { 'Retry-After': String(limit.retryAfterSeconds) } : undefined,
      )
    }

    if (!GROWTH_PROGRAMME.applicationsOpen) return refuse(410, 'closed')

    // Honeypot: a filled trap gets the same answer a real visitor gets, and costs nothing.
    const trap = body[HONEYPOT_FIELD]
    if (typeof trap === 'string' && trap.trim() !== '') return NextResponse.json({ success: true, duplicate: false })

    const turnstile = await verifyTurnstileToken(body.turnstile_token, clientIp)
    if (!turnstile.ok) {
      return refuse(turnstile.reason === 'not-configured' ? 500 : 400, 'security_check', { detail: turnstileFailureMessage(turnstile.reason) })
    }

    // A page opened before the five-step form existed still sends the old questions.
    if ('orders' in body && !('firstOrder' in body)) {
      return refuse(400, 'outdated_form', { detail: 'The application form has been updated. Please refresh this page and apply again.' })
    }

    const validation = validateProgrammeApplication(body)
    if (!validation.ok) return refuse(400, 'invalid_field', { field: validation.field, detail: validation.error })
    const application = validation.value
    const message = buildProgrammeMessage(application)

    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })

    // An IDENTICAL application within ten minutes is acknowledged without a second row or email. Anything changed is stored.
    const { data: recent, error: recentError } = await supabase
      .from('contact_submissions')
      .select('id, website, message, full_name, phone')
      .eq('email', application.email)
      .eq('service', PROGRAMME_SERVICE)
      .gte('created_at', new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString())
      .limit(10)
    // A failed lookup does not block the application: a possible duplicate row is better than a lost one.
    if (recentError) console.warn('[growth-programme] duplicate check failed, storing without it')
    const same = (recent ?? []).some(
      (row: { website?: string | null; message?: string | null; full_name?: string | null; phone?: string | null }) =>
        row.website === application.store &&
        row.message === message &&
        row.full_name === application.name &&
        (row.phone ?? null) === application.phone,
    )
    if (same) return NextResponse.json({ success: true, duplicate: true })

    const row = {
      full_name: application.name,
      email: application.email,
      company: application.answers.store_name,
      phone: application.phone,
      website: application.store,
      service: PROGRAMME_SERVICE,
      message,
      form_type: 'contact',
      source: 'website_contact_form',
      status: 'new',
      is_read: false,
      created_at: new Date().toISOString(),
    }
    const save = (values: Record<string, unknown>) => supabase.from('contact_submissions').insert([values]).select().single()
    let { data: saved, error: dbError } = await save({ ...row, application_answers: application.answers })
    if (dbError && MISSING_COLUMN.includes(dbError.code)) {
      // Nothing was stored. `message` holds every answer, so an application is never lost over the optional column.
      console.error('[growth-programme] application_answers column is missing: run scripts/growth-programme-answers-01-forward.sql')
      ;({ data: saved, error: dbError } = await save(row))
    }

    if (dbError) {
      console.error('[growth-programme] database error:', dbError.message)
      return refuse(500, 'not_saved')
    }

    // Emails: best effort. The application is already saved.
    const submissionId: string | null = saved?.id ? String(saved.id) : null
    const attemptKey = typeof body.submission_key === 'string' && UUID_RE.test(body.submission_key) ? body.submission_key.toLowerCase() : submissionId

    // The address is unverified, so one address gets few confirmations; if that cannot be checked, none is sent.
    const confirm = async () => {
      const allowed = await checkRateLimitStrict('growth_programme_ack', createHash('sha256').update(application.email).digest('hex'))
      if (!allowed.ok) return { ok: false, outcome: 'skipped' as const }
      return sendProgrammeConfirmation(application, attemptKey)
    }
    const [confirmation, notification] = await Promise.allSettled([confirm(), sendProgrammeNotification(application, submissionId)])
    for (const [label, result] of [['confirmation', confirmation], ['team notification', notification]] as const) {
      if (result.status === 'fulfilled' && result.value.ok) continue
      const why = result.status === 'rejected' ? 'threw' : result.value.outcome
      // A missed team notification is an error: the 24-hour reply then depends on someone opening the Admin inbox.
      const log = label === 'team notification' ? console.error : console.warn
      log(`[growth-programme] ${label} not sent (${why}) for submission ${submissionId ?? 'unknown'}; the application is saved`)
    }

    return NextResponse.json({ success: true, duplicate: false })
  } catch (error) {
    console.error('[growth-programme] unexpected error:', error instanceof Error ? error.message : 'unknown error')
    return refuse(500, 'not_saved')
  }
}
