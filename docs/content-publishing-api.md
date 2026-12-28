# Content publishing API (admin)

Server-side API that sits on top of the C1 database (`content_*` tables and functions) and the Storage architecture
(`blog-staging` private, `blog-publishing` public). It prepares, validates, approves and schedules blog content.
**It never publishes.** Publication is the Phase 3 worker's job, and only while `content_settings.publishing_paused = false`.

Status: implemented and tested offline. Not deployed, not run against production, publishing remains paused.

## What it is built on (nothing invented)

| Layer | Source |
|---|---|
| Tables | `content_settings`, `content_items`, `content_events`, `content_alerts` (C1 v2.4) |
| Functions called | `content_reserve`, `content_package_save`, `content_approve`, `content_schedule`, `content_item_action`, `content_pause`, `content_is_approver`, `content_health`, `content_buffer_status`, `content_render_post`, `content_package_hash`, `content_render_hash` |
| Storage | `blog-staging` (private) and `blog-publishing` (public), JPEG/PNG/WebP, 10 MiB |
| Auth | existing `requireActiveAdmin()` (session, user-bound 2FA cookie, active `admin_users` row) |

The database already enforces validation, hashing, the state machine, slug and slot uniqueness and approver membership.
The API adds the HTTP boundary, Storage handling and replay protection; it does not duplicate those rules.

## Security model

Every route runs, in order: **same-origin check (mutations)** -> **`requireActiveAdmin`** -> **per-admin rate limit** ->
route validation -> database function. The database then checks that `p_actor` is in `content_settings.approver_user_ids`
and answers `forbidden` (HTTP 403) otherwise. `p_actor` is always the verified session user; a request body that
contains `actor`, `p_actor`, `user_id` or any unlisted field is rejected with 400.

* The service role is used only on the server through `getPrivilegedClient()`; it never appears in a response or a log.
* Only the 12 database functions listed above are callable (`ALLOWED_RPC`, pinned by a test). Resume, claim, hand-off,
  handoff-mode, worker-outcome and emergency-pause functions are not reachable.
* No route writes a table directly; no route reads or writes `blog_posts`, `blog-publishing` or `blog-images`.
* All responses are `Cache-Control: private, no-store`. Unknown database result codes become a generic 500, never a success.
* Database error text is never returned; the server logs only the SQLSTATE and the operation.

## Endpoints

All under `/api/admin/content`. JSON in and out. Mutations need an `Origin` equal to the site origin.

| Method and path | Purpose | Body | Success |
|---|---|---|---|
| `GET /` | list items (no package bodies), `?state=` filter | | `{items, truncated}` |
| `POST /` | reserve an empty draft | none, header `Idempotency-Key: <uuid>` | 201 `{result, item_id, target_post_id}` |
| `GET /status` | pause state, mode, buffer, alerts, missing prerequisites, configuration checklist, idempotency store status (presence only, never secret values), expected public media base URL, the caller's own user id (`callerUserId`) | | `{paused, mode, health, buffer, callerIsApprover, callerUserId, prerequisites, checklist, idempotency, expectedPublicMediaBaseUrl}` |
| `POST /pause` | engage the GLOBAL pause (safe direction) | `{}` | `{result:'ok'}` |
| `GET /{id}` | item, package, last 50 events, preview hashes | | `{item, events, preview}` |
| `PUT /{id}/package` | save the package | `{package, expected_rev, ack_invalidation?}` | `{result:'saved', rev, package_hash, render_hash}` |
| `POST /{id}/media/initiate` | get a signed upload URL for one image | `{sha256, bytes, mime}` | `{bucket, path, upload:{signedUrl, token}, maxBytes}` |
| `POST /{id}/media/finalize` | verify the uploaded image | `{sha256, bytes, mime}` | `{sha256, bytes, mime, width, height, bucket, path}` |
| `GET /{id}/media` | read-only media status: re-verifies staged files, issues 5-minute signed read URLs for verified files only, returns sanitized preview HTML | | `{media[], previewHtml}` |
| `POST /{id}/approve` | the single editorial approval | `{package_hash, render_hash, media_attest[]}` | `{result:'approved', package_hash, render_hash}` |
| `POST /{id}/schedule` | schedule or reschedule an approved item | `{local_date:'YYYY-MM-DD'}` | `{result:'scheduled', scheduled_for}` |
| `POST /{id}/action` | per-item hold or terminal action | `{action}` | `{result:'ok'}` |

`action` is one of `pause`, `resume`, `unschedule`, `cancel`, `archive` (per item; the global switch is not reachable here).
`retry` and `manual_verify` are intentionally not exposed; they belong to the Phase 3 worker and verification screens.
There is **no resume route and no publish route**: clearing the global pause is an activation and needs its own approval.

### Error contract

`{ "error": "<code>", "message": "<text>", ...safe fields }`

| HTTP | Codes |
|---|---|
| 400 | `bad_json`, `unexpected_field`, `bad_package`, `bad_revision`, `bad_ack`, `bad_date`, `bad_action`, `bad_hash`, `bad_attestation`, `bad_media_claim`, `bad_state`, `idempotency_key_required` |
| 401 | not authenticated or 2FA missing (generic) |
| 403 | `cross_origin`, not an admin, `forbidden` (not an approver) |
| 404 | `not_found`, `not_uploaded` |
| 409 | `stale_revision` (returns `current_rev`), `would_invalidate`, `slug_taken`, `slot_taken`, `not_editable`, `not_approvable`, `not_schedulable`, `not_allowed`, `stale_preview`, `settings_incomplete`, `needs_reschedule`, `already_live`, `media_unverified`, `request_in_progress`, `too_many_empty_drafts` |
| 413 / 415 | `too_large`, `unsupported_media_type` |
| 422 | `invalid_package` (`errors[]`, max 50 x 200 chars), `media_attestation_mismatch`, `validity_expired`, `in_the_past`, `outside_validity_window`, `date_required`, `media_<reason>` |
| 429 | `rate_limited` (with `Retry-After`) |
| 500 / 502 | `server_error`, `storage_unavailable` |

## Editorial flow

1. `POST /` with a fresh `Idempotency-Key` -> `item_id`, `target_post_id`.
2. For each image: compute its SHA-256 in the browser, call `media/initiate`, `PUT` the bytes to the signed URL,
   call `media/finalize` and put the returned `{sha256, bytes, mime, width, height}` plus your own `key`, `role`, `alt`
   into `package.media[]`. The package stays the single source of truth for media.
3. `PUT /{id}/package` with `expected_rev`. Every save returns the new `rev` and hashes. A stale `expected_rev` is a 409.
4. `GET /{id}` to obtain the preview hashes the editor actually reviewed (needs `public_media_base_url`).
5. `POST /{id}/approve` echoing those hashes and the media attestation. Before the database is asked, the API
   re-downloads every media file from `blog-staging` and re-proves type, size, SHA-256 and dimensions.
6. `POST /{id}/schedule` with a date. The time is fixed by the database at 06:00 Africa/Lagos; one item per day.

Why a signed upload: Vercel functions accept about 4.5 MB of request body, below the 10 MiB image limit, and browsers
have no Storage policy on `blog-staging` by design. The signed URL is for one exact path and cannot overwrite.

## Duplicate and unsafe-transition protection

| Risk | Protection |
|---|---|
| double submit of "new draft" | `Idempotency-Key` replay (Upstash when configured, per-instance memory otherwise) plus a cap of 10 never-saved drafts per admin |
| double save | `expected_rev` optimistic concurrency in the database |
| double approve | `not_approvable` once the item left `draft` |
| same day twice | unique slot index -> `slot_taken` |
| same slug twice | unique active-slug index -> `slug_taken` |
| editing an approved item by accident | `would_invalidate` unless `ack_invalidation: true`; invalidation clears approval and schedule |
| illegal state change | database trigger and `content_item_action` guards -> `not_allowed` |
| substituted or corrupt image | SHA-256, size, type and dimension re-proof at finalize and again at approve; uploads never overwrite |

## The global pause switch

* `publishing_paused` defaults to true and this API cannot clear it.
* `GET /status` reports `paused: true` for anything other than an explicit `false`.
* Approval and scheduling are allowed while paused (they only queue work); the worker's `content_claim` returns nothing
  while paused and `content_handoff_apply` re-checks it inside its transaction.
* `promoteMediaToPublic()` (below) refuses when paused, reads the switch twice (before verification and immediately
  before the first write) and never writes without a valid claim.

## How the future worker consumes eligible content (Phase 3, not built)

1. `content_tick_begin(run)` then `content_claim('handoff', n, run)`. Returns nothing while paused or if mode is not `at_due`.
   Rows come back only when `approved`, not item-paused, due (`scheduled_for <= now`), within `stale_after_hours`, under `max_attempts`.
2. For each claimed `(item, token)`: call `promoteMediaToPublic(db, item, token)` from
   `src/lib/content-publishing/storage.ts`. It requires not-paused, `public_media_bucket = 'blog-publishing'`, and
   `content_publication_input(item, token).ok` (claim, approval, package hash and render hash all intact). It verifies every
   source in `blog-staging` before writing anything, writes only `content/<target_post_id>/<sha256>.<ext>` with
   `upsert:false`, verifies rather than overwrites an existing object, never copies `social` media, never deletes.
3. `content_handoff_apply(item, token, run)` is the only function that writes `blog_posts` (as a future-dated published row).
   Then `content_record_attempt` on failure, and later `content_claim('verify', ...)` and `content_record_verification`.
4. Recovery, buffer and alert functions: `content_recover_stale`, `content_buffer_apply`, `content_alerts_due`,
   `content_alert_mark_notified`.

## Dependencies still needed before anything can run end to end

1. `content_settings.approver_user_ids` must contain the owner's user id, or every call answers `forbidden`.
2. `content_settings.public_media_bucket = 'blog-publishing'` and `public_media_base_url` (separate approved step). Until
   then `approve` returns `settings_incomplete` and the preview hash is unavailable.
3. Upstash configured in production for cross-instance replay protection of draft creation.
4. A browser editor UI (none exists) and the Phase 3 worker, scheduler, alert mailer and global-resume procedure.
5. Public cache invalidation after hand-off (the existing `/api/admin/insights/revalidate` pattern).

## Tests

`node scripts/test-content-publishing-api.cjs` (offline; real admin gate, real 2FA cookie logic, real route handlers).
The fake database returns the C1 result codes; it does not execute the SQL.

## Read-only owner dashboard

`/admin/content` (list, status, prerequisites) and `/admin/content/{id}` (item, media, preview, events) are read-only pages behind the existing admin gate. They issue GET requests only and expose no approve, schedule, publish or resume control. They are deliberately not in the sidebar. The preview renders in a sandboxed iframe from server-sanitized HTML.

## Route count

11 route files, 12 HTTP handlers (`route.ts` has GET and POST; every other file has one). The Endpoints table has one row per handler.
