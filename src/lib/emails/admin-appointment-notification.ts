// src/lib/emails/admin-appointment-notification.ts
//
// Internal notification to the team when a Calendly booking is made, moved or canceled. Calendly already sends the
// visitor their own confirmation, so nothing is sent to the visitor from here.
//
// The queued event holds only the change and the appointment id. The booking is read when the email is sent, so a
// retried email never carries stale or duplicated personal data in the queue.

import { Resend } from 'resend'
import { getPrivilegedClient } from '@/lib/admin-api-auth'
import { BUSINESS_TIME_ZONE, formatWhen, safeHttpsUrl } from '@/lib/appointments/model'
import {
  renderEmail,
  deliver,
  emailFrom,
  supportEmail,
  type EmailBlock,
  type EmailSendResult,
} from '@/lib/emails/layout'

if (typeof window !== 'undefined') {
  throw new Error('admin-appointment-notification.ts is server-only and must not be imported by client code')
}

export type AppointmentEmailChange = 'booked' | 'rescheduled' | 'canceled'

export const APPOINTMENT_SUBJECT: Record<AppointmentEmailChange, string> = {
  booked: 'New discovery call booked — Hbee Digitals',
  rescheduled: 'Discovery call rescheduled — Hbee Digitals',
  canceled: 'Discovery call canceled — Hbee Digitals',
}

const HEADING: Record<AppointmentEmailChange, string> = {
  booked: 'New discovery call booked',
  rescheduled: 'Discovery call rescheduled',
  canceled: 'Discovery call canceled',
}

export interface AppointmentEmailRecord {
  id: string
  invitee_name: string
  invitee_email: string
  business_name: string | null
  starts_at: string
  ends_at: string
  invitee_timezone: string | null
  meeting_url: string | null
  location_text: string | null
  status: string
  cancel_reason: string | null
  canceled_by: string | null
}

const COLUMNS =
  'id, invitee_name, invitee_email, business_name, website_url, starts_at, ends_at, invitee_timezone, meeting_url, location_text, status, cancel_reason, canceled_by, rescheduled_from_invitee_uri'

/** Subject and both bodies. Pure apart from the configured site origin. */
export function renderAdminAppointmentNotification(
  change: AppointmentEmailChange,
  record: AppointmentEmailRecord & { website_url?: string | null },
  previousStart?: { starts_at: string; ends_at: string } | null,
) {
  const visitorZone = record.invitee_timezone
  const meeting = safeHttpsUrl(record.meeting_url)
  const rows = [
    { label: 'Name', value: record.invitee_name || 'Not provided' },
    { label: 'Business', value: record.business_name || 'Not provided' },
    { label: 'Email', value: record.invitee_email || 'Not provided' },
    { label: 'Website', value: record.website_url || '' },
    {
      label: change === 'rescheduled' ? 'New date and time' : 'Date and time',
      value: formatWhen(record.starts_at, record.ends_at, BUSINESS_TIME_ZONE),
    },
    { label: 'Previous time', value: previousStart ? formatWhen(previousStart.starts_at, previousStart.ends_at, BUSINESS_TIME_ZONE) : '' },
    {
      label: 'Visitor time zone',
      value: visitorZone ? `${visitorZone} (${formatWhen(record.starts_at, record.ends_at, visitorZone)})` : 'Not provided',
    },
    {
      label: 'Meeting link',
      value: change === 'canceled' ? '' : meeting || record.location_text || 'Not provided yet — check the calendar invitation',
    },
    { label: 'Canceled by', value: change === 'canceled' ? record.canceled_by || '' : '' },
  ].filter((row) => row.value)

  const blocks: EmailBlock[] = []
  // The queue may deliver late: say so when the booking has since changed.
  if (change !== 'canceled' && record.status !== 'scheduled') {
    blocks.push({
      type: 'callout',
      title: 'This booking has since changed',
      text: `It is now marked ${record.status}. Open the appointment for the current details.`,
    })
  }
  blocks.push({ type: 'facts', rows })
  if (change === 'canceled' && record.cancel_reason) {
    blocks.push({ type: 'callout', title: 'Reason given', text: record.cancel_reason })
  }

  const subject = APPOINTMENT_SUBJECT[change]
  const { html, text } = renderEmail({
    preheader: `${HEADING[change]}: ${record.invitee_name || 'a prospect'}`,
    eyebrow: 'Consultation booking',
    heading: HEADING[change],
    blocks,
    cta: { label: 'Open the appointment', url: `/admin/appointments/${record.id}` },
    reason: 'You are receiving this because a discovery call was booked or changed through Calendly.',
    supportEmail: supportEmail(),
  })
  return { subject, html, text }
}

export async function sendAdminAppointmentNotification(input: {
  change: AppointmentEmailChange
  appointmentId: string
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn('Resend API key not configured - skipping appointment notification')
    return { ok: false, outcome: 'skipped', reason: 'resend_not_configured' }
  }

  const db = getPrivilegedClient()
  if (!db) return { ok: false, outcome: 'skipped', reason: 'no-service-role' }

  const { data: record, error } = await db.from('appointments').select(COLUMNS).eq('id', input.appointmentId).maybeSingle()
  if (error) return { ok: false, outcome: 'failed', reason: 'appointment_lookup_failed' }
  // A deleted record can never be rendered: the registry treats this reason as permanent.
  if (!record) return { ok: false, outcome: 'failed', reason: 'payload_incomplete' }

  let previous: { starts_at: string; ends_at: string } | null = null
  if (input.change === 'rescheduled' && record.rescheduled_from_invitee_uri) {
    const { data } = await db
      .from('appointments')
      .select('starts_at, ends_at')
      .eq('calendly_invitee_uri', record.rescheduled_from_invitee_uri)
      .maybeSingle()
    previous = data ?? null
  }

  const recipient = process.env.ADMIN_NOTIFICATION_EMAIL || 'hello@hbeedigitals.com'
  const subject = APPOINTMENT_SUBJECT[input.change]

  return deliver(
    'admin-appointment-notification',
    async () => {
      const { html, text } = renderAdminAppointmentNotification(input.change, record, previous)
      return new Resend(apiKey).emails.send(
        { from: emailFrom(), to: recipient, subject, html, text },
        { idempotencyKey: `admin-appointment:${input.change}:${input.appointmentId}` },
      )
    },
    { templateSlug: 'admin-appointment', recipientEmail: recipient, subject },
  )
}
