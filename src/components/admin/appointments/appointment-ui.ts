// Badge colours shared by the appointment list and detail screens.

import type { AdminTone } from '@/components/admin/ui/AdminUi'
import type { AppointmentOutcome, AppointmentStatus } from '@/lib/appointments/model'

export const STATUS_TONE: Record<AppointmentStatus, AdminTone> = {
  scheduled: 'blue',
  rescheduled: 'amber',
  canceled: 'red',
}

export const OUTCOME_TONE: Record<AppointmentOutcome, AdminTone> = {
  pending: 'neutral',
  completed: 'green',
  no_show: 'amber',
  follow_up: 'orange',
  qualified: 'green',
  not_a_fit: 'neutral',
}

export const FIELD_CLASS =
  'w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]'

/** A calendar date stored as YYYY-MM-DD, shown without shifting it into another day. */
export function formatDay(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
}
