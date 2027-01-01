// src/app/api/admin/content/resume/route.ts
//
// POST: clear the GLOBAL publishing pause. body: { confirm: 'RESUME', accept_due?: number }
//
// This is the only route that can switch publishing on, so it needs all of:
//   * an approver with an active admin session and 2FA (shared gate, then content_resume itself)
//   * the typed word RESUME
//   * a deployment where the worker is enabled (never a Preview)
//   * the count of articles that are already due, echoed back: those go out at the next run, so it must not be a surprise
//   * the database's own gates: hash self-test, public-access policy, and a passed safety check
// content_resume records who resumed and when.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, onlyKeys, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { workerEnabled } from '@/lib/content-publishing/runtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const body = await readJsonObject(request, 256)
  if (!body.ok) return body.response
  const extra = onlyKeys(body.value, ['confirm', 'accept_due'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  if (body.value.confirm !== 'RESUME') return fail(400, 'confirmation_required', 'Type RESUME to confirm.')
  const accepted = body.value.accept_due ?? 0
  if (typeof accepted !== 'number' || !Number.isInteger(accepted) || accepted < 0) return fail(400, 'bad_confirmation', 'accept_due must be a whole number.')
  if (!workerEnabled()) return fail(409, 'worker_not_enabled', 'The publishing worker is not switched on for this deployment.')
  try {
    const due = await g.db.from('content_items').select('id')
      .in('publish_state', ['scheduled', 'failed_handoff']).eq('is_paused', false).lte('scheduled_for', new Date().toISOString()).limit(100)
    if (due.error || !Array.isArray(due.data)) return serverError('resume due count', due.error)
    if (due.data.length !== accepted) {
      return fail(409, 'due_items', `${due.data.length} article(s) are already due and would be published at the next run.`, { due: due.data.length })
    }
    const { data, error } = await g.rpc('content_resume', { p_actor: g.userId })
    if (error) return serverError('resume', error)
    return respondFromResult(data, ['ok'])
  } catch (error) {
    return serverError('resume', error)
  }
}
