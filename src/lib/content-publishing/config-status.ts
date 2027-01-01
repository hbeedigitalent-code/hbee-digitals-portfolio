// src/lib/content-publishing/config-status.ts
//
// SERVER-ONLY, pure. Turns the settings row and the environment into the read-only prerequisites checklist the owner
// dashboard shows. It reads no secret value: it reports only whether an environment variable is PRESENT, and derives the
// expected public Storage URL from NEXT_PUBLIC_SUPABASE_URL, which is public configuration shipped to every browser.

export type CheckState = 'ok' | 'missing' | 'warn' | 'info'
export type Check = { id: string; label: string; state: CheckState; detail: string }

type Env = Record<string, string | undefined>

/** 'https://<ref>.supabase.co/storage/v1/object/public/blog-publishing/' or null when the project URL is not the standard form. */
export function expectedPublicBaseUrl(env: Env): string | null {
  const m = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec((env.NEXT_PUBLIC_SUPABASE_URL || '').trim())
  return m ? `https://${m[1]}.supabase.co/storage/v1/object/public/blog-publishing/` : null
}

export type IdempotencyStatus = { store: 'upstash' | 'memory'; crossInstance: boolean; rateLimiter: 'upstash' | 'disabled' }

/** Presence only. Never returns the URL or the token. */
export function idempotencyStatus(env: Env): IdempotencyStatus {
  const active = !!(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN)
  return { store: active ? 'upstash' : 'memory', crossInstance: active, rateLimiter: active ? 'upstash' : 'disabled' }
}

export type SettingsRow = {
  publishing_paused?: unknown; handoff_mode?: unknown; public_media_bucket?: unknown; public_media_base_url?: unknown
  approver_user_ids?: unknown; rls_last_ok?: unknown; hash_selftest_expected?: unknown; alert_recipients?: unknown
}

export function buildChecklist(s: SettingsRow, callerIsApprover: boolean, env: Env, workerOn = false): Check[] {
  const recipients = Array.isArray(s.alert_recipients) ? s.alert_recipients.length : 0
  const approvers = Array.isArray(s.approver_user_ids) ? s.approver_user_ids.length : 0
  const expected = expectedPublicBaseUrl(env)
  const idem = idempotencyStatus(env)
  const url = typeof s.public_media_base_url === 'string' ? s.public_media_base_url : null
  const checks: Check[] = [
    {
      id: 'paused', label: 'Global publishing pause', state: s.publishing_paused === false ? 'warn' : 'ok',
      detail: s.publishing_paused === false ? 'Publishing is RUNNING. Scheduled articles go live at their time.' : 'Paused (expected until the owner approves activation).',
    },
    {
      id: 'mode', label: 'Hand-off mode', state: s.handoff_mode === 'at_due' ? 'ok' : 'warn',
      detail: s.handoff_mode === 'at_due' ? 'at_due (the only supported mode).' : `Unexpected value: ${String(s.handoff_mode)}.`,
    },
    {
      id: 'approvers', label: 'Approver list', state: approvers > 0 ? 'ok' : 'missing',
      detail: approvers > 0 ? `${approvers} approver(s) configured.` : 'content_settings.approver_user_ids is empty: every mutating API call is refused.',
    },
    {
      id: 'caller', label: 'You are an approver', state: callerIsApprover ? 'ok' : 'missing',
      detail: callerIsApprover ? 'This account can use the API.' : 'This account is not listed as an approver.',
    },
    {
      id: 'bucket', label: 'Public media bucket', state: s.public_media_bucket === 'blog-publishing' ? 'ok' : 'missing',
      detail: s.public_media_bucket === 'blog-publishing' ? 'blog-publishing.' : s.public_media_bucket ? `Unexpected bucket: ${String(s.public_media_bucket).slice(0, 63)}.` : 'Not configured: approval returns settings_incomplete.',
    },
    {
      id: 'base_url', label: 'Public media base URL', state: url ? 'ok' : 'missing',
      detail: url ? 'Configured.' : 'Not configured: previews and approval are unavailable.',
    },
  ]
  if (url && expected) {
    checks.push({
      id: 'base_url_match', label: 'Base URL matches this project', state: url === expected ? 'ok' : 'warn',
      detail: url === expected ? 'Equals the URL derived from NEXT_PUBLIC_SUPABASE_URL.' : 'Differs from the URL derived from NEXT_PUBLIC_SUPABASE_URL.',
    })
  } else if (!expected) {
    checks.push({ id: 'base_url_match', label: 'Base URL matches this project', state: 'info', detail: 'Cannot derive the expected URL (NEXT_PUBLIC_SUPABASE_URL is not the standard project form).' })
  }
  checks.push(
    { id: 'rls', label: 'Publishing RLS gate', state: s.rls_last_ok === true ? 'ok' : 'info', detail: s.rls_last_ok === true ? 'Last check passed.' : 'Not passed yet. Run the safety check; it is required before publishing can resume.' },
    { id: 'selftest', label: 'Hash self-test recorded', state: typeof s.hash_selftest_expected === 'string' && s.hash_selftest_expected ? 'ok' : 'missing', detail: typeof s.hash_selftest_expected === 'string' && s.hash_selftest_expected ? 'Recorded.' : 'Missing: resume would be refused.' },
    { id: 'worker', label: 'Publishing worker', state: workerOn ? 'ok' : 'info', detail: workerOn ? 'Switched on for this deployment.' : 'Switched off for this deployment: nothing can be published.' },
    { id: 'recipients', label: 'Alert recipients', state: recipients > 0 ? 'ok' : 'missing', detail: recipients > 0 ? `${recipients} recipient(s) configured.` : 'None configured: alerts appear here but are not emailed.' },
    {
      id: 'idempotency', label: 'Draft replay protection (Upstash)', state: idem.crossInstance ? 'ok' : 'warn',
      detail: idem.crossInstance ? 'Upstash is active: duplicate protection holds across all server instances.' : 'Upstash is NOT configured: protection is per server instance only (the 10-draft cap still applies).',
    },
  )
  return checks
}

// Process-environment entry points (kept here so route files never touch process.env themselves).
export const checklistNow = (s: SettingsRow, callerIsApprover: boolean, workerOn: boolean) => buildChecklist(s, callerIsApprover, process.env, workerOn)
export const idempotencyNow = () => idempotencyStatus(process.env)
export const expectedBaseUrlNow = () => expectedPublicBaseUrl(process.env)
