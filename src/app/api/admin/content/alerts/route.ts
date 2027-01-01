// src/app/api/admin/content/alerts/route.ts
//
// POST: dismiss one open alert. body: { alert_id }
// Alerts about the system's own safety gates cannot be dismissed: they close only when the check passes again.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, isUuid, json, onlyKeys, readJsonObject, serverError } from '@/lib/content-publishing/http'
import { callerIsApprover } from '@/lib/content-publishing/items'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NOT_DISMISSIBLE = ['rls_gate', 'selftest']

export async function POST(request: Request) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const body = await readJsonObject(request, 256)
  if (!body.ok) return body.response
  const extra = onlyKeys(body.value, ['alert_id'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  if (!isUuid(body.value.alert_id)) return fail(400, 'bad_alert', 'alert_id must be a valid id.')
  try {
    if (!(await callerIsApprover(g))) return fail(403, 'forbidden', 'This account is not an approver for content publishing.')
    const { data: alert, error } = await g.db.from('content_alerts').select('id, dedupe_key, state').eq('id', body.value.alert_id).maybeSingle()
    if (error) return serverError('alert lookup', error)
    if (!alert || alert.state === 'resolved') return fail(404, 'not_found', 'That alert is no longer open.')
    if (NOT_DISMISSIBLE.includes(alert.dedupe_key)) return fail(409, 'not_allowed', 'This alert closes by itself when the safety check passes.')
    const done = await g.rpc('content_alert_resolve', { p_key: alert.dedupe_key })
    if (done.error) return serverError('alert dismiss', done.error)
    return json({ result: 'ok' })
  } catch (error) {
    return serverError('alert dismiss', error)
  }
}
