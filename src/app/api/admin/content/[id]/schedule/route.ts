// src/app/api/admin/content/[id]/schedule/route.ts
//
// POST — schedule or reschedule an APPROVED item for a calendar day. body: { local_date: 'YYYY-MM-DD' }
//
// The time is never supplied: the database fixes it to 06:00 Africa/Lagos (content_settings), rejects the past, enforces
// the package validity window, and the unique slot index returns slot_taken (409) if another item holds that day.
// Rescheduling does not need reapproval. Scheduling is allowed while publishing is paused: the pause only stops the
// worker (content_claim returns nothing), so a queued schedule is simply held, never published early.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, isLocalDate, onlyKeys, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { idOrRefuse } from '@/lib/content-publishing/items'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response

  const body = await readJsonObject(request, 256)
  if (!body.ok) return body.response
  const extra = onlyKeys(body.value, ['local_date'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  if (!isLocalDate(body.value.local_date)) return fail(400, 'bad_date', 'local_date must be a real date in YYYY-MM-DD form.')

  try {
    const { data, error } = await g.rpc('content_schedule', { p_item: p.id, p_actor: g.userId, p_local_date: body.value.local_date })
    if (error) return serverError('schedule', error)
    return respondFromResult(data, ['scheduled'])
  } catch (error) {
    return serverError('schedule', error)
  }
}
