// src/app/api/admin/content/[id]/media/route.ts
//
// GET — READ-ONLY media status for the owner dashboard. For every entry in package.media[] it re-proves the staged file
// (type, size, SHA-256, dimensions) and, where it verifies, returns a 5-minute signed read URL plus a sanitized article
// preview that uses those URLs. It writes, copies and deletes nothing, and never touches blog-publishing.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, json, serverError } from '@/lib/content-publishing/http'
import { idOrRefuse } from '@/lib/content-publishing/items'
import { buildPreviewHtml } from '@/lib/content-publishing/preview'
import { describeStagedMedia } from '@/lib/content-publishing/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: false, limit: 'contentMedia' }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response
  try {
    const { data: item, error } = await g.db.from('content_items').select('id, target_post_id, package').eq('id', p.id).maybeSingle()
    if (error) return serverError('media status lookup', error)
    if (!item) return fail(404, 'not_found', 'Content item not found.')
    const media = await describeStagedMedia(g.db, p.id, item.target_post_id, item.package)
    return json({ media, previewHtml: buildPreviewHtml(item.package?.article?.content_html, media) })
  } catch (error) {
    return serverError('media status', error)
  }
}
