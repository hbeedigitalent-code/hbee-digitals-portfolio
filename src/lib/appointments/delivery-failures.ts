// src/lib/appointments/delivery-failures.ts
//
// SERVER-ONLY. A correctly signed Calendly delivery that cannot be processed is never dropped:
//
//   1. its content is stored (server-only table, one row per distinct body, repeats counted);
//   2. an admin is told;
//   3. only then is Calendly answered "accepted" (repeating an unreadable delivery cannot help, and a day of failures
//      makes Calendly disable the whole subscription). If 1 or 2 fails, Calendly is asked to deliver it again.
//
// Recovery, from Admin > Appointments: "Process again" (after a fix) or "Mark handled" with a note. Either removes the
// stored content; the retention job removes it after 30 days at the latest.

import { createHash } from 'crypto'
import { createNotification } from '@/lib/notifications/createNotification'
import { parseCalendlyDelivery } from '@/lib/appointments/calendly-webhook'
import { processCalendlyEvent } from '@/lib/appointments/process-event'

if (typeof window !== 'undefined') {
  throw new Error('delivery-failures.ts is server-only and must not be imported by client code')
}

const NOT_SET_UP = new Set(['42P01', '42883', 'PGRST202', 'PGRST205'])
const TABLE = 'appointment_delivery_failures'

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => !!value && typeof value === 'object' && !Array.isArray(value)
const short = (value: unknown, max = 200): string | null => (typeof value === 'string' && value.trim() ? Array.from(value.replace(/\u0000/g, '').trim()).slice(0, max).join('') : null)

function readBody(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'))
  } catch {
    return null
  }
}

export async function recordDeliveryFailure(input: {
  db: any
  rawBody: Buffer
  reason: string
  signedAt: Date
}): Promise<{ ok: true } | { ok: false; status: 500 | 503 }> {
  const body = readBody(input.rawBody)
  const payload = isObject(body) && isObject(body.payload) ? body.payload : {}
  const uri = typeof payload.uri === 'string' && /^https:\/\/api\.calendly\.com\/[A-Za-z0-9_\-./]{1,470}$/.test(payload.uri) ? payload.uri : null

  const { data, error } = await input.db.rpc('record_calendly_failure', {
    p_hash: createHash('sha256').update(input.rawBody).digest('hex'),
    p_reason: input.reason.slice(0, 60),
    p_event: isObject(body) ? short(body.event, 60) : null,
    p_invitee_uri: uri,
    p_payload_base64: input.rawBody.toString('base64'),
    p_signed_at: input.signedAt.toISOString(),
  })
  if (error || !data?.id) {
    const code = (error as { code?: string } | null)?.code ?? 'n/a'
    console.error(`[calendly] failed delivery could not be stored (code=${code})`)
    return { ok: false, status: NOT_SET_UP.has(code) ? 503 : 500 }
  }
  if (data.resolved) return { ok: true }

  const notification = await createNotification({
    scope: 'admin',
    type: 'appointment_delivery_failed',
    title: 'A booking update could not be processed',
    message: 'Calendly sent a booking update that could not be processed. It is saved: open Appointments to review it.',
    entityType: 'calendly_delivery',
    entityId: data.id,
    link: '/admin/appointments#delivery-failures',
  })
  return notification.ok ? { ok: true } : { ok: false, status: 500 }
}

export interface DeliveryFailureSummary {
  id: string
  reason: string
  event: string | null
  attempts: number
  received_at: string
  /** False once the stored content has been removed: it can then only be checked in Calendly and marked handled. */
  can_retry: boolean
  /** Read from the stored content to help find the booking in Calendly. Any of these may be missing. */
  invitee_name: string | null
  invitee_email: string | null
  starts_at: string | null
}

export function describeFailure(row: {
  id: string; reason: string; event: string | null; attempts: number; received_at: string; payload_base64: string | null
}): DeliveryFailureSummary {
  const body = row.payload_base64 ? readBody(Buffer.from(row.payload_base64, 'base64')) : null
  const payload = isObject(body) && isObject(body.payload) ? body.payload : {}
  const scheduled = isObject(payload.scheduled_event) ? payload.scheduled_event : {}
  return {
    id: row.id,
    reason: row.reason,
    event: row.event,
    attempts: row.attempts,
    received_at: row.received_at,
    can_retry: Boolean(row.payload_base64),
    invitee_name: short(payload.name),
    invitee_email: short(payload.email, 320),
    starts_at: short(scheduled.start_time, 40),
  }
}

export type RecoveryResult = { ok: true } | { ok: false; status: 404 | 409 | 410 | 422 | 500 | 503; error: string; code?: string }

async function openFailure(db: any, id: string) {
  return db.from(TABLE).select('id, payload_base64, signed_at, resolved_at').eq('id', id).maybeSingle()
}

async function close(db: any, id: string, userId: string, resolution: 'processed' | 'handled', note: string | null) {
  return db
    .from(TABLE)
    .update({ resolved_at: new Date().toISOString(), resolution, resolution_note: note, resolved_by: userId, payload_base64: null })
    .eq('id', id)
    .is('resolved_at', null)
    .select('id')
    .maybeSingle()
}

const lookupFailure = (error: unknown): RecoveryResult => {
  const code = (error as { code?: string } | null)?.code ?? 'n/a'
  console.error(`[calendly] recovery query failed (code=${code})`)
  return { ok: false, status: NOT_SET_UP.has(code) ? 503 : 500, error: 'The stored update could not be read.' }
}

/** Runs a stored delivery through today's code. Safe to repeat: processing is idempotent. */
export async function retryDeliveryFailure(db: any, id: string, userId: string): Promise<RecoveryResult> {
  const { data: row, error } = await openFailure(db, id)
  if (error) return lookupFailure(error)
  if (!row) return { ok: false, status: 404, error: 'Not found' }
  if (row.resolved_at) return { ok: false, status: 409, error: 'This update has already been resolved.', code: 'resolved' }
  if (!row.payload_base64) {
    return { ok: false, status: 410, error: 'The saved content has expired. Check the booking in Calendly, then mark it handled.', code: 'expired' }
  }

  const delivery = parseCalendlyDelivery(readBody(Buffer.from(row.payload_base64, 'base64')))
  if (delivery.kind !== 'invitee') {
    return { ok: false, status: 422, error: 'It still cannot be read. Check the booking in Calendly, then mark it handled.', code: 'unreadable' }
  }
  const result = await processCalendlyEvent({ db, event: delivery.event, invitee: delivery.invitee, signedAt: new Date(row.signed_at || Date.now()) })
  if (!result.ok) {
    return {
      ok: false,
      status: result.permanent ? 422 : result.status,
      error: result.permanent ? 'It was refused again. Check the booking in Calendly, then mark it handled.' : 'It could not be processed just now. Try again shortly.',
    }
  }

  const closed = await close(db, id, userId, 'processed', null)
  if (closed.error) return lookupFailure(closed.error)
  return { ok: true }
}

export async function markDeliveryFailureHandled(db: any, id: string, userId: string, note: string): Promise<RecoveryResult> {
  const closed = await close(db, id, userId, 'handled', note)
  if (closed.error) return lookupFailure(closed.error)
  if (closed.data) return { ok: true }
  const { data: row, error } = await openFailure(db, id)
  if (error) return lookupFailure(error)
  return row
    ? { ok: false, status: 409, error: 'This update has already been resolved.', code: 'resolved' }
    : { ok: false, status: 404, error: 'Not found' }
}
