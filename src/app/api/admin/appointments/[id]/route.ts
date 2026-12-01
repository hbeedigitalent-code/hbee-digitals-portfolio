// src/app/api/admin/appointments/[id]/route.ts
//
// GET   — one appointment with the bookings it replaced or was replaced by.
// PATCH  — Hbee's own fields only: outcome, internal notes, follow-up date, retention hold. Calendly remains the
//          authority for the booking itself; this route cannot change a status, time or contact detail.
// DELETE — deletion on request: { confirm: 'delete' }. Removes the record and its notifications. An upcoming call must
//          be canceled in Calendly first.
// Active 2FA-verified admins only.

import { requireActiveAdmin, ADMIN_UUID_RE } from '@/lib/admin-api-auth'
import { appointmentFailure, appointmentReply } from '@/lib/appointments/api'
import { DETAIL_COLUMNS, parseInternalUpdate } from '@/lib/appointments/model'

export const dynamic = 'force-dynamic'

const LINK_COLUMNS = 'id, starts_at, status'

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response
    const { db } = auth

    const id = typeof params?.id === 'string' ? params.id.trim() : ''
    if (!ADMIN_UUID_RE.test(id)) return appointmentReply({ error: 'Not found' }, 404)

    const { data, error } = await db
      .from('appointments')
      .select(`${DETAIL_COLUMNS}, rescheduled_from_invitee_uri, rescheduled_to_invitee_uri`)
      .eq('id', id)
      .maybeSingle()
    if (error) return appointmentFailure('appointment detail', error)
    if (!data) return appointmentReply({ error: 'Not found' }, 404)

    const { rescheduled_from_invitee_uri: from, rescheduled_to_invitee_uri: to, ...appointment } = data
    const linked = async (uri: string | null) => {
      if (!uri) return null
      const result = await db.from('appointments').select(LINK_COLUMNS).eq('calendly_invitee_uri', uri).maybeSingle()
      return result.data ?? null
    }
    const [previous, next] = await Promise.all([linked(from), linked(to)])

    return appointmentReply({ appointment, previous, next })
  } catch (error) {
    console.error(`[admin-api] appointment detail error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'Failed to load data' }, 500)
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response
    const { db, userId } = auth

    const id = typeof params?.id === 'string' ? params.id.trim() : ''
    if (!ADMIN_UUID_RE.test(id)) return appointmentReply({ error: 'Not found' }, 404)

    const parsed = parseInternalUpdate(await request.json().catch(() => null))
    if (!parsed.ok) return appointmentReply({ error: parsed.error }, 400)

    const savedAt = new Date().toISOString()
    const hold = 'retention_hold_reason' in parsed.update
      ? { retention_hold_set_at: parsed.update.retention_hold_reason ? savedAt : null, retention_hold_set_by: parsed.update.retention_hold_reason ? userId : null }
      : {}
    let query = db
      .from('appointments')
      .update({ ...parsed.update, ...hold, internal_updated_at: savedAt, internal_updated_by: userId })
      .eq('id', id)
    // Save only over the version this admin was looking at.
    query = parsed.expected === null ? query.is('internal_updated_at', null) : query.eq('internal_updated_at', parsed.expected)

    const { data, error } = await query.select(DETAIL_COLUMNS).maybeSingle()
    if (error) return appointmentFailure('appointment update', error)

    if (!data) {
      const existing = await db.from('appointments').select('id').eq('id', id).maybeSingle()
      if (existing.error) return appointmentFailure('appointment update check', existing.error)
      if (!existing.data) return appointmentReply({ error: 'Not found' }, 404)
      return appointmentReply({ error: 'Someone else saved changes to this appointment. Reload to see them before saving.', code: 'conflict' }, 409)
    }

    return appointmentReply({ appointment: data })
  } catch (error) {
    console.error(`[admin-api] appointment update error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'The changes could not be saved.' }, 500)
  }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response
    const { db, userId } = auth

    const id = typeof params?.id === 'string' ? params.id.trim() : ''
    if (!ADMIN_UUID_RE.test(id)) return appointmentReply({ error: 'Not found' }, 404)
    const body = await request.json().catch(() => null)
    if (body?.confirm !== 'delete') return appointmentReply({ error: 'Confirm the deletion.' }, 400)

    const { data, error } = await db.rpc('erase_appointment', { p_id: id })
    if (error) return appointmentFailure('appointment deletion', error)
    if (data === 'upcoming') return appointmentReply({ error: 'This call is still scheduled. Cancel it in Calendly first, then delete it.', code: 'upcoming' }, 409)
    if (data !== 'deleted') return appointmentReply({ error: 'Not found' }, 404)

    // Who deleted which record, without any of its contents.
    console.info(`[admin-api] appointment ${id} deleted on request by ${userId}`)
    return appointmentReply({ ok: true })
  } catch (error) {
    console.error(`[admin-api] appointment deletion error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'The record could not be deleted.' }, 500)
  }
}
