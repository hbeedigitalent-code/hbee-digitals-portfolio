'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  APPOINTMENT_OUTCOMES,
  BUSINESS_TIME_ZONE,
  NOTES_MAX,
  OUTCOME_LABEL,
  STATUS_LABEL,
  formatWhen,
  safeHttpsUrl,
  type AppointmentDetail as Appointment,
  type AppointmentOutcome,
  type LinkedAppointment,
} from '@/lib/appointments/model'
import { useAdminUpdates } from '@/components/notifications/useAdminUpdates'
import {
  AdminButton,
  AdminCallout,
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminFacts,
  AdminLoadingState,
  AdminNotice,
  AdminPageHeader,
  AdminSection,
  AdminStatusBadge,
  adminBtn,
} from '@/components/admin/ui/AdminUi'
import { FIELD_CLASS, OUTCOME_TONE, STATUS_TONE, formatDay } from './appointment-ui'
import RetentionPanel from './RetentionPanel'

/**
 * One consultation. Booking details come from Calendly and are read only here; the outcome, notes and follow-up
 * date are the team's own and are saved through /api/admin/appointments/[id].
 */

interface Form {
  outcome: AppointmentOutcome
  notes: string
  followUp: string
  /** The saved version this form was filled from; a save is refused if someone else has saved since. */
  version: string | null
}

const formFrom = (a: Appointment): Form => ({ outcome: a.outcome, notes: a.internal_notes, followUp: a.follow_up_on ?? '', version: a.internal_updated_at })

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/

function LinkedCall({ label, item }: { label: string; item: LinkedAppointment }) {
  return (
    <p className="text-sm text-[var(--text-secondary)]">
      {label}{' '}
      <Link href={`/admin/appointments/${item.id}`} className="font-semibold text-[var(--accent)] underline underline-offset-4">
        {formatWhen(item.starts_at, null, BUSINESS_TIME_ZONE)}
      </Link>{' '}
      ({STATUS_LABEL[item.status].toLowerCase()})
    </p>
  )
}

export default function AppointmentDetail({ id }: { id: string }) {
  const router = useRouter()
  const [appointment, setAppointment] = useState<Appointment | null>(null)
  const [previous, setPrevious] = useState<LinkedAppointment | null>(null)
  const [next, setNext] = useState<LinkedAppointment | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string; reload?: boolean } | null>(null)
  const dirtyRef = useRef(false)
  /** Raised by each save, so a background refresh that started earlier cannot bring back the older version. */
  const saves = useRef(0)

  const dirty = Boolean(
    appointment && form &&
      (form.outcome !== appointment.outcome || form.notes !== appointment.internal_notes || form.followUp !== (appointment.follow_up_on ?? '')),
  )
  dirtyRef.current = dirty

  /** `quiet` refreshes booking details in the background; unsaved edits are never overwritten by it. */
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) {
        setState('loading')
        setNotice(null)
      }
      const startedAt = saves.current
      try {
        const response = await fetch(`/api/admin/appointments/${encodeURIComponent(id)}`, { credentials: 'same-origin' })
        const payload = await response.json().catch(() => null)
        if (quiet && startedAt !== saves.current) return
        if (response.status === 404) {
          setState('missing')
          return
        }
        if (!response.ok || !payload?.appointment) {
          if (!quiet) {
            setLoadError(payload?.error || 'Could not load the appointment. Please try again.')
            setState('error')
          }
          return
        }
        const keepEdits = quiet && dirtyRef.current
        // With unsaved edits the old version number is kept too, so a conflicting save is still caught.
        setAppointment((current) =>
          keepEdits && current
            ? { ...payload.appointment, outcome: current.outcome, internal_notes: current.internal_notes, follow_up_on: current.follow_up_on }
            : payload.appointment,
        )
        if (!keepEdits) setForm(formFrom(payload.appointment))
        setPrevious(payload.previous ?? null)
        setNext(payload.next ?? null)
        setState('ready')
      } catch {
        if (quiet) return
        setLoadError('Could not reach the server. Check your connection and try again.')
        setState('error')
      }
    },
    [id],
  )

  useEffect(() => {
    void load()
  }, [load])

  useAdminUpdates(() => {
    if (!saving) void load(true)
  })

  // Leaving with unsaved notes asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form || saving) return
    setSaving(true)
    setNotice(null)
    try {
      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: form.outcome,
          internal_notes: form.notes,
          follow_up_on: form.followUp || null,
          expected_internal_updated_at: form.version,
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.appointment) {
        setNotice({ tone: 'error', text: payload?.error || 'The changes could not be saved.', reload: response.status === 409 })
        return
      }
      saves.current += 1
      setAppointment(payload.appointment)
      setForm(formFrom(payload.appointment))
      setNotice({ tone: 'success', text: 'Saved.' })
    } catch {
      setNotice({ tone: 'error', text: 'Could not reach the server. Your changes are still here; try saving again.' })
    } finally {
      setSaving(false)
    }
  }

  const breadcrumbs = (name: string) => [{ label: 'Appointments', href: '/admin/appointments' }, { label: name }]

  if (state === 'loading') return <AdminCard><AdminLoadingState label="Loading the appointment…" /></AdminCard>
  if (state === 'missing') {
    return (
      <AdminCard>
        <AdminEmptyState title="Appointment not found" description="It may have been removed." action={<AdminButton variant="secondary" href="/admin/appointments">Back to appointments</AdminButton>} />
      </AdminCard>
    )
  }
  if (state === 'error' || !appointment || !form) {
    return <AdminCard><AdminErrorState title="Could not load the appointment" message={loadError} onRetry={() => void load()} /></AdminCard>
  }

  const name = appointment.invitee_name || 'Name not provided'
  const upcoming = appointment.status === 'scheduled' && new Date(appointment.ends_at).getTime() >= Date.now()
  const meeting = safeHttpsUrl(appointment.meeting_url)
  const website = safeHttpsUrl(appointment.website_url)
  const reschedule = safeHttpsUrl(appointment.reschedule_url)
  const cancel = safeHttpsUrl(appointment.cancel_url)
  const attribution = [
    { label: 'Source', value: appointment.utm_source },
    { label: 'Medium', value: appointment.utm_medium },
    { label: 'Campaign', value: appointment.utm_campaign },
    { label: 'Content', value: appointment.utm_content },
  ].filter((item) => item.value)

  return (
    <div className="space-y-6">
      <AdminPageHeader
        breadcrumbs={breadcrumbs(name)}
        title={name}
        description={formatWhen(appointment.starts_at, appointment.ends_at, BUSINESS_TIME_ZONE)}
        meta={
          <>
            <AdminStatusBadge tone={STATUS_TONE[appointment.status]} dot>{STATUS_LABEL[appointment.status]}</AdminStatusBadge>
            <AdminStatusBadge tone={OUTCOME_TONE[appointment.outcome]}>Outcome: {OUTCOME_LABEL[appointment.outcome]}</AdminStatusBadge>
            {appointment.follow_up_on && <AdminStatusBadge tone="orange">Follow up {formatDay(appointment.follow_up_on)}</AdminStatusBadge>}
          </>
        }
        actions={
          upcoming && meeting ? (
            <a href={meeting} target="_blank" rel="noopener noreferrer" className={adminBtn('primary')}>Join call</a>
          ) : undefined
        }
      />

      {appointment.status === 'canceled' && (
        <AdminCallout tone="warn" title={`Canceled${appointment.canceled_by ? ` by ${appointment.canceled_by}` : ''}${appointment.canceled_at ? ` on ${formatWhen(appointment.canceled_at, null, BUSINESS_TIME_ZONE)}` : ''}`}>
          {appointment.cancel_reason ? `Reason given: ${appointment.cancel_reason}` : 'No reason was given.'}
        </AdminCallout>
      )}
      {appointment.status === 'rescheduled' && (
        <AdminCallout tone="warn" title="This time was replaced">
          {next ? <LinkedCall label="The call is now" item={next} /> : 'The new booking has not arrived from Calendly yet.'}
        </AdminCallout>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <AdminSection id="call" title="Call" description="Reported by Calendly. Times are shown for the team and for the visitor.">
            <AdminFacts
              items={[
                { label: 'Team time', value: formatWhen(appointment.starts_at, appointment.ends_at, BUSINESS_TIME_ZONE) },
                { label: 'Visitor time', value: appointment.invitee_timezone ? formatWhen(appointment.starts_at, appointment.ends_at, appointment.invitee_timezone) : null },
                { label: 'Visitor time zone', value: appointment.invitee_timezone },
                // A canceled or replaced time has no call to join, so its link is not offered.
                ...(appointment.status === 'scheduled' ? [{ label: 'Meeting link', value: meeting, href: meeting ?? undefined, external: true }] : []),
                ...(appointment.location_text && appointment.location_text !== meeting ? [{ label: 'Location', value: appointment.location_text }] : []),
                { label: 'Event type', value: appointment.event_name },
              ]}
            />
            {previous && <div className="mt-4"><LinkedCall label="Moved from" item={previous} /></div>}
            {upcoming && (reschedule || cancel) && (
              <div className="mt-5 border-t border-[var(--border)] pt-4">
                <div className="flex flex-wrap gap-2">
                  {reschedule && <a href={reschedule} target="_blank" rel="noopener noreferrer" className={adminBtn('secondary', 'sm')}>Reschedule in Calendly</a>}
                  {cancel && <a href={cancel} target="_blank" rel="noopener noreferrer" className={adminBtn('danger', 'sm')}>Cancel in Calendly</a>}
                </div>
                <p className="mt-2 text-xs text-[var(--text-muted)]">These open the visitor&apos;s own Calendly links. Changes made there apply to the real booking and notify the visitor.</p>
              </div>
            )}
          </AdminSection>

          <AdminSection id="prospect" title="Prospect">
            <AdminFacts
              items={[
                { label: 'Name', value: appointment.invitee_name },
                { label: 'Email', value: appointment.invitee_email, href: EMAIL.test(appointment.invitee_email) ? `mailto:${appointment.invitee_email}` : undefined },
                { label: 'Business', value: appointment.business_name },
                { label: 'Website', value: appointment.website_url, href: website ?? undefined, external: true },
              ]}
            />
          </AdminSection>

          <AdminSection id="answers" title="Booking answers">
            {appointment.booking_answers.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No answers were provided with this booking.</p>
            ) : (
              <dl className="space-y-4">
                {appointment.booking_answers.map((item, index) => (
                  <div key={`${item.question}-${index}`}>
                    <dt className="text-xs font-semibold text-[var(--text-muted)]">{item.question}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--text-primary)]">{item.answer}</dd>
                  </div>
                ))}
              </dl>
            )}
          </AdminSection>

          {attribution.length > 0 && (
            <AdminSection id="attribution" title="How they arrived" description="Campaign labels Calendly recorded with the booking.">
              <AdminFacts items={attribution} />
            </AdminSection>
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <AdminSection id="follow-up" title="Consultation follow-up" description="Visible to the Hbee team only. Saving here changes nothing in Calendly.">
            <form onSubmit={save} className="space-y-4">
              <label className="block text-sm font-semibold text-[var(--text-primary)]">
                Outcome
                <select className={`${FIELD_CLASS} mt-1.5 font-normal`} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value as AppointmentOutcome })}>
                  {APPOINTMENT_OUTCOMES.map((key) => <option key={key} value={key}>{OUTCOME_LABEL[key]}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[var(--text-primary)]">
                Follow-up date
                <input type="date" className={`${FIELD_CLASS} mt-1.5 font-normal`} value={form.followUp} onChange={(e) => setForm({ ...form, followUp: e.target.value })} />
              </label>
              <label className="block text-sm font-semibold text-[var(--text-primary)]">
                Internal notes
                <textarea rows={8} maxLength={NOTES_MAX} className={`${FIELD_CLASS} mt-1.5 font-normal`} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              <p className="text-xs text-[var(--text-muted)]">{form.notes.length} of {NOTES_MAX} characters</p>

              {notice && <AdminNotice tone={notice.tone}>{notice.text}</AdminNotice>}

              <div className="flex flex-wrap items-center gap-2">
                <AdminButton type="submit" variant="primary" disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save follow-up'}</AdminButton>
                {notice?.reload && <AdminButton variant="secondary" onClick={() => void load()}>Reload saved version</AdminButton>}
                {dirty && !saving && <span className="text-xs text-[var(--text-muted)]">Unsaved changes</span>}
              </div>
            </form>
          </AdminSection>

          <RetentionPanel
            appointment={appointment}
            version={form.version}
            onSaved={(updated) => {
              saves.current += 1
              setAppointment(updated)
              // Unsaved follow-up edits stay in the form; they now apply to the version just saved.
              setForm((current) => (current && dirtyRef.current ? { ...current, version: updated.internal_updated_at } : formFrom(updated)))
            }}
            onDeleted={() => {
              dirtyRef.current = false
              router.push('/admin/appointments')
            }}
          />
        </div>
      </div>
    </div>
  )
}
