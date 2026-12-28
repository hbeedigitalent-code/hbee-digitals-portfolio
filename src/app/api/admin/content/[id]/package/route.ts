// src/app/api/admin/content/[id]/package/route.ts
//
// PUT — save the package for a draft (content_package_save).
//   body: { package: object, expected_rev: integer >= 1, ack_invalidation?: boolean }
//
// The database performs the authoritative validation (schema, HTML allowlist, media rules, validity window, slug
// uniqueness, state), optimistic concurrency (expected_rev -> 409 stale_revision, which is also what makes a duplicate
// submission of the same save harmless) and, for an approved item, refuses unless ack_invalidation is true
// (it then withdraws the approval and the schedule). This route only bounds the envelope and the size.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, onlyKeys, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { idOrRefuse } from '@/lib/content-publishing/items'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 2_100_000 // 2,000,000-byte package (database limit) + envelope

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response

  const body = await readJsonObject(request, MAX_BODY_BYTES)
  if (!body.ok) return body.response
  const v = body.value
  const extra = onlyKeys(v, ['package', 'expected_rev', 'ack_invalidation'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  if (v.package === null || typeof v.package !== 'object' || Array.isArray(v.package)) return fail(400, 'bad_package', 'package must be a JSON object.')
  if (typeof v.expected_rev !== 'number' || !Number.isInteger(v.expected_rev) || v.expected_rev < 1 || v.expected_rev > 2_000_000_000) {
    return fail(400, 'bad_revision', 'expected_rev must be a whole number of at least 1.')
  }
  if (v.ack_invalidation !== undefined && typeof v.ack_invalidation !== 'boolean') return fail(400, 'bad_ack', 'ack_invalidation must be a boolean.')

  try {
    const { data, error } = await g.rpc('content_package_save', {
      p_item: p.id, p_actor: g.userId, p_package: v.package, p_expected_rev: v.expected_rev, p_ack_invalidation: v.ack_invalidation === true,
    })
    if (error) return serverError('package save', error)
    return respondFromResult(data, ['saved'])
  } catch (error) {
    return serverError('package save', error)
  }
}
