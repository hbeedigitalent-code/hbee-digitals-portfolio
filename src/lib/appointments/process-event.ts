// src/lib/appointments/process-event.ts
//
// SERVER-ONLY. What happens after a delivery has been authenticated and parsed.
//
//   1. apply_calendly_event()   one database transaction: idempotent, order independent, classifies the change
//   2. admin notification       once per appointment and change (createNotification's own idempotency key)
//   3. team email               queued once per appointment and change (outbox event key)
//   4. mark the delivery processed
//   5. attempt the email now; a failure stays queued for the existing retry worker
//
// A failure in 1-4 answers with an error so Calendly delivers again. The retry finds the delivery unfinished and
// completes it; the two idempotency keys make sure nothing is announced twice.

import { createNotification } from '@/lib/notifications/createNotification'
import { enqueueEmail, deliverQueuedEvent } from '@/lib/emails/outbox'
import { formatWhen } from '@/lib/appointments/model'
import type { InviteeEvent, NormalizedInvitee } from '@/lib/appointments/calendly-webhook'

if (typeof window !== 'undefined') {
  throw new Error('process-event.ts is server-only and must not be imported by client code')
}

export const APPOINTMENT_EMAIL_TEMPLATE = 'admin-appointment'
export type AppointmentChange = 'booked' | 'rescheduled' | 'canceled'

const NOTIFICATION: Record<AppointmentChange, { type: string; title: string; verb: string }> = {
  booked: { type: 'appointment_booked', title: 'New consultation booked', verb: 'booked a discovery call for' },
  rescheduled: { type: 'appointment_rescheduled', title: 'Consultation rescheduled', verb: 'moved their discovery call to' },
  canceled: { type: 'appointment_canceled', title: 'Consultation canceled', verb: 'canceled the discovery call set for' },
}

const NOT_SET_UP = new Set(['42P01', '42883', 'PGRST202', 'PGRST205'])
const DUE_EMAIL_RETRIES = 2

export type ProcessResult =
  | { ok: true; change: AppointmentChange | 'none'; duplicate: boolean }
  /** `permanent` marks data the database will refuse every time: the caller keeps the delivery instead of asking again. */
  | { ok: false; status: 500 | 503; stage: 'apply' | 'notification' | 'email_queue' | 'mark'; permanent?: boolean }

export function teamRecipient(): string {
  return process.env.ADMIN_NOTIFICATION_EMAIL || 'hello@hbeedigitals.com'
}

export function appointmentEmailKey(change: AppointmentChange, appointmentId: string): string {
  return `appointment_${change}:${appointmentId}`
}

export async function processCalendlyEvent(input: {
  db: any
  event: InviteeEvent
  invitee: NormalizedInvitee
  signedAt: Date
}): Promise<ProcessResult> {
  const { db, event, invitee, signedAt } = input

  const { data, error } = await db.rpc('apply_calendly_event', {
    p_event: event,
    p_invitee: invitee,
    p_signed_at: signedAt.toISOString(),
  })
  if (error || !data) {
    const code = (error as { code?: string } | null)?.code ?? 'n/a'
    console.error(`[calendly] apply failed (code=${code})`)
    // SQLSTATE class 22 (bad data) and 23 (constraint), except a unique violation, which a repeat resolves.
    const permanent = /^2[23]/.test(code) && code !== '23505'
    return { ok: false, status: NOT_SET_UP.has(code) ? 503 : 500, stage: 'apply', permanent }
  }

  const change = data.change as AppointmentChange | 'none'
  const duplicate = data.duplicate === true
  const appointmentId = data.appointment_id as string | null

  // Already finished, or nothing to announce (for example the old half of a reschedule).
  if (data.state === 'processed' || change === 'none' || !appointmentId) {
    return { ok: true, change, duplicate }
  }

  const wording = NOTIFICATION[change]
  const who = invitee.business_name ? `${invitee.name || 'A prospect'} (${invitee.business_name})` : invitee.name || 'A prospect'
  const notification = await createNotification({
    scope: 'admin',
    type: wording.type,
    title: wording.title,
    message: `${who} ${wording.verb} ${formatWhen(invitee.starts_at, invitee.ends_at)}.`,
    entityType: 'appointment',
    entityId: appointmentId,
    link: `/admin/appointments/${appointmentId}`,
  })
  if (!notification.ok) return { ok: false, status: 500, stage: 'notification' }

  const eventKey = appointmentEmailKey(change, appointmentId)
  const queued = await enqueueEmail({
    eventKey,
    templateSlug: APPOINTMENT_EMAIL_TEMPLATE,
    recipientEmail: teamRecipient(),
    // Identifiers only. The template reads the booking when it sends.
    payload: { change, appointmentId },
  })
  if (!queued.ok) return { ok: false, status: 500, stage: 'email_queue' }

  const { error: markError } = await db
    .from('appointment_webhook_events')
    .update({ state: 'processed', processed_at: new Date().toISOString() })
    .eq('dedupe_key', `${event}:${invitee.invitee_uri}`)
  if (markError) {
    console.error(`[calendly] could not mark delivery processed (code=${(markError as { code?: string }).code ?? 'n/a'})`)
    return { ok: false, status: 500, stage: 'mark' }
  }

  // The delivery is complete. What follows is an early attempt only; the queue owns the email from here.
  await deliverQueuedEvent(eventKey)
  await retryDueAppointmentEmails(db, eventKey)

  return { ok: true, change, duplicate }
}

/**
 * The scheduled worker runs once a day. Booking activity also gives a couple of overdue appointment emails another
 * chance, through the same exclusive claim. Best effort: it can never fail a delivery.
 */
async function retryDueAppointmentEmails(db: any, justSent: string): Promise<void> {
  try {
    const { data, error } = await db
      .from('email_events')
      .select('event_key')
      .eq('template_slug', APPOINTMENT_EMAIL_TEMPLATE)
      .eq('status', 'pending')
      .lte('next_attempt_at', new Date().toISOString())
      .neq('event_key', justSent)
      .limit(DUE_EMAIL_RETRIES)
    if (error || !Array.isArray(data)) return
    for (const row of data) await deliverQueuedEvent(row.event_key)
  } catch {
    // The daily worker still covers these rows.
  }
}
