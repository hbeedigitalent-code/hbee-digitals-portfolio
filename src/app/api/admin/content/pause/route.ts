// src/app/api/admin/content/pause/route.ts
//
// POST — engage the GLOBAL publishing pause (content_pause). This is the safe direction only.
//
// There is deliberately NO resume route. Clearing publishing_paused is an activation of publishing: it requires the
// database's own gates (hash self-test, RLS canary) and a separate, explicit owner approval, and it is out of scope for
// this API. Nothing under /api/admin/content can clear the switch.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  try {
    const body = await readJsonObject(request, 256)
    if (!body.ok) return body.response
    if (Object.keys(body.value).length > 0) return fail(400, 'unexpected_field', 'This request takes no fields.')
    const { data, error } = await g.rpc('content_pause', { p_actor: g.userId })
    if (error) return serverError('pause', error)
    return respondFromResult(data, ['ok'])
  } catch (error) {
    return serverError('pause', error)
  }
}
