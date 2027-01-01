# Content publishing API (admin)

Server-side API that sits on top of the C1 database (`content_*` tables and functions) and the Storage architecture
(`blog-staging` private, `blog-publishing` public). It prepares, validates, approves and schedules blog content.
**The API never publishes.** Only the worker does, and only while `content_settings.publishing_paused = false`.

Status: complete and tested locally. Not deployed to production. Publishing remains paused until the owner activates it:
see [the runbook](content-publishing-runbook.md).

## What it is built on (nothing invented)

| Layer | Source |
|---|---|
| Tables | `content_settings`, `content_items`, `content_events`, `content_alerts` (C1 v2.4) |
| Functions called | `content_reserve`, `content_package_save`, `content_approve`, `content_schedule`, `content_item_action`, `content_pause`, `content_is_approver`, `content_health`, `content_buffer_status`, `content_render_post`, `content_package_hash`, `content_render_hash`, `content_resume`, `content_record_rls_status`, `content_alert_resolve`; the worker also uses the claim, hand-off, verification, recovery and alert functions |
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
* Only the database functions in `ALLOWED_RPC` are callable from these routes (pinned by a test). Claim, hand-off,
  handoff-mode, worker-outcome and emergency-pause functions are not reachable from them.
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
| `POST /safety-check` | as an anonymous visitor, confirm that drafts and future articles are hidden, and record the result. A failure pauses publishing | `{}` | `{result:'ok', paused}` |
| `POST /resume` | switch publishing on. Needs an approver, the typed word, an enabled worker, a passed safety check and the exact number of overdue articles | `{confirm:'RESUME', accept_due?}` | `{result:'ok'}` |
| `GET /activity` | open alerts and the latest 60 history records (no article text) | | `{alerts, events}` |
| `POST /alerts` | dismiss one open alert (not the two safety alerts) | `{alert_id}` | `{result:'ok'}` |
| `GET /{id}` | item, package, last 50 events, preview hashes | | `{item, events, preview}` |
| `PUT /{id}/package` | save the package | `{package, expected_rev, ack_invalidation?}` | `{result:'saved', rev, package_hash, render_hash}` |
| `POST /{id}/media/initiate` | get a signed upload URL for one image | `{sha256, bytes, mime}` | `{bucket, path, upload:{signedUrl, token}, maxBytes}` |
| `POST /{id}/media/finalize` | verify the uploaded image | `{sha256, bytes, mime}` | `{sha256, bytes, mime, width, height, bucket, path}` |
| `GET /{id}/media` | read-only media status: re-verifies staged files, issues 5-minute signed read URLs for verified files only, returns sanitized preview HTML | | `{media[], previewHtml}` |
| `POST /{id}/approve` | the single editorial approval | `{package_hash, render_hash, media_attest[]}` | `{result:'approved', package_hash, render_hash}` |
| `POST /{id}/schedule` | schedule or reschedule an approved item | `{local_date:'YYYY-MM-DD'}` | `{result:'scheduled', scheduled_for}` |
| `POST /{id}/action` | per-item hold or terminal action | `{action}` | `{result:'ok'}` |

`action` is one of `pause`, `resume`, `unschedule`, `cancel`, `archive`, `retry`, `manual_verify`. Here `pause` and
`resume` are holds on one article, not the global switch. `manual_verify` records that the owner checked the live page.
There is **no publish-now route**.

### Error contract

`{ "error": "<code>", "message": "<text>", ...safe fields }`

| HTTP | Codes |
|---|---|
| 400 | `confirmation_required`, `bad_confirmation`, `bad_alert`, `bad_json`, `unexpected_field`, `bad_package`, `bad_revision`, `bad_ack`, `bad_date`, `bad_action`, `bad_hash`, `bad_attestation`, `bad_media_claim`, `bad_state`, `idempotency_key_required` |
| 401 | not authenticated or 2FA missing (generic) |
| 403 | `cross_origin`, not an admin, `forbidden` (not an approver) |
| 404 | `not_found`, `not_uploaded` |
| 409 | `worker_not_enabled`, `due_items` (returns `due`), `safety_check_failed`, `selftest_failed`, `rls_not_ok`, `rls_recheck_required`, `stale_revision` (returns `current_rev`), `would_invalidate`, `slug_taken`, `slot_taken`, `not_editable`, `not_approvable`, `not_schedulable`, `not_allowed`, `stale_preview`, `settings_incomplete`, `needs_reschedule`, `already_live`, `media_unverified`, `request_in_progress`, `too_many_empty_drafts` |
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

* `publishing_paused` defaults to true. Only `POST /resume` clears it, through `content_resume`, which re-checks the approver,
  the hash self-test and the public-access check.
* `GET /status` reports `paused: true` for anything other than an explicit `false`.
* Approval and scheduling are allowed while paused (they only queue work); the worker's `content_claim` returns nothing
  while paused and `content_handoff_apply` re-checks it inside its transaction.
* `promoteMediaToPublic()` (below) refuses when paused, reads the switch twice (before verification and immediately
  before the first write) and never writes without a valid claim.

## The worker

`GET` or `POST /api/cron/content-publishing` with `Authorization: Bearer <CRON_SECRET>`. It answers `{result:'disabled'}`
unless `CONTENT_WORKER_ENABLED=true`, and on Vercel only the Production deployment qualifies. Each run:

1. records the run, then checks as an anonymous visitor that private articles are hidden. A confirmed leak pauses
   publishing; a check that cannot be completed publishes nothing in that run;
2. returns claims left by a run that died (after 5 minutes) to the queue;
3. if publishing is running: claims one due article at a time, verifies every image again, copies the public ones to
   `blog-publishing`, publishes through `content_handoff_apply` (one transaction), and refreshes the cached pages;
4. opens the live page and confirms status, title, structured data, indexing and images;
5. updates the schedule buffer, closes alerts that no longer apply and emails open ones.

| Situation | Result |
|---|---|
| two runs at once | each article is claimed by one run; one post |
| the answer from the database is lost | the real state is read before anything is counted as failed |
| temporary failure | retried up to 5 times, waiting longer each time, then stopped with an alert |
| an image or the approved version changed | stopped at once with an alert |
| paused in the middle of a run | the article returns to the queue without using an attempt |
| more than 48 hours late | never published late; the owner chooses a new date |
| live page not confirmed | re-checked up to 6 times, then an alert; it is never published twice |

Schedule: `.github/workflows/content-worker.yml`, every 15 minutes from 05:03 to 08:48 UTC and hourly otherwise (06:00 Lagos
is 05:00 UTC). `vercel.json` is unchanged. GitHub can start late; the worker catches up.

## Tests

`node scripts/test-content-publishing-api.cjs` (offline; real admin gate, real 2FA cookie logic, real route handlers).
The fake database returns the C1 result codes; it does not execute the SQL.

`node scripts/test-content-editor.cjs` (offline): editor helpers, pasted text, live-page check, worker switch, scheduler file.

`node scripts/test-content-publishing-e2e.cjs`: the real routes and worker with the real Supabase client against a throwaway
local PostgreSQL holding the real content schema. The SQL is kept outside this public repository; the file header lists the
three variables it needs. It reports `NOT RUN` without them.

## Owner screens

* `/admin/content`: publishing switch, setup checks, articles, alerts, history and "New article".
* `/admin/content/{id}`: approve, schedule, hold, retry, cancel; images, sandboxed preview and history.
* `/admin/content/{id}/edit`: writing, images, search details.

They call this API only and hold no credential. The preview is a script-less sandboxed frame with server-sanitized HTML.

## Route count

15 route files, 16 HTTP handlers under `/api/admin/content` (`route.ts` has GET and POST), plus the worker endpoint.
