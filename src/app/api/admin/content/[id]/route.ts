// src/app/api/admin/content/[id]/route.ts
//
// GET — one item: state, package, recent audit events, and (when the media settings are configured) the preview hashes
// the approve call must echo back.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, json, serverError } from '@/lib/content-publishing/http'
import { idOrRefuse } from '@/lib/content-publishing/items'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ITEM_COLUMNS =
  'id, target_post_id, slug, title, package, package_rev, publish_state, approval_status, approved_package_hash, approved_render_hash, approved_at, ' +
  'is_paused, scheduled_for, scheduled_at, handoff_attempts, verify_attempts, last_error_code, last_error_at, handed_off_at, verified_at, created_at, updated_at'

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const g = await guardContentRequest(request, { mutating: false }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  const p = idOrRefuse(params)
  if ('response' in p) return p.response
  try {
    const { data: item, error } = await g.db.from('content_items').select(ITEM_COLUMNS).eq('id', p.id).maybeSingle()
    if (error) return serverError('item detail', error)
    if (!item) return fail(404, 'not_found', 'Content item not found.')

    const { data: events } = await g.db
      .from('content_events')
      .select('id, event_type, actor_type, from_state, to_state, occurred_at')
      .eq('item_id', p.id).order('id', { ascending: false }).limit(50)

    // Preview hashes: only when the package is non-empty. A render needs public_media_base_url; if it is not configured
    // the database raises, and the preview is simply reported as unavailable (never as an empty success).
    let preview: { package_hash: string | null; render_hash: string | null; available: boolean } = { package_hash: null, render_hash: null, available: false }
    if (item.package && typeof item.package === 'object' && Object.keys(item.package).length > 0) {
      const ph = await g.rpc('content_package_hash', { p_pkg: item.package, p_version: 1 })
      const rendered = await g.rpc('content_render_post', { p_item: p.id })
      const rh = rendered.error || !rendered.data ? null : await g.rpc('content_render_hash', { p_render: rendered.data })
      preview = { package_hash: ph.error ? null : ph.data, render_hash: rh && !rh.error ? rh.data : null, available: !!(rh && !rh.error) }
    }
    return json({ item, events: events ?? [], preview })
  } catch (error) {
    return serverError('item detail', error)
  }
}
