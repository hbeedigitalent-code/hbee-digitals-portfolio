// src/app/api/admin/content/route.ts
//
// GET  — list content items (metadata only; no package bodies).   ?state=<publish_state>
// POST — reserve a new empty draft (content_reserve). Requires an Idempotency-Key header (UUID), so a double-click or a
//        retry returns the original draft instead of creating a second one.
//
// Gate: guardContentRequest -> requireActiveAdmin (session -> 2FA -> active admin) -> approver check inside the database.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { fail, isUuid, json, PUBLISH_STATES, respondFromResult, serverError } from '@/lib/content-publishing/http'
import { getIdempotencyStore, idempotencyKey } from '@/lib/content-publishing/idempotency'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LIST_LIMIT = 200
const MAX_EMPTY_DRAFTS = 10
const LIST_COLUMNS =
  'id, target_post_id, slug, title, publish_state, approval_status, is_paused, package_rev, scheduled_for, last_error_code, updated_at, created_at'

export async function GET(request: Request) {
  const g = await guardContentRequest(request, { mutating: false }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  try {
    const state = new URL(request.url).searchParams.get('state')
    if (state !== null && !PUBLISH_STATES.includes(state)) return fail(400, 'bad_state', 'Unknown state filter.')
    let q = g.db.from('content_items').select(LIST_COLUMNS).order('updated_at', { ascending: false }).limit(LIST_LIMIT)
    if (state) q = q.eq('publish_state', state)
    const { data, error } = await q
    if (error) return serverError('list items', error)
    return json({ items: data ?? [], truncated: (data ?? []).length >= LIST_LIMIT })
  } catch (error) {
    return serverError('list items', error)
  }
}

export async function POST(request: Request) {
  const g = await guardContentRequest(request, { mutating: true, limit: 'contentWrite' }, () => requireActiveAdmin())
  if (!g.ok) return g.response

  const key = request.headers.get('idempotency-key')
  if (!isUuid(key)) return fail(400, 'idempotency_key_required', 'Send an Idempotency-Key header containing a UUID.')

  // The body carries nothing: an `actor` or any other field is refused, never ignored.
  const raw = (await request.text().catch(() => '')).trim()
  if (raw.length > 64) return fail(413, 'too_large', 'Request body is too large.')
  if (raw !== '') {
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch { return fail(400, 'bad_json', 'The request body is not valid JSON.') }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed as object).length > 0) {
      return fail(400, 'unexpected_field', 'This request takes no body.')
    }
  }

  const store = getIdempotencyStore()
  const k = idempotencyKey(g.userId, key)
  try {
    if (!(await store.begin(k))) {
      const prior = await store.read(k)
      if (prior && prior.state === 'done') return json(prior.body, prior.status, { 'Idempotent-Replay': 'true' })
      return fail(409, 'request_in_progress', 'The same request is still being processed.')
    }

    // Database-side backstop that holds across instances even when the idempotency store is per-process:
    // never-saved drafts (no slug, still revision 1) are capped per admin.
    const { count, error: countError } = await g.db
      .from('content_items')
      .select('id', { count: 'exact', head: true })
      .eq('created_by', g.userId).eq('publish_state', 'draft').eq('package_rev', 1).is('slug', null)
    if (countError) { await store.release(k); return serverError('count empty drafts', countError) }
    if ((count ?? 0) >= MAX_EMPTY_DRAFTS) {
      await store.release(k)
      return fail(409, 'too_many_empty_drafts', 'Finish or archive your empty drafts before creating another.')
    }

    const { data, error } = await g.rpc('content_reserve', { p_actor: g.userId })
    if (error) { await store.release(k); return serverError('reserve', error) }
    const res = respondFromResult(data, ['ok'], 201)
    const body = await res.clone().json()
    if (res.status === 201) await store.finish(k, 201, body)
    else await store.release(k) // a refusal is not cached: the caller may fix the cause and retry with the same key
    return res
  } catch (error) {
    await store.release(k).catch(() => {})
    return serverError('reserve', error)
  }
}
