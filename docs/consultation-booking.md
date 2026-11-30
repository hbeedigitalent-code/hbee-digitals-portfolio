# Consultation booking

Phase 01 is implemented in code. Phase 02 below is a **design only**: no webhook subscription, migration, table or credential
exists. Platform facts were read from Calendly and Supabase documentation on 30 November 2026; re-check them before building.

## Phase 01: public booking

| Piece | Where |
|---|---|
| Scheduling link and Calendly addresses (written once) | `src/lib/site/booking.ts` |
| Page | `/book-a-call` (`src/app/(site)/book-a-call/page.tsx`) |
| Inline scheduler | `src/components/site/booking/CalendlyScheduler.tsx` |
| Entry points | Contact section, Growth Review confirmation, `/services`, each service page, footer |
| Tests | `scripts/test-booking.cjs` |

- Calendly is requested only after the visitor presses **Show available times**. The direct link is always on the page.
- Calendly's own cookie notice stays on. Colors and branding are left as Calendly provides them.
- The site sets no page-level Content Security Policy, so none was changed. If one is added later it must allow the script from
  `assets.calendly.com` and the frame from `calendly.com` (confirm the full list in a report-only run).
- The newsletter popup does not open on the scheduler page.
- The header is unchanged.

### Browser events (consent-gated, no personal data)

| Event | Meaning |
|---|---|
| `booking_cta_clicked` | A booking link was clicked. `cta_location` says which |
| `booking_page_viewed` | `/book-a-call` was viewed |
| `booking_scheduler_opened` | Calendly reported that the calendar was shown |
| `booking_completed_browser` | Calendly reported a booking in this browser. **Not a verified appointment** |

Parameters: `form_name`, `conversion_type`, `cta_location` and campaign labels. Do not mark `booking_completed_browser` as
the authoritative conversion.

## Phase 02: appointment management (design)

### Verified Calendly behavior

- Webhooks and the API are available on all plans. Organization-scope subscriptions need an owner or admin.
- Events: `invitee.created`, `invitee.canceled`, `invitee_no_show.created`, `invitee_no_show.deleted`.
- Signature header `Calendly-Webhook-Signature: t=<unix>,v1=<hex>`, HMAC-SHA256 over `t + "." + body`. A signing key is
  optional when the subscription is created: always set one.
- The invitee payload carries `uri`, `email`, `name`, `status`, `rescheduled`, `old_invitee`, `new_invitee`, `cancel_url`,
  `reschedule_url`, `cancellation`, `tracking` (UTM), `questions_and_answers` and `scheduled_event` (start, end, location with
  `join_url` for conference types).
- A reschedule sends both a canceled event (`rescheduled: true`) and a created event.
- Failed deliveries retry for 24 hours with backoff; the subscription can then be disabled and must be recreated. Its `state`
  (`active` / `disabled`) can be read from the API, and scheduled events can be listed for reconciliation.
- Free plan API limit: 50 requests per user per minute.

### Data (proposed, no migration written)

`appointments`: `id`, `calendly_invitee_uri` (unique), `calendly_event_uri`, `status` (`scheduled`, `canceled`,
`rescheduled`, `completed`, `no_show`), `starts_at`, `ends_at`, `invitee_name`, `invitee_email`, `invitee_timezone`,
`join_url`, `cancel_url`, `reschedule_url`, `canceled_by_type`, `cancel_reason`, `previous_appointment_id`, campaign fields,
`outcome`, `outcome_notes`, `created_at`, `updated_at`, `anonymised_at`.

`appointment_webhook_events`: `id`, `dedupe_key` (unique), `event`, `signed_at`, `received_at`, `state` (`received`,
`processed`, `failed`, `ignored`), `attempts`, `last_error` (no personal data), `payload` (purged on a short schedule).

Access: row level security on, **no** anon or authenticated grants. Only server code reads or writes. Admin screens go through
routes guarded by `requireActiveAdmin()`, because row level security cannot see the admin 2FA cookie
(`docs/admin-production-release-a4.md`, section 7). Forward, rollback and read-only verify scripts, as for earlier releases.

### Webhook endpoint: `POST /api/webhooks/calendly`

1. Read the raw body (size-limited) before any parsing.
2. Compute the HMAC over the raw bytes and compare in constant time. Reject without detail on failure.
3. Timestamp: Calendly's example allows 3 minutes. **Unverified:** whether a retry carries a new timestamp. Capture a real
   retry before enforcing a tight window, or retries could all be rejected. Deduplication is the main replay protection.
4. Insert into `appointment_webhook_events`; the dedupe key is a hash of event name, invitee URI and payload creation time.
   A duplicate answers 200 and does nothing.
5. Upsert the appointment by invitee URI. `canceled` is terminal, so an out-of-order `created` cannot revive it.
6. Reschedule: link through `old_invitee` / `new_invitee`, mark the earlier row `rescheduled`, and send **one** rescheduled
   notice, not a cancellation plus a booking.
7. Answer 2xx only after the event row is stored. Failed processing stays retryable from the stored row.

### Notifications

- Admin: `createNotification` with scope `admin`, entity `appointment`, and separate types for booked, rescheduled and
  canceled so they are not deduplicated together.
- Team email: existing outbox (`enqueueEmail`, event key per appointment and change) and email layouts, to
  `ADMIN_NOTIFICATION_EMAIL`, attempted immediately. The current retry worker runs **once a day**, which is too slow for a
  4-hour booking notice: drain on each webhook and review the cron schedule against the hosting plan.
- Invitees already receive Calendly's confirmations. Do not send a second one.
- Live Admin updates: a private Supabase Realtime broadcast channel carrying only an appointment id and change type, allowed by
  a policy on `realtime.messages` for active admins; the screen then refetches through the protected route. Policies are
  cached for the connection, and cannot check 2FA, which is why the signal holds no personal data.

### Admin management

Upcoming, past and canceled lists; detail with join and reschedule links (changes happen in Calendly, there is no reschedule
API); outcome (held, no-show, follow-up, proposal, not a fit) and notes; manual link to an existing enquiry or merchant.

### Recovery and retention

- Daily reconciliation: read the subscription state, list scheduled events from a start date, compare, and notify Admin of a
  disabled subscription or a missing appointment.
- Admin list of failed webhook rows and dead emails, with retry.
- Proposed retention (owner decision): purge raw payloads after 30 days; anonymize invitee details 24 months after the call;
  do not store question answers unless a use is agreed.

### Verified conversion

Record `booking_confirmed` in the database first (the authoritative count). Sending it to GA4 from the server needs the
Measurement Protocol, an API secret and a consent-respecting way to link the visit: decide separately. To attribute bookings,
pass the visit's campaign labels into the Calendly URL so they return in `tracking` (verify on the live account).

### Configuration (server only, never `NEXT_PUBLIC_`, never shared in chat or committed)

| Variable | Use |
|---|---|
| `CALENDLY_WEBHOOK_SIGNING_KEY` | Verify deliveries |
| `CALENDLY_API_TOKEN` | Create the subscription; reconciliation |
| `ADMIN_NOTIFICATION_EMAIL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` | Existing |

Owner steps, when Phase 02 starts:

1. Confirm your Calendly role is owner or admin.
2. Calendly: profile menu > Developer > Personal access tokens. Select `webhooks:write`, `scheduled_events:read` and
   `users:read` (to look up the organization address). The token is shown once.
3. Generate a signing key on your computer (PowerShell 7):
   `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`
4. Enter both values directly in the hosting provider's environment settings for Preview and Production.
5. After the endpoint is deployed, create the subscription with a script that reads the token from your own environment.
6. Review and run the database scripts; enable private Realtime channels.
7. Test book, reschedule and cancel end to end.

### Build order

1. Schema scripts and server-only data access, verified on staging.
2. Webhook endpoint with signature, dedupe and reschedule tests built from captured sample payloads.
3. Notifications and team email.
4. Admin screens and Realtime signal.
5. Reconciliation and failure views.
6. Subscription creation and end-to-end test, then verified conversion.
