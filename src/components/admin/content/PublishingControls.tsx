// src/components/admin/content/PublishingControls.tsx
//
// The global switch. Pausing is one click. Resuming needs a passed safety check and the typed word RESUME; the server and
// the database check every condition again.
'use client'

import { useState } from 'react'
import { Button, ErrorBox, Panel, fieldClass, sendJson, when, type ApiError } from './ContentUi'

export type PublishingStatus = { paused: boolean; callerIsApprover: boolean; workerEnabled: boolean; safetyCheckedAt: string | null; prerequisites: { rlsGateOk: boolean } }

export default function PublishingControls({ status, onChanged }: { status: PublishingStatus; onChanged: () => void }) {
  const [busy, setBusy] = useState(''), [error, setError] = useState<ApiError | null>(null), [note, setNote] = useState('')
  const [typed, setTyped] = useState(''), [due, setDue] = useState(0)

  async function run(name: string, url: string, body: unknown, done: string) {
    setBusy(name); setError(null); setNote('')
    const r = await sendJson('POST', url, body)
    setBusy('')
    if (r.ok) { setNote(done); setTyped(''); setDue(0) }
    else if (r.error.error === 'due_items') { setDue(Number(r.error.body?.due) || 0); setError(r.error); return }
    else setError(r.error)
    onChanged()
  }

  const off = !status.callerIsApprover || busy !== ''
  return (
    <Panel title="Publishing switch" hint={status.paused ? 'Paused: approved articles wait and nothing goes live.' : 'Running: scheduled articles go live at 06:00 Lagos time.'}>
      <div className="space-y-3">
        {error && <ErrorBox title="Nothing was switched on" error={error} />}
        {note && <p role="status" className="text-sm font-semibold text-green-700">{note}</p>}
        {!status.callerIsApprover && <p className="text-sm text-red-700">This account is not an approver, so it cannot use these controls.</p>}
        {status.paused ? (
          <>
            <ol className="list-decimal space-y-3 pl-5 text-sm text-[var(--text-primary)]">
              <li>
                <p className="mb-2">Check that drafts and future articles are hidden from visitors. Last passed: {status.prerequisites.rlsGateOk ? when(status.safetyCheckedAt) : 'not yet'}.</p>
                <Button disabled={off} onClick={() => run('check', '/api/admin/content/safety-check', {}, 'The safety check passed.')}>{busy === 'check' ? 'Checking…' : 'Run safety check'}</Button>
              </li>
              <li>
                <label htmlFor="resume-word" className="mb-2 block">Type RESUME to switch publishing on.</label>
                <div className="flex flex-wrap gap-2">
                  <input id="resume-word" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={off || !status.workerEnabled} className={fieldClass + ' max-w-[12rem]'} />
                  <Button tone="main" disabled={off || !status.workerEnabled || typed !== 'RESUME' || !status.prerequisites.rlsGateOk}
                    onClick={() => run('resume', '/api/admin/content/resume', { confirm: typed, accept_due: due }, 'Publishing is running.')}>
                    {busy === 'resume' ? 'Resuming…' : due > 0 ? `Resume and publish ${due} overdue` : 'Resume publishing'}
                  </Button>
                </div>
              </li>
            </ol>
            {!status.workerEnabled && <p className="text-sm text-amber-700">The publishing worker is switched off for this deployment, so publishing cannot be resumed here.</p>}
          </>
        ) : (
          <Button tone="danger" disabled={off} onClick={() => run('pause', '/api/admin/content/pause', {}, 'Publishing is paused.')}>{busy === 'pause' ? 'Pausing…' : 'Pause all publishing now'}</Button>
        )}
      </div>
    </Panel>
  )
}
