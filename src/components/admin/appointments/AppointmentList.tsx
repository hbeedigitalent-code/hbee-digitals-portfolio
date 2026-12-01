'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CalendarDays, Video } from 'lucide-react'
import {
  APPOINTMENT_OUTCOMES,
  APPOINTMENT_VIEWS,
  BUSINESS_TIME_ZONE,
  OUTCOME_LABEL,
  SEARCH_MAX,
  STATUS_LABEL,
  VIEW_LABEL,
  formatWhen,
  isView,
  safeHttpsUrl,
  type AppointmentSummary,
  type AppointmentView,
} from '@/lib/appointments/model'
import { useAdminUpdates } from '@/components/notifications/useAdminUpdates'
import {
  AdminButton,
  AdminCallout,
  AdminEmptyState,
  AdminErrorState,
  AdminFilterGroup,
  AdminLoadingState,
  AdminPageHeader,
  AdminSearchField,
  AdminStatusBadge,
  AdminToolbar,
  adminBtn,
} from '@/components/admin/ui/AdminUi'
import { FIELD_CLASS, OUTCOME_TONE, STATUS_TONE, formatDay } from './appointment-ui'
import DeliveryFailures from './DeliveryFailures'

/**
 * Consultation appointments. Filtering, search and paging happen on the server (/api/admin/appointments), which
 * verifies session, admin 2FA and active admin membership. Calendly remains the place where calls are booked,
 * moved and canceled; this screen shows what it reported and where each consultation stands.
 */

interface ListPayload {
  appointments: AppointmentSummary[]
  total: number
  page: number
  pageSize: number
  counts: Record<AppointmentView, number>
  summary: { upcoming: number; awaitingOutcome: number; followUpDue: number; retentionOverdue: number; failedDeliveries: number }
}

const EMPTY_VIEW: Record<AppointmentView, { title: string; description: string }> = {
  upcoming: { title: 'No upcoming calls', description: 'New discovery calls appear here when Calendly confirms a booking.' },
  past: { title: 'No past calls yet', description: 'Calls move here once their end time has passed.' },
  canceled: { title: 'No canceled calls', description: 'Bookings canceled in Calendly appear here.' },
  rescheduled: { title: 'No rescheduled calls', description: 'When a call is moved, the original time is kept here and the new time appears under Upcoming.' },
}

const PANEL = 'rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]'

export default function AppointmentList() {
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<AppointmentView>('upcoming')
  const [followUpDue, setFollowUpDue] = useState(false)
  const [outcome, setOutcome] = useState('all')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ListPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ message: string; notSetUp: boolean } | null>(null)
  const latest = useRef(0)
  /** True while a visible (spinner) load is in flight: a background refresh must not take its place. */
  const busy = useRef(false)

  // /admin/appointments?view=past or ?follow_up=due (linked from the dashboard).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requested = params.get('view')
    if (isView(requested)) setView(requested)
    if (params.get('follow_up') === 'due') setFollowUpDue(true)
    setReady(true)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch((previous) => {
        const next = query.trim()
        if (next !== previous) setPage(1)
        return next
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  /** `quiet` is a background refresh: no spinner, and a failure keeps what is already shown. */
  const load = useCallback(
    async (quiet = false) => {
      if (quiet && busy.current) return
      const mine = ++latest.current
      if (!quiet) {
        busy.current = true
        setLoading(true)
      }
      const params = new URLSearchParams({ view, page: String(page) })
      if (outcome !== 'all') params.set('outcome', outcome)
      if (followUpDue) params.set('follow_up', 'due')
      if (search) params.set('q', search)
      try {
        const response = await fetch(`/api/admin/appointments?${params}`, { credentials: 'same-origin' })
        const payload = await response.json().catch(() => null)
        if (mine !== latest.current) return // a newer request owns the screen
        busy.current = false
        if (!response.ok || !Array.isArray(payload?.appointments)) {
          // A denied or failed read is an error, never an empty list.
          if (!quiet) {
            setError({ message: payload?.error || 'Could not load appointments. Please refresh and try again.', notSetUp: payload?.code === 'not_set_up' })
            setData(null)
            setLoading(false)
          }
          return
        }
        setError(null)
        setData(payload as ListPayload)
        setLoading(false)
      } catch {
        if (mine !== latest.current) return
        busy.current = false
        if (quiet) return
        setError({ message: 'Could not reach the server. Check your connection and try again.', notSetUp: false })
        setData(null)
        setLoading(false)
      }
    },
    [view, outcome, followUpDue, search, page],
  )

  useEffect(() => {
    if (ready) void load()
  }, [ready, load])

  useAdminUpdates(() => {
    if (ready) void load(true)
  })

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  // The last item of the last page can disappear (a call moves to Past): step back instead of showing nothing.
  useEffect(() => {
    if (data && page > 1 && data.appointments.length === 0) setPage(Math.min(pages, page - 1))
  }, [data, page, pages])

  const filtered = Boolean(search) || outcome !== 'all' || followUpDue
  const clearFilters = () => {
    setQuery('')
    setSearch('')
    setOutcome('all')
    setFollowUpDue(false)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Clients & delivery"
        title="Appointments"
        description="Discovery calls booked through Calendly. Calls are booked, moved and canceled in Calendly; record the outcome and follow-up here."
      >
        <AdminButton variant="secondary" onClick={() => void load()} disabled={loading}>Refresh</AdminButton>
      </AdminPageHeader>

      {data && data.summary.failedDeliveries > 0 && <DeliveryFailures onChanged={() => void load(true)} />}

      {data && data.summary.retentionOverdue > 0 && (
        <AdminCallout tone="attention" title={`${data.summary.retentionOverdue} record${data.summary.retentionOverdue === 1 ? ' is' : 's are'} past the 12-month retention period`}>
          The daily cleanup has not removed {data.summary.retentionOverdue === 1 ? 'it' : 'them'}. Run the email retry workflow (it performs the cleanup) and check that it succeeds.
        </AdminCallout>
      )}

      {data && !followUpDue && data.summary.followUpDue > 0 && (
        <AdminCallout tone="attention" title={`${data.summary.followUpDue} follow-up${data.summary.followUpDue === 1 ? ' is' : 's are'} due`}>
          <button type="button" className="font-semibold underline underline-offset-4" onClick={() => { setFollowUpDue(true); setPage(1) }}>Show them</button>
        </AdminCallout>
      )}

      <AdminToolbar>
        <AdminSearchField label="Search appointments" value={query} onChange={(value) => setQuery(value.slice(0, SEARCH_MAX))} placeholder="Search name, email or business" />
        <AdminFilterGroup
          label="Show appointments"
          options={APPOINTMENT_VIEWS.map((key) => ({ key, label: VIEW_LABEL[key], count: data?.counts[key] }))}
          value={followUpDue ? ('' as AppointmentView) : view}
          onChange={(key) => { setView(key); setFollowUpDue(false); setPage(1) }}
        />
        <button type="button" aria-pressed={followUpDue} className={adminBtn(followUpDue ? 'accent' : 'secondary', 'sm')} onClick={() => { setFollowUpDue((on) => !on); setPage(1) }}>
          Follow-up due{data ? <> <span className="opacity-70">{data.summary.followUpDue}</span></> : null}
        </button>
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <span>Outcome</span>
          <select className={`${FIELD_CLASS} !w-auto`} value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1) }}>
            <option value="all">All</option>
            {APPOINTMENT_OUTCOMES.map((key) => <option key={key} value={key}>{OUTCOME_LABEL[key]}</option>)}
          </select>
        </label>
      </AdminToolbar>

      {loading ? (
        <AdminLoadingState label="Loading appointments…" />
      ) : error ? (
        error.notSetUp ? (
          <div className={PANEL}>
            <AdminEmptyState icon={<CalendarDays />} title="Appointments are not set up yet" description="The appointment tables have not been added to this database. Bookings still work in Calendly in the meantime." />
          </div>
        ) : (
          <AdminErrorState title="Could not load appointments" message={error.message} onRetry={() => void load()} />
        )
      ) : data && data.appointments.length === 0 ? (
        <div className={PANEL}>
          {filtered ? (
            <AdminEmptyState title="Nothing matches" description="Try a different search or filter." action={<AdminButton variant="secondary" onClick={clearFilters}>Clear filters</AdminButton>} />
          ) : (
            <AdminEmptyState icon={<CalendarDays />} title={EMPTY_VIEW[view].title} description={EMPTY_VIEW[view].description} />
          )}
        </div>
      ) : data ? (
        <>
          <ul aria-label="Appointments" className="space-y-3">
            {data.appointments.map((item) => {
              const meeting = item.status === 'scheduled' && new Date(item.ends_at).getTime() >= Date.now() ? safeHttpsUrl(item.meeting_url) : null
              return (
                <li key={item.id} className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <Link href={`/admin/appointments/${item.id}`} className="break-words text-base font-bold text-[var(--text-primary)] hover:text-[var(--accent)]">
                        {item.invitee_name || 'Name not provided'}
                      </Link>
                      <p className="mt-0.5 break-words text-sm text-[var(--text-secondary)]">{[item.business_name, item.invitee_email].filter(Boolean).join(' · ') || 'No contact details stored'}</p>
                      <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{formatWhen(item.starts_at, item.ends_at, BUSINESS_TIME_ZONE)}</p>
                      {item.invitee_timezone && item.invitee_timezone !== BUSINESS_TIME_ZONE && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">Visitor: {formatWhen(item.starts_at, item.ends_at, item.invitee_timezone)}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {meeting && (
                        <a href={meeting} target="_blank" rel="noopener noreferrer" className={adminBtn('secondary', 'sm')}>
                          <Video aria-hidden="true" className="h-3.5 w-3.5" />Join call
                        </a>
                      )}
                      <Link href={`/admin/appointments/${item.id}`} className={adminBtn('primary', 'sm')}>
                        Open<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <AdminStatusBadge tone={STATUS_TONE[item.status]} dot>{STATUS_LABEL[item.status]}</AdminStatusBadge>
                    <AdminStatusBadge tone={OUTCOME_TONE[item.outcome]}>Outcome: {OUTCOME_LABEL[item.outcome]}</AdminStatusBadge>
                    {item.follow_up_on && <AdminStatusBadge tone="orange">Follow up {formatDay(item.follow_up_on)}</AdminStatusBadge>}
                  </div>
                </li>
              )
            })}
          </ul>
          {pages > 1 && (
            <nav aria-label="Appointment pages" className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--text-muted)]">Page {data.page} of {pages} · {data.total} appointments</p>
              <div className="flex gap-2">
                <AdminButton variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</AdminButton>
                <AdminButton variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</AdminButton>
              </div>
            </nav>
          )}
        </>
      ) : null}
    </div>
  )
}
