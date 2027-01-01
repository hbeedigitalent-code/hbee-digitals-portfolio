// src/components/admin/content/ActivityPanel.tsx
//
// Open alerts and the latest publishing history.
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { STATE_LABEL } from '@/lib/admin/content-package'
import { Button, ErrorBox, Panel, getJson, sendJson, when, type ApiError } from './ContentUi'

type Alert = { id: string; kind: string; severity: string; title: string; item_id: string | null; occurrences: number; last_seen_at: string; last_notified_at: string | null; notify_state: string }
type Event = { id: number; item_id: string | null; event_type: string; actor_type: string; from_state: string | null; to_state: string | null; occurred_at: string }
const words = (s: string) => s.replace(/_/g, ' ')
const email = (a: Alert) => (a.notify_state === 'failed' ? 'Email failed' : a.last_notified_at ? `Emailed ${when(a.last_notified_at)}` : 'Not emailed yet')

export default function ActivityPanel({ version, canAct }: { version: number; canAct: boolean }) {
  const [data, setData] = useState<{ alerts: Alert[]; events: Event[] } | null>(null)
  const [error, setError] = useState<ApiError | null>(null), [busy, setBusy] = useState('')
  const load = useCallback(async () => {
    const r = await getJson('/api/admin/content/activity')
    if (r.ok) { setData(r.data); setError(null) } else setError(r.error)
  }, [])
  useEffect(() => { load() }, [load, version])

  async function dismiss(id: string) {
    setBusy(id)
    const r = await sendJson('POST', '/api/admin/content/alerts', { alert_id: id })
    setBusy('')
    if (r.ok) load(); else setError(r.error)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Alerts">
        {error && <ErrorBox title="Alerts could not be updated" error={error} />}
        {data && data.alerts.length === 0 && <p className="text-sm text-[var(--text-muted)]">No open alerts.</p>}
        <ul className="space-y-3">
          {data?.alerts.map((a) => (
            <li key={a.id} className="rounded-lg border border-[var(--border)] p-3 text-sm">
              <p className={'font-semibold ' + (a.severity === 'critical' ? 'text-red-700' : 'text-amber-700')}>{a.title}</p>
              <p className="text-xs text-[var(--text-muted)]">{when(a.last_seen_at)} · seen {a.occurrences} time(s) · {email(a)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {a.item_id && <Link className="font-semibold text-[var(--accent)] underline" href={`/admin/content/${a.item_id}`}>Open article</Link>}
                <Button disabled={!canAct || busy !== ''} onClick={() => dismiss(a.id)}>{busy === a.id ? 'Dismissing…' : 'Dismiss'}</Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="History">
        {data && data.events.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nothing has happened yet.</p>}
        <ul className="max-h-96 divide-y divide-[var(--border)] overflow-y-auto text-sm">
          {data?.events.map((e) => (
            <li key={e.id} className="py-2">
              <p className="text-[var(--text-primary)]"><span className="font-semibold capitalize">{words(e.event_type)}</span>{e.to_state && e.to_state !== e.from_state ? `: ${STATE_LABEL[e.to_state] ?? e.to_state}` : ''}</p>
              <p className="text-xs text-[var(--text-muted)]">{when(e.occurred_at)} · {e.actor_type === 'admin' ? 'You or another admin' : 'Automatic'}{e.item_id && <> · <Link className="underline" href={`/admin/content/${e.item_id}`}>article</Link></>}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}
