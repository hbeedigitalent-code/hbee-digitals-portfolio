'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BUSINESS_TIME_ZONE, formatWhen } from '@/lib/appointments/model'
import type { DeliveryFailureSummary } from '@/lib/appointments/delivery-failures'
import { AdminButton, AdminErrorState, AdminNotice, AdminSection } from '@/components/admin/ui/AdminUi'
import { FIELD_CLASS } from './appointment-ui'

/**
 * Booking updates Calendly sent that could not be processed. Each is stored until an admin processes it again or records
 * how it was handled.
 */

const REASON: Record<string, string> = {
  envelope: 'The message was not in the expected format.',
  payload: 'The booking details were missing.',
  scheduled_event: 'The call details were missing.',
  identifiers: 'The booking reference was missing or unrecognised.',
  times: 'The call time was missing or invalid.',
  database_rejected: 'The booking contained data that could not be stored.',
}

const KIND: Record<string, string> = { 'invitee.created': 'Booking', 'invitee.canceled': 'Cancellation' }

export default function DeliveryFailures({ onChanged }: { onChanged: () => void }) {
  const [failures, setFailures] = useState<DeliveryFailureSummary[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const scrolled = useRef(false)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/appointments/delivery-failures', { credentials: 'same-origin' })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(payload?.failures)) {
        setLoadError(payload?.error || 'Could not load the unprocessed updates.')
        return
      }
      setLoadError('')
      setFailures(payload.failures)
    } catch {
      setLoadError('Could not reach the server.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // The notification links to #delivery-failures; the section exists only once its data has arrived.
  useEffect(() => {
    if (!failures?.length || scrolled.current || window.location.hash !== '#delivery-failures') return
    scrolled.current = true
    anchor.current?.scrollIntoView({ block: 'start' })
  }, [failures])

  async function act(id: string, body: { action: 'retry' } | { action: 'handled'; note: string }) {
    setBusy(id)
    setMessage(null)
    try {
      const response = await fetch(`/api/admin/appointments/delivery-failures/${encodeURIComponent(id)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        setMessage({ tone: 'error', text: payload?.error || 'The action could not be completed.' })
        return
      }
      setMessage({ tone: 'success', text: body.action === 'retry' ? 'Processed. The appointment is up to date.' : 'Marked as handled.' })
      setNoteFor(null)
      setNote('')
      await load()
      onChanged()
    } catch {
      setMessage({ tone: 'error', text: 'Could not reach the server. Try again.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div ref={anchor} id="delivery-failures" className="scroll-mt-4">
      <AdminSection
        id="unprocessed"
        title="Unprocessed booking updates"
        description="Check each one in Calendly. Process it again after a fix, or record how you handled it. Saved contents are removed after 30 days."
      >
        {message && <div className="mb-4"><AdminNotice tone={message.tone}>{message.text}</AdminNotice></div>}
        {loadError ? (
          <AdminErrorState title="Could not load" message={loadError} onRetry={() => void load()} />
        ) : !failures ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : failures.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Nothing is waiting.</p>
        ) : (
          <ul className="space-y-4">
            {failures.map((item) => (
              <li key={item.id} className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {KIND[item.event ?? ''] ?? 'Booking update'} received {formatWhen(item.received_at, null, BUSINESS_TIME_ZONE)}
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{REASON[item.reason] ?? 'It could not be processed.'}</p>
                <p className="mt-1 break-words text-xs text-[var(--text-muted)]">
                  {[item.invitee_name, item.invitee_email, item.starts_at && `call ${formatWhen(item.starts_at, null, BUSINESS_TIME_ZONE)}`].filter(Boolean).join(' · ') ||
                    'No identifying details are available.'}
                  {item.attempts > 1 ? ` · received ${item.attempts} times` : ''}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.can_retry && (
                    <AdminButton variant="secondary" size="sm" disabled={busy === item.id} onClick={() => void act(item.id, { action: 'retry' })}>Process again</AdminButton>
                  )}
                  <AdminButton variant="ghost" size="sm" disabled={busy === item.id} aria-expanded={noteFor === item.id} onClick={() => { setNoteFor(noteFor === item.id ? null : item.id); setNote('') }}>
                    Mark handled…
                  </AdminButton>
                </div>
                {noteFor === item.id && (
                  <div className="mt-3 space-y-2">
                    <label className="block text-sm font-semibold text-[var(--text-primary)]">
                      What did you do?
                      <input className={`${FIELD_CLASS} mt-1.5 font-normal`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: added to the calendar manually" />
                    </label>
                    <AdminButton variant="primary" size="sm" disabled={busy === item.id || note.trim().length < 5} onClick={() => void act(item.id, { action: 'handled', note })}>
                      Confirm handled
                    </AdminButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </div>
  )
}
