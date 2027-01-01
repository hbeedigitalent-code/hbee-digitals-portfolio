// src/app/api/admin/content/status/route.ts
//
// GET — read-only dashboard of the publishing system: pause state, mode, buffer cover, open alerts, and which
// prerequisites are still missing. Reveals no secrets and no approver ids.

import { requireActiveAdmin } from '@/lib/admin-api-auth'
import { guardContentRequest } from '@/lib/content-publishing/guard'
import { checklistNow, expectedBaseUrlNow, idempotencyNow } from '@/lib/content-publishing/config-status'
import { json, serverError } from '@/lib/content-publishing/http'
import { workerEnabled } from '@/lib/content-publishing/runtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const g = await guardContentRequest(request, { mutating: false }, () => requireActiveAdmin())
  if (!g.ok) return g.response
  try {
    const [health, buffer, settings, approver] = await Promise.all([
      g.rpc('content_health', {}),
      g.rpc('content_buffer_status', {}),
      g.db.from('content_settings')
        .select('publishing_paused, handoff_mode, public_media_bucket, public_media_base_url, approver_user_ids, rls_last_ok, rls_last_checked_at, hash_selftest_expected, alert_recipients')
        .maybeSingle(),
      g.rpc('content_is_approver', { p_actor: g.userId }),
    ])
    if (health.error || buffer.error || settings.error || !settings.data) return serverError('status', health.error || buffer.error || settings.error)
    const s = settings.data
    return json({
      paused: s.publishing_paused !== false, // anything other than an explicit false is reported as paused
      mode: s.handoff_mode,
      health: health.data,
      buffer: buffer.data,
      callerIsApprover: approver.data === true,
      // The caller's OWN id, so the owner can copy it into the approver configuration. Never any other user's id.
      callerUserId: g.userId,
      checklist: checklistNow(s, approver.data === true, workerEnabled()),
      workerEnabled: workerEnabled(),
      safetyCheckedAt: s.rls_last_checked_at ?? null,
      idempotency: idempotencyNow(),
      expectedPublicMediaBaseUrl: expectedBaseUrlNow(),
      prerequisites: {
        approversConfigured: Array.isArray(s.approver_user_ids) && s.approver_user_ids.length > 0,
        publicMediaBucketConfigured: s.public_media_bucket === 'blog-publishing',
        publicMediaBaseUrlConfigured: typeof s.public_media_base_url === 'string' && s.public_media_base_url.length > 0,
        rlsGateOk: s.rls_last_ok === true,
      },
    })
  } catch (error) {
    return serverError('status', error)
  }
}
