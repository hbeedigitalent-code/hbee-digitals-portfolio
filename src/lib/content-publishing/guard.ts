// src/lib/content-publishing/guard.ts
//
// SERVER-ONLY. The one entry gate for every /api/admin/content/* route, plus the allowlisted database call helper.
//
// Order (cheapest and least informative first):
//   1. same-origin (mutations only)         -> 403
//   2. authenticate()                       -> 401 / 500 / 403   (each route passes () => requireActiveAdmin(): session, user-bound
//                                                        2FA, service role, active admin row; the argument is required, so it cannot be omitted)
//   3. per-user rate limit                  -> 429
// The database then performs the second authorization layer: every content_* function checks that p_actor is listed in
// content_settings.approver_user_ids and returns 'forbidden' otherwise. p_actor is ALWAYS the verified session user id,
// never a value from the request.

import type { AdminAuthResult } from '@/lib/admin-api-auth'
import { checkRateLimit, type RateLimitName } from '@/lib/rate-limit'
import { fail, sameOriginOrRefuse } from './http'

/**
 * The ONLY database functions this API may call. Everything that publishes, claims, hands off, changes the hand-off mode or
 * records worker outcomes is deliberately absent; tests pin this list. content_resume is used by the resume route alone,
 * content_record_rls_status by the safety check, and content_alert_resolve by alert dismissal.
 */
export const ALLOWED_RPC = [
  'content_reserve', 'content_package_save', 'content_approve', 'content_schedule', 'content_item_action', 'content_pause',
  'content_is_approver', 'content_health', 'content_buffer_status', 'content_render_post', 'content_package_hash', 'content_render_hash',
  'content_resume', 'content_record_rls_status', 'content_alert_resolve',
] as const
export type AllowedRpc = (typeof ALLOWED_RPC)[number]

export type GuardOk = { ok: true; db: any; userId: string; rpc: (name: AllowedRpc, args: Record<string, unknown>) => Promise<{ data: any; error: any }> }
export type GuardResult = GuardOk | { ok: false; response: Response }

export async function guardContentRequest(
  request: Request,
  opts: { mutating: boolean; limit?: RateLimitName },
  authenticate: () => Promise<AdminAuthResult>,
): Promise<GuardResult> {
  if (opts.mutating) {
    const refused = sameOriginOrRefuse(request)
    if (refused) return { ok: false, response: refused }
  }
  const auth = await authenticate()
  if (!auth.ok) return { ok: false, response: auth.response }

  if (opts.limit) {
    const limited = await checkRateLimit(opts.limit, auth.userId)
    if (!limited.ok) {
      const res = fail(429, 'rate_limited', 'Too many requests. Try again shortly.')
      res.headers.set('Retry-After', String(limited.retryAfterSeconds ?? 60))
      return { ok: false, response: res }
    }
  }

  const db = auth.db
  const rpc = async (name: AllowedRpc, args: Record<string, unknown>) => {
    if (!(ALLOWED_RPC as readonly string[]).includes(name)) throw new Error('rpc not allowed')
    return db.rpc(name, args)
  }
  return { ok: true, db, userId: auth.userId, rpc }
}
