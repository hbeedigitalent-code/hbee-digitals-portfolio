// src/app/admin/content/page.tsx
//
// Owner dashboard for content publishing. STRICTLY READ-ONLY: this page only issues GET requests to the session-gated
// /api/admin/content endpoints and renders what they return. It has no forms and no approve, schedule, publish, resume,
// pause or edit control, and it holds no credential of its own. Access is enforced by middleware.ts (admin + 2FA) and,
// again, by every API route it calls. Deliberately not added to the sidebar navigation.

'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ErrorBox, getJson, when, type ApiError } from '@/components/admin/content/ContentUi'

type Check = { id: string; label: string; state: 'ok' | 'missing' | 'warn' | 'info'; detail: string }
type Status = {
  paused: boolean; mode: string; callerIsApprover: boolean; callerUserId: string; checklist: Check[]
  idempotency: { store: 'upstash' | 'memory'; crossInstance: boolean; rateLimiter: 'upstash' | 'disabled' }
  expectedPublicMediaBaseUrl: string | null
  health: { open_alerts?: number; last_tick_at?: string | null } | null
  buffer: { level?: string; days_cover?: number; approved_scheduled?: number; approved_unscheduled?: number; first_gap_date?: string } | null
}
type Item = {
  id: string; slug: string | null; title: string | null; publish_state: string; approval_status: string; is_paused: boolean
  package_rev: number; scheduled_for: string | null; last_error_code: string | null; updated_at: string
}
const STATES = ['', 'draft', 'awaiting_schedule', 'scheduled', 'handoff_processing', 'handed_off', 'verified', 'failed_handoff', 'dead', 'cancelled', 'archived']
const TONE: Record<string, string> = { ok: 'text-green-700', missing: 'text-red-700', warn: 'text-amber-700', info: 'text-[var(--text-muted)]' }
const MARK: Record<string, string> = { ok: 'OK', missing: 'MISSING', warn: 'CHECK', info: 'INFO' }

export default function ContentDashboardPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [statusError, setStatusError] = useState<ApiError | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [itemsError, setItemsError] = useState<ApiError | null>(null)
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [truncated, setTruncated] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [s, l] = await Promise.all([getJson('/api/admin/content/status'), getJson('/api/admin/content' + (filter ? `?state=${encodeURIComponent(filter)}` : ''))])
    if (s.ok) { setStatus(s.data); setStatusError(null) } else { setStatus(null); setStatusError(s.error) }
    if (l.ok) { setItems(Array.isArray(l.data.items) ? l.data.items : []); setTruncated(l.data.truncated === true); setItemsError(null) } else { setItems([]); setItemsError(l.error) }
    setLoading(false)
  }, [filter])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Content publishing</h1>
          <p className="text-sm text-[var(--text-muted)]">Read-only owner view. Nothing on this page can change, approve, schedule or publish anything.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="min-h-[44px] rounded-lg border border-[var(--border)] px-4 text-sm text-[var(--text-primary)]">
          {loading ? 'Loading…' : 'Reload'}
        </button>
      </div>

      {statusError && <ErrorBox title="Publishing status could not be loaded" error={statusError} />}
      {status && (
        <>
          <section aria-label="Publishing status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Global pause</p>
              <p className={'text-lg font-bold ' + (status.paused ? 'text-green-700' : 'text-amber-700')} data-testid="pause-state">{status.paused ? 'PAUSED' : 'RUNNING'}</p>
              <p className="text-xs text-[var(--text-muted)]">Mode: {status.mode}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Schedule buffer</p>
              <p className="text-lg font-bold text-[var(--text-primary)]">{status.buffer?.level ?? 'unknown'}</p>
              <p className="text-xs text-[var(--text-muted)]">{status.buffer?.days_cover ?? 0} day(s) covered · {status.buffer?.approved_scheduled ?? 0} scheduled · {status.buffer?.approved_unscheduled ?? 0} unscheduled</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Open alerts</p>
              <p className="text-lg font-bold text-[var(--text-primary)]">{status.health?.open_alerts ?? 0}</p>
              <p className="text-xs text-[var(--text-muted)]">Last worker tick: {when(status.health?.last_tick_at ?? null)}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Draft replay protection</p>
              <p className={'text-lg font-bold ' + (status.idempotency.crossInstance ? 'text-green-700' : 'text-amber-700')} data-testid="upstash-state">{status.idempotency.store === 'upstash' ? 'Upstash active' : 'Upstash NOT active'}</p>
              <p className="text-xs text-[var(--text-muted)]">{status.idempotency.crossInstance ? 'Shared across instances' : 'Per server instance only'} · rate limiter: {status.idempotency.rateLimiter}</p>
            </div>
          </section>

          <section aria-label="Prerequisites" className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
            <h2 className="mb-2 text-lg font-semibold text-[var(--text-primary)]">Prerequisites</h2>
            <ul className="divide-y divide-[var(--border)]">
              {status.checklist.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-x-3 py-2 text-sm">
                  <span className={'w-20 shrink-0 font-mono text-xs font-bold ' + TONE[c.state]} data-state={c.state}>{MARK[c.state]}</span>
                  <span className="font-medium text-[var(--text-primary)]">{c.label}</span>
                  <span className="text-[var(--text-muted)]">{c.detail}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 grid gap-1 text-xs text-[var(--text-muted)]">
              <div><dt className="inline font-semibold">Your user id: </dt><dd className="inline font-mono">{status.callerUserId}</dd></div>
              <div><dt className="inline font-semibold">Expected public media base URL: </dt><dd className="inline font-mono">{status.expectedPublicMediaBaseUrl ?? 'not derivable from NEXT_PUBLIC_SUPABASE_URL'}</dd></div>
            </dl>
          </section>
        </>
      )}

      <section aria-label="Content items">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Content items</h2>
          <label htmlFor="content-state" className="sr-only">Filter by state</label>
          <select id="content-state" value={filter} onChange={(e) => setFilter(e.target.value)} className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2 text-sm">
            {STATES.map((s) => <option key={s || 'all'} value={s}>{s || 'All states'}</option>)}
          </select>
        </div>
        {itemsError && <ErrorBox title="Content items could not be loaded" error={itemsError} />}
        {!itemsError && !loading && items.length === 0 && <p className="text-sm text-[var(--text-muted)]">No content items{filter ? ' in this state' : ' yet'}.</p>}
        {items.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--bg-card)] text-left text-xs uppercase text-[var(--text-muted)]">
                <tr><th className="p-2">Title</th><th className="p-2">State</th><th className="p-2">Approval</th><th className="p-2">Scheduled</th><th className="p-2">Rev</th><th className="p-2">Updated</th></tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-[var(--border)]">
                    <td className="p-2"><Link className="font-medium text-[var(--accent)] underline" href={`/admin/content/${i.id}`}>{i.title || '(untitled draft)'}</Link><div className="font-mono text-xs text-[var(--text-muted)]">{i.slug ?? 'no slug'}</div></td>
                    <td className="p-2">{i.publish_state}{i.is_paused ? ' (held)' : ''}{i.last_error_code ? <span className="block text-xs text-red-700">{i.last_error_code}</span> : null}</td>
                    <td className="p-2">{i.approval_status}</td>
                    <td className="p-2">{when(i.scheduled_for)}</td>
                    <td className="p-2">{i.package_rev}</td>
                    <td className="p-2">{when(i.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {truncated && <p className="mt-2 text-xs text-[var(--text-muted)]">Showing the 200 most recently updated items.</p>}
      </section>
    </div>
  )
}
