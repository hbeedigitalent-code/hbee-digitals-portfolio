// src/app/api/admin/appointments/delivery-failures/route.ts
//
// GET — signed Calendly deliveries that could not be processed and are still open. Active 2FA-verified admins only.
// The stored content itself is never returned: only what helps find the booking in Calendly.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { appointmentFailure, appointmentReply } from '@/lib/appointments/api'
import { describeFailure } from '@/lib/appointments/delivery-failures'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const auth = await requireActiveAdmin()
    if (!auth.ok) return auth.response

    const { data, error } = await auth.db
      .from('appointment_delivery_failures')
      .select('id, reason, event, attempts, received_at, payload_base64')
      .is('resolved_at', null)
      .order('received_at', { ascending: false })
      .limit(20)
    if (error) return appointmentFailure('delivery failure list', error)

    return appointmentReply({ failures: (data || []).map(describeFailure) })
  } catch (error) {
    console.error(`[admin-api] delivery failure list error: ${error instanceof Error ? error.name : 'unknown'}`)
    return appointmentReply({ error: 'Failed to load data' }, 500)
  }
}
