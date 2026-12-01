// src/app/api/webhooks/calendly/route.ts
//
// POST — Calendly webhook receiver (invitee.created, invitee.canceled).
//
// AUTHENTICATION is the Calendly-Webhook-Signature header, verified over the RAW body before anything is parsed. No
// session, cookie or API key is involved, and nothing a browser says about a booking reaches this table: a booking
// exists here only because Calendly signed it.
//
// RESPONSES
//   200  accepted (including duplicates and ignored event types; a signed delivery that cannot be processed is accepted
//        only after it has been stored for recovery and an admin told — see delivery-failures.ts)
//   401  missing, wrong or expired signature (one generic message)
//   413  body too large
//   500  could not finish (or could not store a failure); Calendly delivers again and processing resumes safely
//   503  not configured (no signing key, no database access, or the migration has not been applied)
//
// LOGGING. Outcomes and error codes only. Never the body, the header, a name, an email address or the key.

import { NextResponse } from 'next/server'
import { getPrivilegedClient } from '@/lib/admin-api-auth'
import { SIGNATURE_HEADER, parseCalendlyDelivery, verifyCalendlySignature } from '@/lib/appointments/calendly-webhook'
import { processCalendlyEvent } from '@/lib/appointments/process-event'
import { recordDeliveryFailure } from '@/lib/appointments/delivery-failures'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_BODY_BYTES = 256 * 1024

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** The event the owner's setup tool sends. It stores nothing and reports whether this deployment can take bookings. */
const SETUP_CHECK_EVENT = 'hbee.setup_check'

/** Yes/no facts only, for a correctly signed request. Real reads, not counts: a missing table is silent on a count. */
async function readiness(): Promise<Record<string, string>> {
  const db = getPrivilegedClient()
  let database = 'not_configured'
  if (db) {
    const checks = await Promise.all([
      db.from('appointments').select('id').limit(1),
      db.from('appointment_webhook_events').select('dedupe_key').limit(1),
      db.from('appointment_delivery_failures').select('id').limit(1),
    ])
    database = checks.every((check: { error: unknown }) => !check.error) ? 'ready' : 'not_ready'
  }
  return {
    database,
    email: process.env.RESEND_API_KEY && process.env.NEXT_PUBLIC_SITE_URL ? 'configured' : 'not_configured',
    worker: (process.env.CRON_SECRET?.length ?? 0) >= 16 ? 'configured' : 'not_configured',
  }
}

export async function POST(request: Request) {
  try {
    const signingKey = process.env.CALENDLY_WEBHOOK_SIGNING_KEY?.trim()
    if (!signingKey) {
      console.error('[calendly] CALENDLY_WEBHOOK_SIGNING_KEY is not configured')
      return reply(503, { error: 'Not configured' })
    }

    const declared = Number(request.headers.get('content-length') || 0)
    if (declared > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' })
    const rawBody = Buffer.from(await request.arrayBuffer())
    if (rawBody.length > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' })

    const signature = verifyCalendlySignature({ header: request.headers.get(SIGNATURE_HEADER), rawBody, signingKey })
    if (!signature.ok) {
      console.warn(`[calendly] delivery refused (${signature.reason})`)
      return reply(401, { error: 'Invalid signature' })
    }

    let body: unknown = null
    try {
      body = JSON.parse(rawBody.toString('utf8'))
    } catch {
      body = null
    }
    const delivery = parseCalendlyDelivery(body)

    // How old the signature was on arrival. Retries logged here are the evidence for tightening the replay window.
    const age = Math.max(0, Math.floor((Date.now() - signature.signedAt.getTime()) / 1000))

    if (delivery.kind === 'unsupported') {
      const setupCheck = (body as { event?: unknown } | null)?.event === SETUP_CHECK_EVENT
      return reply(200, { ok: true, ignored: true, ...(setupCheck ? await readiness() : {}) })
    }

    const db = getPrivilegedClient()
    if (!db) {
      console.error('[calendly] privileged client unavailable')
      return reply(503, { error: 'Not configured' })
    }

    /** Stores a delivery that cannot be processed; "accepted" is answered only once it is safely held. */
    const hold = async (reason: string) => {
      const held = await recordDeliveryFailure({ db, rawBody, reason, signedAt: signature.signedAt })
      if (!held.ok) return reply(held.status, { error: 'Could not process' })
      console.error(`[calendly] signed delivery held for recovery (${reason}) signature_age_s=${age}`)
      return reply(200, { ok: true, held: true })
    }

    if (delivery.kind === 'invalid') return await hold(delivery.reason)

    const result = await processCalendlyEvent({ db, event: delivery.event, invitee: delivery.invitee, signedAt: signature.signedAt })
    if (!result.ok) {
      if (result.permanent) return await hold('database_rejected')
      console.error(`[calendly] ${delivery.event} not finished (stage=${result.stage}) signature_age_s=${age}`)
      return reply(result.status, { error: 'Could not process' })
    }

    console.info(`[calendly] ${delivery.event} change=${result.change} duplicate=${result.duplicate} signature_age_s=${age}`)
    return reply(200, { ok: true })
  } catch (error) {
    console.error(`[calendly] unexpected error: ${error instanceof Error ? error.name : 'unknown'}`)
    return reply(500, { error: 'Could not process' })
  }
}
