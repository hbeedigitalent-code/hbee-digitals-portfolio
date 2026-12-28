// src/app/api/admin/content/[id]/media/initiate/route.ts
//
// POST — step 1 of image upload. body: { sha256, bytes, mime }
//
// WHY A SIGNED UPLOAD AND NOT A MULTIPART BODY: Vercel limits a function's request body to about 4.5 MB, below the 10 MiB
// image limit, and the browser has no Storage policy on blog-staging by design. This route validates the claim, confirms
// the caller is an approver and the item is editable, and returns a signed upload URL for ONE exact path inside
// blog-staging ('<item_id>/<sha256>.<ext>', upsert disabled). The bucket itself enforces JPEG/PNG/WebP and 10 MiB.
// The bytes are re-verified by /media/finalize and again by /approve, so nothing the browser claims is trusted.
//
// Nothing here can write to blog-publishing.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, json, onlyKeys, readJsonObject, serverError } from '@/lib/content-publishing/http'
import { callerIsApprover, EDITABLE_STATES, idOrRefuse } from '@/lib/content-publishing/items'
import { MEDIA_MAX_BYTES } from '@/lib/content-publishing/media'
import { createStagingUpload, parseClaim } from '@/lib/content-publishing/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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
    if (error) return serverError('media initiate lookup', error)
    if (!item) return fail(404, 'not_found', 'Content item not found.')
    if (!EDITABLE_STATES.includes(item.publish_state)) return fail(409, 'not_editable', 'The item cannot take new media in its current state.')

    const up = await createStagingUpload(g.db, p.id, claim)
    if (!up.ok) return fail(502, 'storage_unavailable', 'Storage could not prepare the upload.')
    return json({ bucket: up.bucket, path: up.path, upload: { signedUrl: up.signedUrl, token: up.token }, maxBytes: MEDIA_MAX_BYTES })
  } catch (error) {
    return serverError('media initiate', error)
  }
}
