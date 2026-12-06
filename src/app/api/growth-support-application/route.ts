// src/app/api/growth-support-application/route.ts
//
// PUBLIC endpoint behind the application form on /growth-support. It captures a
// LEAD for a possible paid implementation project and nothing else: no scoring,
// merchant, client, account, Growth Review or Growth Profile.
//
// Stored in the existing contact_submissions table with the same column values
// /api/contact, /api/growth-review-request and /api/bfcm-checklist-request
// already write, so the Admin inbox needs no change and no migration is needed.
// `service` marks the row.
//
// ORDER (cheapest rejection first): rate limit → honeypot → Turnstile →
// validation → duplicate check → insert → best-effort email. A failed check
// costs nothing; once the row exists, no email problem can fail the request.
//
// Unlike the other public forms, the rate limit here FAILS CLOSED and uses only
// the IP header Vercel sets (see getTrustedClientIp).

import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { verifyTurnstileToken, turnstileFailureMessage } from '@/lib/turnstile'
import { checkRateLimitStrict, getTrustedClientIp, rateLimitMessage } from '@/lib/rate-limit'
import { comparableStoreKey } from '@/lib/validators/growth-request-payload'
import {
  GROWTH_SUPPORT_CAMPAIGN,
  GROWTH_SUPPORT_SERVICE,
  MESSAGES,
  buildApplicationMessage,
  validateApplication,
} from '@/lib/growth-support/application'
import { sendGrowthSupportAcknowledgementEmail } from '@/lib/emails/growth-support-application-acknowledgement'
import { sendAdminContactNotification } from '@/lib/emails/admin-contact-notification'

const HONEYPOT_FIELD = 'hb_extra'
const DUPLICATE_WINDOW_MS = 10 * 60_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      console.error('[growth-support] Supabase environment variables are not set')
      return NextResponse.json({ error: MESSAGES.server }, { status: 500 })
    }

    const rawBody = await req.json().catch(() => null)
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }
    const body = rawBody as Record<string, unknown>

    const clientIp = getTrustedClientIp(req)
    const limit = await checkRateLimitStrict('growth_support', clientIp)
    if (!limit.available) {
      return NextResponse.json({ error: MESSAGES.unavailable }, { status: 503 })
    }
    if (!limit.ok) {
      return NextResponse.json(
        { error: rateLimitMessage(limit.retryAfterSeconds) },
        { status: 429, headers: limit.retryAfterSeconds ? { 'Retry-After': String(limit.retryAfterSeconds) } : undefined },
      )
    }

    if (!GROWTH_SUPPORT_CAMPAIGN.applicationsOpen) {
      return NextResponse.json({ error: MESSAGES.closed }, { status: 410 })
    }

    // Honeypot: a filled trap gets the same answer a real visitor gets, and costs nothing.
    const trap = body[HONEYPOT_FIELD]
    if (typeof trap === 'string' && trap.trim() !== '') {
      return NextResponse.json({ success: true, duplicate: false })
    }

    const turnstile = await verifyTurnstileToken(body.turnstile_token, clientIp)
    if (!turnstile.ok) {
      return NextResponse.json(
        {
          error: turnstileFailureMessage(turnstile.reason),
          retryable: turnstile.reason === 'expired' || turnstile.reason === 'unreachable',
        },
        { status: turnstile.reason === 'not-configured' ? 500 : 400 },
      )
    }

    const validation = validateApplication(body)
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 })
    const application = validation.value
    const message = buildApplicationMessage(application)

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Duplicate protection: an IDENTICAL application (same email, name, business, store and answers) within ten minutes
    // is acknowledged without a second row or email. A resubmission with anything changed is stored.
    const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString()
    const { data: recent, error: recentError } = await supabase
      .from('contact_submissions')
      .select('id, website, message, full_name, company')
      .eq('email', application.email)
      .eq('service', GROWTH_SUPPORT_SERVICE)
      .gte('created_at', since)
      .limit(10)
    // A failed lookup does not block the application: a possible duplicate row is better than a lost one.
    if (recentError) console.warn('[growth-support] duplicate check failed — storing without it')
    if (!recentError && Array.isArray(recent)) {
      const key = comparableStoreKey(application.store)
      const same = recent.some(
        (row: { website?: string | null; message?: string | null; full_name?: string | null; company?: string | null }) =>
          Boolean(row.website) &&
          comparableStoreKey(row.website as string) === key &&
          row.message === message &&
          row.full_name === application.name &&
          row.company === application.business,
      )
      if (same) return NextResponse.json({ success: true, duplicate: true })
    }

    const { data: inquiry, error: dbError } = await supabase
      .from('contact_submissions')
      .insert([
        {
          full_name: application.name,
          email: application.email,
          company: application.business,
          phone: null,
          website: application.store,
          service: GROWTH_SUPPORT_SERVICE,
          message,
          form_type: 'contact',
          source: 'website_contact_form',
          status: 'new',
          is_read: false,
          created_at: new Date().toISOString(),
        },
      ])
      .select()
      .single()

    if (dbError) {
      console.error('[growth-support] database error:', dbError.message)
      return NextResponse.json({ error: MESSAGES.server }, { status: 500 })
    }

    // Email — best effort. The application is already saved.
    const submissionId: string | null = inquiry?.id ? String(inquiry.id) : null
    const attemptKey = typeof body.submission_key === 'string' && UUID_RE.test(body.submission_key) ? body.submission_key.toLowerCase() : submissionId
    const submittedAt = `${new Date().toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC`
    const source = [application.attribution.utm_source, application.attribution.utm_campaign].filter(Boolean).join(' · ') || null

    // The address is unverified, so one address gets few acknowledgements; if that cannot be checked, none is sent.
    const acknowledge = async () => {
      const allowed = await checkRateLimitStrict('growth_support_ack', createHash('sha256').update(application.email).digest('hex'))
      if (!allowed.ok) return { ok: false, outcome: 'skipped' as const }
      return sendGrowthSupportAcknowledgementEmail({ email: application.email, idempotencyKey: attemptKey })
    }

    const [acknowledgement, notification] = await Promise.allSettled([
      acknowledge(),
      sendAdminContactNotification({
        fullName: application.name,
        email: application.email,
        phone: null,
        company: application.business,
        website: application.store,
        service: GROWTH_SUPPORT_SERVICE,
        message: application.details ?? '',
        isConsultation: false,
        submissionId,
        growthSupport: {
          source,
          submittedAt,
          challenge: application.challenge,
          areas: application.areas.join(', '),
          timing: application.timing,
          budget: application.budget,
        },
      }),
    ])
    for (const [label, result] of [['acknowledgement', acknowledgement], ['admin notification', notification]] as const) {
      if (result.status === 'fulfilled' && result.value.ok) continue
      const why = result.status === 'rejected' ? 'threw' : result.value.outcome
      // A missed staff notification is an error: the lead is only visible in the Admin inbox until someone looks.
      const log = label === 'admin notification' ? console.error : console.warn
      log(`[growth-support] ${label} not sent (${why}) for submission ${submissionId ?? 'unknown'} — application is saved`)
    }

    return NextResponse.json({ success: true, duplicate: false })
  } catch (error) {
    console.error('[growth-support] unexpected error:', error instanceof Error ? error.message : 'unknown error')
    return NextResponse.json({ error: MESSAGES.server }, { status: 500 })
  }
}
