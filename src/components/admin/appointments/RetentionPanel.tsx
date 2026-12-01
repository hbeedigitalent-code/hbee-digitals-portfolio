'use client'

import { useState, type FormEvent } from 'react'
import {
  HOLD_REASON_MAX,
  HOLD_REASON_MIN,
  RETENTION_MONTHS,
  retentionDue,
  type AppointmentDetail,
} from '@/lib/appointments/model'
import { AdminButton, AdminNotice, AdminSection } from '@/components/admin/ui/AdminUi'
import { FIELD_CLASS, formatDay } from './appointment-ui'

/**
 * How long this record is kept. Deletion after 12 months is automatic; keeping it longer takes a written reason and a
 * review date. A person's request to be deleted is carried out with "Delete record".
 */
export default function RetentionPanel({ appointment, version, onSaved, onDeleted }: {
  appointment: AppointmentDetail
  /** The saved version on screen; a change is refused if someone else has saved since. */
  version: string | null
  onSaved: (updated: AppointmentDetail) => void
  onDeleted: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState('')
  const [until, setUntil] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const today = new Date().toISOString().slice(0, 10)
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const held = Boolean(appointment.retention_hold_until && appointment.retention_hold_until >= today)
  const due = retentionDue(appointment.ends_at).toISOString().slice(0, 10)
  const upcoming = appointment.status === 'scheduled' && new Date(appointment.ends_at).getTime() > Date.now()

  async function send(method: 'PATCH' | 'DELETE', body: Record<string, unknown>) {
    setBusy(true)
    setNotice(null)
    try {
      const response = await fetch(`/api/admin/appointments/${encodeURIComponent(appointment.id)}`, {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        setNotice({ tone: 'error', text: payload?.error || 'The change could not be saved.' })
        return null
      }
      return payload
    } catch {
      setNotice({ tone: 'error', text: 'Could not reach the server. Try again.' })
      return null
    } finally {
      setBusy(false)
    }
  }

  async function saveHold(next: { reason: string; until: string } | null) {
    const payload = await send('PATCH', {
      retention_hold_reason: next?.reason ?? null,
      retention_hold_until: next?.until ?? null,
      expected_internal_updated_at: version,
    })
    if (!payload?.appointment) return
    onSaved(payload.appointment)
    setEditing(false)
    setNotice({ tone: 'success', text: next ? 'Retention hold saved.' : 'Retention hold removed.' })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void saveHold({ reason: reason.trim(), until })
  }

  return (
    <AdminSection id="retention" title="Record retention" description={`Deleted automatically ${RETENTION_MONTHS} months after the call, unless a documented reason requires keeping it.`}>
      <div className="space-y-4">
        {held ? (
          <p className="text-sm text-[var(--text-primary)]">
            <strong>Kept until {formatDay(appointment.retention_hold_until as string)}.</strong>{' '}
            <span className="break-words text-[var(--text-secondary)]">Reason: {appointment.retention_hold_reason}</span>
          </p>
        ) : (
          <p className="text-sm text-[var(--text-primary)]">
            Due for deletion on <strong>{formatDay(due)}</strong>.
          </p>
        )}

        {editing ? (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm font-semibold text-[var(--text-primary)]">
              Why must this record be kept?
              <textarea rows={3} required minLength={HOLD_REASON_MIN} maxLength={HOLD_REASON_MAX} className={`${FIELD_CLASS} mt-1.5 font-normal`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: became a client; contract records" />
            </label>
            <label className="block text-sm font-semibold text-[var(--text-primary)]">
              Review again on (within 12 months)
              <input type="date" required min={tomorrow} className={`${FIELD_CLASS} mt-1.5 font-normal`} value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <AdminButton type="submit" variant="primary" size="sm" disabled={busy}>Save hold</AdminButton>
              <AdminButton variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</AdminButton>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <AdminButton variant="secondary" size="sm" onClick={() => { setReason(appointment.retention_hold_reason ?? ''); setUntil(''); setEditing(true) }}>
              {appointment.retention_hold_until ? 'Change hold' : 'Keep longer…'}
            </AdminButton>
            {appointment.retention_hold_until && (
              <AdminButton variant="ghost" size="sm" disabled={busy} onClick={() => void saveHold(null)}>Remove hold</AdminButton>
            )}
          </div>
        )}

        <div className="border-t border-[var(--border)] pt-4">
          {upcoming ? (
            <p className="text-xs text-[var(--text-muted)]">To delete this record on request, cancel the call in Calendly first.</p>
          ) : confirming ? (
            <div className="space-y-2">
              <p className="text-sm text-[var(--text-primary)]">
                This permanently deletes the booking, notes and notifications here. Copies in Calendly, the calendar and email are not touched: remove those separately.
              </p>
              <div className="flex flex-wrap gap-2">
                <AdminButton variant="danger" size="sm" disabled={busy} onClick={async () => { if (await send('DELETE', { confirm: 'delete' })) onDeleted() }}>Delete permanently</AdminButton>
                <AdminButton variant="ghost" size="sm" onClick={() => setConfirming(false)}>Keep it</AdminButton>
              </div>
            </div>
          ) : (
            <AdminButton variant="ghost" size="sm" onClick={() => setConfirming(true)}>Delete record…</AdminButton>
          )}
        </div>

        {notice && <AdminNotice tone={notice.tone}>{notice.text}</AdminNotice>}
      </div>
    </AdminSection>
  )
}
