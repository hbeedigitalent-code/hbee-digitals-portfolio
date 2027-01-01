// src/lib/content-publishing/http.ts
//
// SERVER-ONLY. Request/response plumbing shared by the /api/admin/content/* routes: body reading with hard caps,
// UUID / date / hash validation, and the single mapping from a database result code to an HTTP response.

import { NextResponse } from 'next/server'

export const NO_STORE = { 'Cache-Control': 'private, no-store' }
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const HASH_RE = /^[0-9a-f]{64}$/
export const PUBLISH_STATES = [
  'draft', 'awaiting_schedule', 'scheduled', 'handoff_processing', 'handed_off', 'verify_processing', 'verified',
  'failed_handoff', 'failed_verification', 'verify_dead', 'dead', 'cancelled', 'archived',
]

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...extra } })
}

export function fail(status: number, error: string, message: string, extra: Record<string, unknown> = {}) {
  return json({ error, message, ...extra }, status)
}

/** Every mutating route calls this first. Same-origin only: the cookie session must never be usable cross-site. */
export function sameOriginOrRefuse(request: Request): Response | null {
  const origin = new URL(request.url).origin
  if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') {
    return fail(403, 'cross_origin', 'Use a same-origin request.')
  }
  return null
}

export type BodyResult = { ok: true; value: Record<string, unknown> } | { ok: false; response: Response }

/**
 * Reads a JSON object body with a hard byte cap. The declared Content-Length is checked first (cheap refusal) and the
 * real bytes are checked after reading (the header can lie or be absent). Arrays, scalars and null are refused.
 */
export async function readJsonObject(request: Request, maxBytes: number): Promise<BodyResult> {
  const type = (request.headers.get('content-type') || '').toLowerCase()
  if (!type.startsWith('application/json')) {
    return { ok: false, response: fail(415, 'unsupported_media_type', 'Send application/json.') }
  }
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, response: fail(413, 'too_large', 'Request body is too large.') }
  }
  let text: string
  try {
    text = await request.text()
  } catch {
    return { ok: false, response: fail(400, 'bad_body', 'The request body could not be read.') }
  }
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, response: fail(413, 'too_large', 'Request body is too large.') }
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, response: fail(400, 'bad_json', 'The request body is not valid JSON.') }
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, response: fail(400, 'bad_json', 'The request body must be a JSON object.') }
  }
  return { ok: true, value: value as Record<string, unknown> }
}

/** Rejects any key that is not listed, so unknown or smuggled fields (for example an `actor`) fail loudly. */
export function onlyKeys(value: Record<string, unknown>, allowed: string[]): string | null {
  for (const k of Object.keys(value)) if (!allowed.includes(k)) return k
  return null
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v)
}

/** A real calendar date in YYYY-MM-DD (2026-02-30 is refused). */
export function isLocalDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

type Mapped = { status: number; error: string; message: string }

/**
 * Database result codes (the `result` field of the jsonb the content_* functions return) -> HTTP.
 * A code that is not listed is an UNKNOWN outcome and becomes a generic 500: never a silent success.
 */
const FAILURE_CODES: Record<string, Mapped> = {
  forbidden: { status: 403, error: 'forbidden', message: 'This account is not an approver for content publishing.' },
  not_found: { status: 404, error: 'not_found', message: 'Content item not found.' },
  stale_revision: { status: 409, error: 'stale_revision', message: 'The item changed since you loaded it. Reload and try again.' },
  not_editable: { status: 409, error: 'not_editable', message: 'The item cannot be edited in its current state.' },
  would_invalidate: { status: 409, error: 'would_invalidate', message: 'Saving would invalidate the approval. Confirm to continue.' },
  slug_taken: { status: 409, error: 'slug_taken', message: 'Another active item already uses this slug.' },
  invalid: { status: 422, error: 'invalid_package', message: 'The package failed validation.' },
  not_approvable: { status: 409, error: 'not_approvable', message: 'The item cannot be approved in its current state.' },
  settings_incomplete: { status: 409, error: 'settings_incomplete', message: 'Publishing media settings are not configured yet.' },
  stale_preview: { status: 409, error: 'stale_preview', message: 'The package changed after the preview was generated. Reload the preview.' },
  media_attestation_mismatch: { status: 422, error: 'media_attestation_mismatch', message: 'The media list does not match the package.' },
  validity_expired: { status: 422, error: 'validity_expired', message: 'The package validity window has already ended.' },
  not_schedulable: { status: 409, error: 'not_schedulable', message: 'The item cannot be scheduled in its current state.' },
  date_required: { status: 422, error: 'date_required', message: 'A schedule date is required.' },
  in_the_past: { status: 422, error: 'in_the_past', message: 'That publishing time has already passed.' },
  outside_validity_window: { status: 422, error: 'outside_validity_window', message: 'That date is outside the package validity window.' },
  slot_taken: { status: 409, error: 'slot_taken', message: 'Another item is already scheduled for that day.' },
  not_allowed: { status: 409, error: 'not_allowed', message: 'That action is not allowed in the item\'s current state.' },
  needs_reschedule: { status: 409, error: 'needs_reschedule', message: 'The schedule is stale. Choose a new date.' },
  selftest_failed: { status: 409, error: 'selftest_failed', message: 'The system self-test failed. Publishing stays paused.' },
  rls_not_ok: { status: 409, error: 'rls_not_ok', message: 'The public-access policy is not as expected. Publishing stays paused.' },
  rls_recheck_required: { status: 409, error: 'rls_recheck_required', message: 'Run the safety check first.' },
  already_live: { status: 409, error: 'already_live', message: 'The post is already live.' },
}

/** Only these fields of a database result are ever passed to the browser. */
const SAFE_FIELDS = ['current_rev', 'state', 'package_hash', 'render_hash', 'valid_from', 'valid_until', 'hint', 'rev', 'item_id', 'target_post_id', 'scheduled_for', 'mode']

export function respondFromResult(result: unknown, successCodes: string[], successStatus = 200) {
  if (result === null || typeof result !== 'object') {
    return fail(500, 'server_error', 'Unexpected response from the database.')
  }
  const r = result as Record<string, unknown>
  const code = typeof r.result === 'string' ? r.result : ''
  const safe: Record<string, unknown> = {}
  for (const k of SAFE_FIELDS) if (r[k] !== undefined) safe[k] = r[k]
  if (successCodes.includes(code)) return json({ result: code, ...safe }, successStatus)
  const mapped = FAILURE_CODES[code]
  if (!mapped) return fail(500, 'server_error', 'Unexpected response from the database.')
  const extra: Record<string, unknown> = { ...safe }
  if (code === 'invalid' && Array.isArray(r.errors)) {
    extra.errors = r.errors.filter((e) => typeof e === 'string').slice(0, 50).map((e) => (e as string).slice(0, 200))
  }
  return fail(mapped.status, mapped.error, mapped.message, extra)
}

export function serverError(context: string, error: unknown) {
  console.error(`[content-api] ${context} failed (code=${(error as { code?: string })?.code ?? 'n/a'})`)
  return fail(500, 'server_error', 'The request could not be completed.')
}
