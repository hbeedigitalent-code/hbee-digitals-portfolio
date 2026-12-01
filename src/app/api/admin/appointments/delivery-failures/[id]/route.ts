// src/app/api/admin/appointments/delivery-failures/[id]/route.ts
//
// POST — resolve one unprocessed delivery: { action: 'retry' } or { action: 'handled', note }. Active 2FA-verified admins only.

import { requireActiveAdmin, ADMIN_UUID_RE } from '@/lib/admin-api-auth'
import { appointmentReply } from '@/lib/appointments/api'
import { markDeliveryFailureHandled, retryDeliveryFailure } from '@/lib/appointments/delivery-failures'

export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response
    const { db, userId } = auth

    const id = typeof params?.id === 'string' ? params.id.trim() : ''
    if (!ADMIN_UUID_RE.test(id)) return appointmentReply({ error: 'Not found' }, 404)

    const body = await request.json().catch(() => null)
    const note = typeof body?.note === 'string' ? body.note.replace(/\u0000/g, '').trim() : ''
    if (body?.action !== 'retry' && body?.action !== 'handled') return appointmentReply({ error: 'Choose a valid action.' }, 400)
    if (body.action === 'handled' && (note.length < 5 || note.length > 500)) {
      return appointmentReply({ error: 'Say what you did, in 5 to 500 characters.' }, 400)
    }

    const result = body.action === 'retry' ? await retryDeliveryFailure(db, id, userId) : await markDeliveryFailureHandled(db, id, userId, note)
    if (!result.ok) return appointmentReply({ error: result.error, ...(result.code ? { code: result.code } : {}) }, result.status)
    return appointmentReply({ ok: true })
  } catch (error) {
    console.error(`[admin-api] delivery failure action error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'The action could not be completed.' }, 500)
  }
}
