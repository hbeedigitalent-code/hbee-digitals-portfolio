// src/app/api/admin/content/[id]/approve/route.ts
//
// POST — the single editorial approval (content_approve).
//   body: { package_hash, render_hash, media_attest: [{ key, sha256, bytes }] }
//
// The hashes are the ones the editor was shown (package save response / item detail preview). If anything changed since,
// the database answers stale_preview (409). Before calling the database, EVERY media entry in the package is re-proven
// against the bytes in blog-staging (type, size, SHA-256, dimensions equal to the package's), so an unverified or
// substituted file can never be approved.
//
// Approval is NOT publication and does not touch the pause switch: the item becomes awaiting_schedule. Nothing is
// copied to blog-publishing here.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, HASH_RE, onlyKeys, readJsonObject, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { idOrRefuse } from '@/lib/content-publishing/items'
import { isMediaMime, SHA256_RE } from '@/lib/content-publishing/media'
import { verifyStagedMedia } from '@/lib/content-publishing/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response

  const body = await readJsonObject(request, 16_384)
  if (!body.ok) return body.response
  const v = body.value
  const extra = onlyKeys(v, ['package_hash', 'render_hash', 'media_attest'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  if (typeof v.package_hash !== 'string' || !HASH_RE.test(v.package_hash)) return fail(400, 'bad_hash', 'package_hash must be 64 lowercase hex characters.')
  if (typeof v.render_hash !== 'string' || !HASH_RE.test(v.render_hash)) return fail(400, 'bad_hash', 'render_hash must be 64 lowercase hex characters.')
  const attest = v.media_attest
  if (!Array.isArray(attest) || attest.length > 20) return fail(400, 'bad_attestation', 'media_attest must be an array of at most 20 entries.')
  for (const a of attest) {
    if (a === null || typeof a !== 'object' || Array.isArray(a) || onlyKeys(a as Record<string, unknown>, ['key', 'sha256', 'bytes'])
        || typeof (a as any).key !== 'string' || typeof (a as any).sha256 !== 'string' || !SHA256_RE.test((a as any).sha256)
        || typeof (a as any).bytes !== 'number' || !Number.isInteger((a as any).bytes)) {
      return fail(400, 'bad_attestation', 'Each media_attest entry must be { key, sha256, bytes }.')
    }
  }

  try {
    const { data: item, error } = await g.db.from('content_items').select('id, publish_state, package').eq('id', p.id).maybeSingle()
    if (error) return serverError('approve lookup', error)
    if (!item) return fail(404, 'not_found', 'Content item not found.')

    // Re-prove staged media only when approval is actually possible; every other state is answered by the database.
    if (item.publish_state === 'draft' && Array.isArray(item.package?.media)) {
      const problems: { key: string; code: string }[] = []
      for (const m of item.package.media) {
        const key = typeof m?.key === 'string' ? m.key : '?'
        if (!isMediaMime(m?.mime) || typeof m?.sha256 !== 'string' || !SHA256_RE.test(m.sha256) || !Number.isInteger(m?.bytes)) {
          problems.push({ key, code: 'bad_media_entry' }); continue
        }
        const r = await verifyStagedMedia(g.db, p.id, { sha256: m.sha256, bytes: m.bytes, mime: m.mime })
        if (!r.ok) problems.push({ key, code: r.code })
        else if (r.width !== m.width || r.height !== m.height) problems.push({ key, code: 'dimensions_mismatch' })
      }
      if (problems.length > 0) return fail(409, 'media_unverified', 'Some media could not be verified in staging.', { problems: problems.slice(0, 20) })
    }

    const { data, error: rpcError } = await g.rpc('content_approve', {
      p_item: p.id, p_actor: g.userId, p_expected_package_hash: v.package_hash, p_expected_render_hash: v.render_hash, p_media_attest: attest,
    })
    if (rpcError) return serverError('approve', rpcError)
    return respondFromResult(data, ['approved'])
  } catch (error) {
    return serverError('approve', error)
  }
}
