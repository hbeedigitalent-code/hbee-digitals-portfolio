// src/app/api/admin/content/[id]/action/route.ts
//
// POST — an operational action on one item (content_item_action). body: { action }
//   allowed: pause | resume | unschedule | cancel | archive | retry | manual_verify
//
// 'pause' / 'resume' here are PER-ITEM holds. The GLOBAL publishing switch is not reachable from this route.
// 'retry' puts a failed publication or check back in the queue; 'manual_verify' records that the owner looked at the live
// page. Neither publishes anything here. The database enforces which action is legal from which state (409 otherwise).

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, onlyKeys, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { ALLOWED_ACTIONS, idOrRefuse } from '@/lib/content-publishing/items'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response

  const body = await readJsonObject(request, 256)
  if (!body.ok) return body.response
  const extra = onlyKeys(body.value, ['action'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  const action = body.value.action
  if (typeof action !== 'string' || !(ALLOWED_ACTIONS as readonly string[]).includes(action)) {
    return fail(400, 'bad_action', `action must be one of: ${ALLOWED_ACTIONS.join(', ')}.`)
  }

  try {
    const { data, error } = await g.rpc('content_item_action', { p_item: p.id, p_actor: g.userId, p_action: action })
    if (error) return serverError('item action', error)
    return respondFromResult(data, ['ok'])
  } catch (error) {
    return serverError('item action', error)
  }
}
