// src/components/admin/content/ItemActions.tsx
//
// The owner's decisions for one article: approve, set a date, hold, retry, cancel. Each button is offered only where the
// database would accept it, and the database checks again.
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EDITABLE } from '@/lib/admin/content-package'
import { Button, ErrorBox, Panel, fieldClass, itemUrl, sendJson, whenLagos, type ApiError } from './ContentUi'

type Props = { item: any; preview: any; mediaReady: boolean; onChanged: () => void }
const tomorrow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(Date.now() + 86_400_000))

export default function ItemActions({ item, preview, mediaReady, onChanged }: Props) {
  const [busy, setBusy] = useState(''), [error, setError] = useState<ApiError | null>(null), [note, setNote] = useState('')
  const [read, setRead] = useState(false), [date, setDate] = useState('')
  const state: string = item.publish_state, approved = item.approval_status === 'approved', media: any[] = item.package?.media ?? []
  const saved = Object.keys(item.package ?? {}).length > 0

  async function run(name: string, path: string, body: unknown, done: string, ask?: string) {
    if (ask && !window.confirm(ask)) return
    setBusy(name); setError(null); setNote('')
    const r = await sendJson('POST', itemUrl(item.id, path), body)
    setBusy('')
    if (r.ok) { setNote(done); setRead(false) } else setError(r.error)
    onChanged()
  }
  const act = (action: string, done: string, ask?: string) => run(action, '/action', { action }, done, ask)
  const off = busy !== ''
  const canSchedule = approved && ['awaiting_schedule', 'scheduled', 'failed_handoff', 'dead'].includes(state)

  return (
    <Panel title="What happens next">
      <div className="space-y-4">
        {error && <ErrorBox title="Nothing was changed" error={error} />}
        {note && <p role="status" className="text-sm font-semibold text-green-700">{note}</p>}

        {state === 'draft' && (saved ? (
          <div className="space-y-3">
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={read} onChange={(e) => setRead(e.target.checked)} /> I have read the article below and checked its images. This exact version may be published.</label>
            {!preview?.available && <p className="text-sm text-amber-700">Approval is not available yet: the final version could not be prepared. Check the setup list on the publishing page.</p>}
            {!mediaReady && <p className="text-sm text-amber-700">One or more images still need attention.</p>}
            <Button tone="main" disabled={off || !read || !preview?.available || !mediaReady}
              onClick={() => run('approve', '/approve', { package_hash: preview.package_hash, render_hash: preview.render_hash, media_attest: media.map(({ key, sha256, bytes }) => ({ key, sha256, bytes })) }, 'Approved. Now choose a date.')}>
              {busy === 'approve' ? 'Approving…' : 'Approve this version'}
            </Button>
          </div>
        ) : <p className="text-sm text-[var(--text-muted)]">Write and save the article first.</p>)}

        {canSchedule && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="publish-date" className="mb-1 block text-sm font-semibold">Publication date (06:00 in Lagos)</label>
              <input id="publish-date" type="date" min={tomorrow()} value={date} disabled={off} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
            </div>
            <Button tone="main" disabled={off || !date} onClick={() => run('schedule', '/schedule', { local_date: date }, 'The date is set.')}>{busy === 'schedule' ? 'Saving…' : item.scheduled_for ? 'Change date' : 'Schedule'}</Button>
          </div>
        )}
        {state === 'scheduled' && <p className="text-sm">Goes live on <strong data-testid="goes-live">{whenLagos(item.scheduled_for)}</strong> if publishing is running{item.is_paused ? ' and the hold is released' : ''}.</p>}

        <div className="flex flex-wrap gap-2">
          {EDITABLE.includes(state) && <Link href={`/admin/content/${item.id}/edit`} className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">{saved ? 'Edit article' : 'Write article'}</Link>}
          {['scheduled', 'failed_handoff'].includes(state) && (item.is_paused
            ? <Button disabled={off} onClick={() => act('resume', 'The hold is released.')}>Release hold</Button>
            : <Button disabled={off} onClick={() => act('pause', 'On hold. It will not be published until you release it.')}>Put on hold</Button>)}
          {state === 'scheduled' && <Button disabled={off} onClick={() => act('unschedule', 'The date was removed.')}>Remove date</Button>}
          {['dead', 'failed_handoff'].includes(state) && <Button disabled={off} onClick={() => act('retry', 'It will be tried again at the next run.')}>Try publishing again</Button>}
          {['verify_dead', 'failed_verification'].includes(state) && <Button disabled={off} onClick={() => act('retry', 'The live page will be checked again.')}>Check live page again</Button>}
          {['verify_dead', 'failed_verification'].includes(state) && <Button disabled={off} onClick={() => act('manual_verify', 'Marked as live.', 'Have you opened the article on the website and confirmed it looks right?')}>I checked it, it is live</Button>}
          {['draft', 'awaiting_schedule', 'scheduled', 'failed_handoff', 'dead'].includes(state) && <Button tone="danger" disabled={off} onClick={() => act('cancel', 'Cancelled.', 'Cancel this article? It will not be published.')}>Cancel article</Button>}
          {['draft', 'verified', 'cancelled'].includes(state) && <Button disabled={off} onClick={() => act('archive', 'Archived.', state === 'verified' ? 'Archive this record? The article stays on the website.' : 'Archive this article? It cannot be edited afterwards.')}>Archive</Button>}
          {['handed_off', 'verified', 'failed_verification', 'verify_dead'].includes(state) && item.slug && <a href={`/insights/${item.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Open live page</a>}
        </div>
      </div>
    </Panel>
  )
}
