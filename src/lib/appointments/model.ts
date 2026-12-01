// src/lib/appointments/model.ts
//
// Consultation appointments: the shared vocabulary and validation rules. Pure (no I/O, no secrets), so the server and
// the Admin screens use exactly the same labels, views and limits.
//
// TWO SEPARATE THINGS, on purpose:
//   status   what Calendly says happened to the booking. Written only by verified webhook deliveries.
//   outcome  what Hbee records about the consultation. Written only by an admin.

export const APPOINTMENT_STATUSES = ['scheduled', 'rescheduled', 'canceled'] as const
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  rescheduled: 'Rescheduled',
  canceled: 'Canceled',
}

export const APPOINTMENT_OUTCOMES = ['pending', 'completed', 'no_show', 'follow_up', 'qualified', 'not_a_fit'] as const
export type AppointmentOutcome = (typeof APPOINTMENT_OUTCOMES)[number]

export const OUTCOME_LABEL: Record<AppointmentOutcome, string> = {
  pending: 'Pending',
  completed: 'Completed',
  no_show: 'No-show',
  follow_up: 'Follow-up required',
  qualified: 'Qualified opportunity',
  not_a_fit: 'Not a fit',
}

/** The Admin list tabs. "Past" is a scheduled call whose end time has passed. */
export const APPOINTMENT_VIEWS = ['upcoming', 'past', 'canceled', 'rescheduled'] as const
export type AppointmentView = (typeof APPOINTMENT_VIEWS)[number]

export const VIEW_LABEL: Record<AppointmentView, string> = {
  upcoming: 'Upcoming',
  past: 'Past',
  canceled: 'Canceled',
  rescheduled: 'Rescheduled',
}

export const PAGE_SIZE = 20
export const NOTES_MAX = 5000
/** Records are deleted this long after the scheduled call (public Privacy Policy and purge_expired_appointments()). */
export const RETENTION_MONTHS = 12
export const HOLD_REASON_MIN = 10
export const HOLD_REASON_MAX = 500
/** A hold is reviewed at least once a year: it cannot be dated further ahead than this. */
export const HOLD_MAX_DAYS = 366
export const SEARCH_MAX = 80

/** The team's own time zone. The visitor's time zone is shown beside it. */
export const BUSINESS_TIME_ZONE = 'Africa/Lagos'

export interface BookingAnswer {
  question: string
  answer: string
}

export interface AppointmentSummary {
  id: string
  status: AppointmentStatus
  outcome: AppointmentOutcome
  invitee_name: string
  invitee_email: string
  business_name: string | null
  starts_at: string
  ends_at: string
  invitee_timezone: string | null
  meeting_url: string | null
  follow_up_on: string | null
}

export interface AppointmentDetail extends AppointmentSummary {
  event_name: string | null
  website_url: string | null
  booking_answers: BookingAnswer[]
  location_type: string | null
  location_text: string | null
  reschedule_url: string | null
  cancel_url: string | null
  canceled_at: string | null
  canceled_by: string | null
  canceler_type: string | null
  cancel_reason: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
  internal_notes: string
  internal_updated_at: string | null
  retention_hold_reason: string | null
  retention_hold_until: string | null
  retention_hold_set_at: string | null
  created_at: string
  updated_at: string
}

export interface LinkedAppointment {
  id: string
  starts_at: string
  status: AppointmentStatus
}

// Explicit column lists: a column added later is not exposed by accident.
export const LIST_COLUMNS =
  'id, status, outcome, invitee_name, invitee_email, business_name, starts_at, ends_at, invitee_timezone, meeting_url, follow_up_on'

export const DETAIL_COLUMNS =
  `${LIST_COLUMNS}, event_name, website_url, booking_answers, location_type, location_text, reschedule_url, cancel_url, ` +
  'canceled_at, canceled_by, canceler_type, cancel_reason, utm_source, utm_medium, utm_campaign, utm_content, ' +
  'internal_notes, internal_updated_at, retention_hold_reason, retention_hold_until, retention_hold_set_at, created_at, updated_at'

export function isStatus(value: unknown): value is AppointmentStatus {
  return typeof value === 'string' && (APPOINTMENT_STATUSES as readonly string[]).includes(value)
}

export function isOutcome(value: unknown): value is AppointmentOutcome {
  return typeof value === 'string' && (APPOINTMENT_OUTCOMES as readonly string[]).includes(value)
}

export function isView(value: unknown): value is AppointmentView {
  return typeof value === 'string' && (APPOINTMENT_VIEWS as readonly string[]).includes(value)
}

/** A link safe to render or email: absolute https, no spaces, quotes or angle brackets (mirrors the database check). */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || text.length > 1000 || !/^https:\/\/[^\s<>"']+$/.test(text)) return null
  try {
    return new URL(text).protocol === 'https:' ? text : null
  } catch {
    return null
  }
}

/** "Tue, 2 Mar 2027, 15:00–15:30 GMT+1". An unknown time zone falls back to the team's. */
export function formatWhen(startsAt: string, endsAt: string | null, timeZone: string | null = BUSINESS_TIME_ZONE): string {
  const start = new Date(startsAt)
  if (Number.isNaN(start.getTime())) return 'Time unavailable'
  const end = endsAt ? new Date(endsAt) : null

  const render = (zone: string) => {
    const date = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(start)
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    const zoneName =
      new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' }).formatToParts(start).find((p) => p.type === 'timeZoneName')?.value ?? zone
    const until = end && !Number.isNaN(end.getTime()) ? `–${clock.format(end)}` : ''
    return `${date}, ${clock.format(start)}${until} ${zoneName}`
  }

  try {
    return render(timeZone || BUSINESS_TIME_ZONE)
  } catch {
    return render(BUSINESS_TIME_ZONE)
  }
}

/**
 * Search text reduced to letters, numbers, spaces and `@ . _ -`. Everything the query filter syntax could read as
 * structure (commas, brackets, quotes, wildcards, backslashes) is removed rather than escaped.
 */
export function sanitizeSearch(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s@._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_MAX)
    .trim()
}

export interface InternalUpdate {
  outcome?: AppointmentOutcome
  internal_notes?: string
  follow_up_on?: string | null
  retention_hold_reason?: string | null
  retention_hold_until?: string | null
}

/** The moment a record becomes due for deletion: the scheduled end of the call plus the retention period. */
export function retentionDue(endsAt: string): Date {
  const due = new Date(endsAt)
  due.setUTCMonth(due.getUTCMonth() + RETENTION_MONTHS)
  return due
}

/** Ended before this moment = past retention. */
export function retentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS)
  return cutoff
}

export type InternalUpdateResult =
  | { ok: true; update: InternalUpdate; expected: string | null }
  | { ok: false; error: string }

const INTERNAL_KEYS = ['outcome', 'internal_notes', 'follow_up_on', 'retention_hold_reason', 'retention_hold_until', 'expected_internal_updated_at']

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= '2020-01-01' && value <= '2100-01-01'
}

/**
 * The only fields an admin may change. Anything else in the body (a status, a time, an email address) is refused, so a
 * Calendly-controlled value can never be edited here. `expected_internal_updated_at` is the version the admin was
 * looking at, so two people cannot silently overwrite each other's notes.
 */
export function parseInternalUpdate(body: unknown, now: Date = new Date()): InternalUpdateResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Invalid request.' }
  const input = body as Record<string, unknown>
  if (Object.keys(input).some((key) => !INTERNAL_KEYS.includes(key))) {
    return { ok: false, error: 'Only the outcome, notes, follow-up date and retention hold can be changed here. Booking details are managed in Calendly.' }
  }

  const update: InternalUpdate = {}
  if ('outcome' in input) {
    if (!isOutcome(input.outcome)) return { ok: false, error: 'Choose a valid outcome.' }
    update.outcome = input.outcome
  }
  if ('internal_notes' in input) {
    if (typeof input.internal_notes !== 'string') return { ok: false, error: 'Notes must be text.' }
    const notes = input.internal_notes.replace(/\u0000/g, '')
    if (Array.from(notes).length > NOTES_MAX) return { ok: false, error: `Notes can be at most ${NOTES_MAX} characters.` }
    update.internal_notes = notes
  }
  if ('follow_up_on' in input) {
    const date = input.follow_up_on
    if (date === null || date === '') update.follow_up_on = null
    else if (typeof date === 'string' && isCalendarDate(date)) update.follow_up_on = date
    else return { ok: false, error: 'Enter a valid follow-up date.' }
  }
  if ('retention_hold_reason' in input || 'retention_hold_until' in input) {
    const reason = input.retention_hold_reason
    const until = input.retention_hold_until
    if (reason === null && until === null) {
      update.retention_hold_reason = null
      update.retention_hold_until = null
    } else {
      const text = typeof reason === 'string' ? reason.replace(/\u0000/g, '').trim() : ''
      if (Array.from(text).length < HOLD_REASON_MIN || Array.from(text).length > HOLD_REASON_MAX) {
        return { ok: false, error: `Document why the record must be kept (${HOLD_REASON_MIN} to ${HOLD_REASON_MAX} characters).` }
      }
      const today = now.toISOString().slice(0, 10)
      const latest = new Date(now.getTime() + HOLD_MAX_DAYS * 86400000).toISOString().slice(0, 10)
      if (typeof until !== 'string' || !isCalendarDate(until) || until <= today || until > latest) {
        return { ok: false, error: 'Choose a review date after today and within the next 12 months.' }
      }
      update.retention_hold_reason = text
      update.retention_hold_until = until
    }
  }
  if (Object.keys(update).length === 0) return { ok: false, error: 'Nothing to save.' }

  const expected = input.expected_internal_updated_at
  if (expected !== null && typeof expected !== 'string') return { ok: false, error: 'Reload the appointment and try again.' }
  if (typeof expected === 'string' && Number.isNaN(Date.parse(expected))) return { ok: false, error: 'Reload the appointment and try again.' }

  return { ok: true, update, expected }
}
