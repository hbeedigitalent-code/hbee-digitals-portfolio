// src/app/api/admin/content/activity/route.ts
//
// GET: read-only monitoring feed: open alerts and the latest audit events across all articles.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { json, serverError } from '@/lib/content-publishing/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const g = await guardContentRequest(request, { mutating: false }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  try {
    const [alerts, events] = await Promise.all([
      g.db.from('content_alerts')
        .select('id, kind, severity, title, item_id, occurrences, first_seen_at, last_seen_at, last_notified_at, notify_state')
        .eq('state', 'open').order('last_seen_at', { ascending: false }).limit(50),
      g.db.from('content_events')
        .select('id, item_id, event_type, actor_type, from_state, to_state, occurred_at')
        .order('id', { ascending: false }).limit(60),
    ])
    if (alerts.error || events.error) return serverError('activity', alerts.error || events.error)
    return json({ alerts: alerts.data ?? [], events: events.data ?? [] })
  } catch (error) {
    return serverError('activity', error)
  }
}
