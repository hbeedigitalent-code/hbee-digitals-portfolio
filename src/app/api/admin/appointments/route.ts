// src/app/api/admin/appointments/route.ts
//
// GET — consultation appointments, for active 2FA-verified admins only. Filtering, counting and paging happen in the
// database. Request input is limited to a view, an outcome, a follow-up flag, a page number and sanitized search text.
//   ?summary=1  returns the counts only (used by the Admin dashboard).

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { appointmentFailure, appointmentReply } from '@/lib/appointments/api'
import {
  APPOINTMENT_VIEWS,
  BUSINESS_TIME_ZONE,
  LIST_COLUMNS,
  PAGE_SIZE,
  isOutcome,
  isView,
  retentionCutoff,
  sanitizeSearch,
  type AppointmentView,
} from '@/lib/appointments/model'

export const dynamic = 'force-dynamic'

/** The status / time condition that defines each tab. */
function inView(query: any, view: AppointmentView, nowIso: string) {
  if (view === 'upcoming') return query.eq('status', 'scheduled').gte('ends_at', nowIso)
  if (view === 'past') return query.eq('status', 'scheduled').lt('ends_at', nowIso)
  return query.eq('status', view)
}

/** Today's date where the team works, as YYYY-MM-DD. */
function today(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export async function GET(request: Request) {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response
    const { db } = auth

    const params = new URL(request.url).searchParams
    const viewParam = params.get('view') ?? 'upcoming'
    const outcome = params.get('outcome')
    const followUpDue = params.get('follow_up') === 'due'
    const search = sanitizeSearch(params.get('q'))
    const pageParam = params.get('page') ?? '1'

    if (!isView(viewParam)) return appointmentReply({ error: 'Unsupported view' }, 400)
    if (outcome && outcome !== 'all' && !isOutcome(outcome)) return appointmentReply({ error: 'Unsupported outcome filter' }, 400)
    if (!/^[1-9]\d{0,3}$/.test(pageParam)) return appointmentReply({ error: 'Unsupported page' }, 400)
    const page = Number(pageParam)

    const now = new Date()
    const nowIso = now.toISOString()
    const counter = () => db.from('appointments').select('id', { count: 'exact', head: true })

    // A real read first: a count against a table that does not exist reports no error, only no count.
    const probe = await db.from('appointments').select('id').limit(1)
    if (probe.error) return appointmentFailure('appointment lookup', probe.error)

    // Past retention for more than two days means the daily cleanup is not running.
    const overdue = retentionCutoff(new Date(now.getTime() - 2 * 86400000)).toISOString()

    const results = await Promise.all([
      ...APPOINTMENT_VIEWS.map((view) => inView(counter(), view, nowIso)),
      inView(counter(), 'past', nowIso).eq('outcome', 'pending'),
      counter().lte('follow_up_on', today(now)),
      counter().lt('ends_at', overdue).is('retention_hold_until', null),
      counter().lt('ends_at', overdue).lt('retention_hold_until', today(new Date(now.getTime() - 2 * 86400000))),
      db.from('appointment_delivery_failures').select('id', { count: 'exact', head: true }).is('resolved_at', null),
    ])
    const failed = results.find((result: any) => result.error)
    if (failed) return appointmentFailure('appointment counts', failed.error)

    const numbers = results.map((result: any) => result.count ?? 0)
    const counts = Object.fromEntries(APPOINTMENT_VIEWS.map((view, index) => [view, numbers[index]]))
    const summary = {
      upcoming: counts.upcoming,
      awaitingOutcome: numbers[APPOINTMENT_VIEWS.length],
      followUpDue: numbers[APPOINTMENT_VIEWS.length + 1],
      retentionOverdue: numbers[APPOINTMENT_VIEWS.length + 2] + numbers[APPOINTMENT_VIEWS.length + 3],
      failedDeliveries: numbers[APPOINTMENT_VIEWS.length + 4],
    }
    if (params.get('summary') === '1') return appointmentReply({ summary })

    // "Follow-up due" spans every tab: a canceled call can still need a follow-up.
    let query = db.from('appointments').select(LIST_COLUMNS, { count: 'exact' })
    query = followUpDue ? query.lte('follow_up_on', today(now)) : inView(query, viewParam, nowIso)
    if (outcome && outcome !== 'all') query = query.eq('outcome', outcome)
    if (search) {
      // The value is quoted, and sanitizeSearch() removes every character that could end the quote.
      const pattern = `"%${search}%"`
      query = query.or(`invitee_name.ilike.${pattern},invitee_email.ilike.${pattern},business_name.ilike.${pattern}`)
    }

    const ascending = followUpDue || viewParam === 'upcoming'
    const from = (page - 1) * PAGE_SIZE
    const { data, error, count } = await query
      .order(followUpDue ? 'follow_up_on' : 'starts_at', { ascending })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)

    // PostgREST answers a page past the end with "range not satisfiable": that is an empty page, not a failure.
    if (error && (error as { code?: string }).code !== 'PGRST103') return appointmentFailure('appointment list', error)

    return appointmentReply({ appointments: data || [], total: count ?? 0, page, pageSize: PAGE_SIZE, counts, summary })
  } catch (error) {
    console.error(`[admin-api] appointment list error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'Failed to load data' }, 500)
  }
}
