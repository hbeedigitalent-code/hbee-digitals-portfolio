// src/app/api/admin/content/[id]/media/finalize/route.ts
//
// POST — step 2 of image upload. body: { sha256, bytes, mime }
//
// Downloads the staged object and PROVES it: real type from magic bytes (SVG/AVIF/GIF/HTML refused), exact size,
// SHA-256, and dimensions from the image header (1..8000). On success it returns the descriptor to place in
// package.media[] (the package remains the single source of truth; this route never edits it).
// An object that fails verification is removed from blog-staging (that exact generated path only).

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, json, onlyKeys, readJsonObject, serverError } from '@/lib/content-publishing/http'
import { callerIsApprover, EDITABLE_STATES, idOrRefuse } from '@/lib/content-publishing/items'
import { stagingPath } from '@/lib/content-publishing/media'
import { parseClaim, removeFailedStagedObject, verifyStagedMedia } from '@/lib/content-publishing/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentMedia' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response

  const body = await readJsonObject(request, 2048)
  if (!body.ok) return body.response
  const extra = onlyKeys(body.value, ['sha256', 'bytes', 'mime'])
  if (extra) return fail(400, 'unexpected_field', `Unexpected field: ${extra.slice(0, 40)}`)
  const claim = parseClaim(body.value)
  if ('error' in claim) return fail(400, 'bad_media_claim', claim.error)

  try {
    if (!(await callerIsApprover(g))) return fail(403, 'forbidden', 'This account is not an approver for content publishing.')
    const { data: item, error } = await g.db.from('content_items').select('id, publish_state').eq('id', p.id).maybeSingle()
    if (error) return serverError('media finalize lookup', error)
    if (!item) return fail(404, 'not_found', 'Content item not found.')
    if (!EDITABLE_STATES.includes(item.publish_state)) return fail(409, 'not_editable', 'The item cannot take new media in its current state.')

    const result = await verifyStagedMedia(g.db, p.id, claim)
    if (!result.ok) {
      if (result.code === 'not_uploaded') return fail(404, 'not_uploaded', 'No uploaded file was found. Upload it first.')
      const removed = await removeFailedStagedObject(g.db, p.id, claim)
      return fail(422, `media_${result.code}`, 'The uploaded file did not match what was declared and was discarded.', { removed })
    }
    return json({
      sha256: result.sha256, bytes: result.bytes, mime: result.mime, width: result.width, height: result.height,
      bucket: 'blog-staging', path: stagingPath(p.id, result.sha256, result.mime),
    })
  } catch (error) {
    return serverError('media finalize', error)
  }
}
