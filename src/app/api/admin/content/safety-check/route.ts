// src/app/api/admin/content/safety-check/route.ts
//
// POST: run the public-access safety check now (the database refuses to resume until it has passed). body: {}
// It reads as an anonymous visitor and records the answer. A confirmed problem PAUSES publishing. It never resumes.

import { randomUUID } from 'node:crypto'
import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, json, readJsonObject, serverError } from '@/lib/content-publishing/http'
import { callerIsApprover } from '@/lib/content-publishing/items'
import { anonymousClient } from '@/lib/content-publishing/runtime'
import { runSafetyCheck } from '@/lib/content-publishing/safety'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const body = await readJsonObject(request, 256)
  if (!body.ok) return body.response
  if (Object.keys(body.value).length > 0) return fail(400, 'unexpected_field', 'This request takes no fields.')
  try {
    if (!(await callerIsApprover(g))) return fail(403, 'forbidden', 'This account is not an approver for content publishing.')
    const anon = anonymousClient()
    if (!anon) return fail(500, 'server_error', 'The safety check is not configured.')
    const result = await runSafetyCheck({ rpc: g.rpc }, anon, randomUUID())
    if (!result.ok) return fail(409, 'safety_check_failed', 'The safety check did not pass. Publishing cannot be resumed.', { code: result.code, paused: result.paused })
    return json({ result: 'ok', paused: result.paused })
  } catch (error) {
    return serverError('safety check', error)
  }
}
