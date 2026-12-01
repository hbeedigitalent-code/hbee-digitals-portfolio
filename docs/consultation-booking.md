# Consultation booking

- **Phase 01** (public booking) and **Phase 02** (appointment management) are built. Neither is in production.
- **Nothing is switched on:** no appointment SQL has been applied, no Calendly webhook subscription exists, no signing key is
  configured and the email retry schedule is disabled.

Platform behaviour below was read from Calendly, Supabase, Vercel and GitHub documentation, and from Calendly's embed script
(1 December 2026). Delivery behaviour has **not** been verified on the Hbee accounts.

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
- The site sets no page-level Content Security Policy. If one is added later it must allow the script from
  `assets.calendly.com` and the frame from `calendly.com` (confirm the full list in a report-only run).
- The newsletter popup does not open on the scheduler page.

## Phase 02: how a booking travels

1. The visitor books in Calendly (embed or direct link).
2. Calendly calls `POST /api/webhooks/calendly` with a signed delivery.
3. The server verifies the signature, then one database function stores the booking.
4. One Admin notification and one team email are created. Open Admin screens refresh.
5. The team records the outcome and follow-up in **Admin > Appointments**.

Calendly stays the authority for times and changes. The site cannot reschedule or cancel.

| Piece | Where |
|---|---|
| Rules, labels, validation, retention period | `src/lib/appointments/model.ts` |
| Signature and payload handling | `src/lib/appointments/calendly-webhook.ts` |
| Processing, notification, email queueing | `src/lib/appointments/process-event.ts` |
| Unprocessable deliveries and recovery | `src/lib/appointments/delivery-failures.ts` |
| Webhook route | `src/app/api/webhooks/calendly/route.ts` |
| Admin routes and screens | `src/app/api/admin/appointments/`, `src/app/admin/appointments/`, `src/components/admin/appointments/` |
| Team email | `src/lib/emails/admin-appointment-notification.ts` |
| Live updates | `src/lib/notifications/`, `src/components/notifications/useAdminUpdates.ts` |
| Campaign data rule | `src/lib/site/campaign-labels.ts` |
| Email worker and retention | `src/app/api/cron/email-events/route.ts`, `.github/workflows/email-retry.yml` |
| Owner setup tool | `scripts/calendly-webhook.cjs` |
| SQL (not applied) | `scripts/admin-appointments-00` to `05` |

## Database

| Table | Holds |
|---|---|
| `appointments` | One row per Calendly invitee: booking details from Calendly; outcome, notes, follow-up and retention hold from the team |
| `appointment_webhook_events` | One marker per processed delivery (no contents) |
| `appointment_delivery_failures` | Signed deliveries that could not be processed, with contents until resolved (30 days at most) |

Row level security is on with no policy and no browser-role privilege. Only server code reads or writes, after the Admin
routes verify session, admin 2FA and active membership. Phone numbers are not stored.

**Notification access gate.** Appointment details appear in Admin notifications, so `01-forward.sql` first inserts one probe
notification, reads it back as a signed-out visitor, an unknown signed-in user and every portal client, removes it, and
**aborts** if any of them could see it. The preflight reports the same policies for reading. Until the SQL succeeds the
webhook stores nothing, so no appointment notification can be created.

**Existing trigger.** Production has `update_notifications_updated_at` on `public.notifications`. Both scripts accept it only
if its live definition is plain `updated_at` maintenance: that name, `BEFORE UPDATE FOR EACH ROW` only, plpgsql, and a body
that does nothing but set `new.updated_at` to the current time and return the row. The probe is inserted and deleted, never
updated, so it cannot fire it. Any other trigger, or a different definition, fails the preflight (its detail column shows the
definition) and aborts the migration. The scripts never alter, disable or drop it.

## Webhook behaviour

| Situation | Response and effect |
|---|---|
| No signing key, or tables missing | 503, nothing stored |
| Missing, wrong or expired signature | 401, nothing stored |
| Body over 256 KB | 413 |
| Event types other than created / canceled | 200, ignored |
| Signed but unreadable, or refused by the database as bad data | Stored for recovery and an admin notified, **then** 200. If either fails: 500 / 503, so Calendly repeats it |
| Repeat of a processed delivery | 200, no change, nothing sent |
| Temporary database, notification or queue failure | 500; Calendly retries; the retry finishes the work once |
| Reschedule, either order | Old row `rescheduled`, new row `scheduled`, one "rescheduled" notice and email |
| Booking delivered after its cancellation | Stays `canceled` |

### Replay window: 25 hours (reviewed, unchanged)

Calendly retries failed deliveries for about 24 hours and does not state whether a retry is signed with a new timestamp. A
shorter window could reject every retry and end with the subscription disabled. A replay inside the window changes nothing:
the delivery marker is stored in the database, so idempotency does not depend on the window. Each accepted or failed
delivery logs `signature_age_s`. If retries show small ages, set `CALENDLY_WEBHOOK_MAX_AGE_SECONDS` (180 to 90000).

### Recovering an unprocessed delivery

1. Admin shows a notification, a dashboard tile and a panel at the top of **Appointments**.
2. Find the booking in Calendly using the name, email and time shown.
3. After a code fix, choose **Process again**. Otherwise handle it by hand and choose **Mark handled** with a note.
4. Either choice removes the stored contents. Unresolved contents are removed after 30 days; the record remains for 12 months.

Not covered: if the application is unreachable or failing for more than 24 hours, Calendly stops retrying and disables the
subscription. Run `calendly-webhook.cjs check`, recreate it, and compare Calendly's scheduled events with Admin.

## Notifications, live updates and email

- Types `appointment_booked`, `appointment_rescheduled`, `appointment_canceled`, `appointment_delivery_failed`.
- The server sends an **empty** broadcast on the private channel `admin:notifications`; screens re-read through the protected
  API. Without script `04` they refresh every minute while visible.
- **Script 04 does not require changing any global Realtime setting.** The application uses only this private channel, but do
  not turn off "Allow public access" without first checking every other client of the project.
- Team email subjects: "New discovery call booked — Hbee Digitals", "Discovery call rescheduled — Hbee Digitals",
  "Discovery call canceled — Hbee Digitals". Visitors receive Calendly's messages only.

### Email retries every 30 minutes

`.github/workflows/email-retry.yml` calls the existing worker at minutes 7 and 37. It is off until the owner sets the
repository secret `CRON_SECRET` and the variable `EMAIL_RETRY_ENABLED=true`, and only runs from `main`. The repository is
public: the workflow prints the HTTP status only. Standard GitHub-hosted runners are free for public repositories.
Schedules can start late and are disabled after 60 days without repository activity. The daily Vercel cron stays.

**Trade-off:** the worker gives each email five attempts. Retrying every 30 minutes uses them within hours, where the daily
schedule spread them over days. After a longer provider outage, check the email logs for failed messages.

## Retention (12 months)

- Due 12 months after the scheduled end of the call. `purge_expired_appointments()` runs with every email worker call (daily
  from Vercel, every 30 minutes once the workflow is on) and deletes the record, its markers and its Admin notifications.
- **Exceptions:** on the appointment, **Keep longer** requires a written reason and a review date within 12 months. When the
  date passes, the record is due again.
- **Visibility:** records more than two days past due raise a notice in Admin. A cleanup failure makes the worker answer 500,
  so the scheduled run shows as failed.
- **Deletion on request:** cancel any upcoming call in Calendly, then use **Delete record**. It removes the record and its
  notifications; a late redelivery cannot recreate it.

### Monthly owner procedure

Copies outside this system are not deleted automatically. Once a month:

1. Delete calendar events and team emails for consultations older than 12 months, unless the appointment has a hold.
2. For a deletion request, also remove what you can from Calendly, the calendar and email, and ask Calendly for the rest.
3. Check Appointments for retention or unprocessed-update notices, and review holds.
4. Confirm the **Email retry** workflow is still enabled and succeeding, and run `calendly-webhook.cjs check`.

## Campaign data

Only `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` are used, and only values that are plain labels: letters,
digits, space, `. _ -`, up to 80 characters; no long digit runs, identifiers or tokens. The same rule applies to the
Calendly frame, to bookings stored from Calendly and to GA4. Calendly's embed script copies six parameters from the page
address by itself, so the booking page blanks every one it does not approve. A filter cannot recognise a person's name typed
into a campaign link: do not put names in campaign links.

## Conversion tracking

| Signal | Source | Meaning | A conversion? |
|---|---|---|---|
| `booking_cta_clicked`, `booking_page_viewed`, `booking_scheduler_opened` | Browser, GA4 | Interest | No |
| `booking_completed_browser` | Browser, GA4 | Calendly reported a booking in this browser | Indicator only |
| Appointment row | Signed webhook, database | Verified booking | **Yes** |

A reschedule is not a new conversion: count rows with no `rescheduled_from_invitee_uri`. Records are deleted after 12 months,
so keep any longer-term totals yourself. Nothing is sent to GA4 from the server, and no personal data is sent.

## Production release

Preview deployments behind Vercel login cannot receive Calendly deliveries. Assume previews use the production database.

**One deployment.** Batch 01, Phase 01 and Phase 02 are consecutive commits on the Phase 02 branch, and `main` fast-forwards
to its tip. Releasing the tip once is preferred: it avoids running Phase 01 alone, which would let Calendly's embed copy
unfiltered page-address parameters and would lack the privacy wording. Relative to `main` there is no dependency or build
configuration change; the new settings are one required environment variable and one optional one. The code runs safely
before the SQL, but apply the SQL first so the published retention promise is backed from the start.

1. **SQL** (Supabase SQL editor, production), in order: `00-preflight-readonly` (every row PASS) → `01-forward` →
   `03-verify-readonly` (every row PASS). Optional: `04-realtime-forward`.
2. **Vercel** > Settings > Environment Variables (Production): add `CALENDLY_WEBHOOK_SIGNING_KEY`; confirm
   `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `NEXT_PUBLIC_SITE_URL`, `ADMIN_NOTIFICATION_EMAIL`. Leave `CRON_SECRET`
   as it is: confirm under the project's Cron Jobs / logs that `/api/cron/email-events` answers 200.
3. **Deploy:** confirm `main` has not moved, then `git push origin <tested Phase 02 commit>:refs/heads/main`. Check the home
   page, `/book-a-call`, `/privacy`, `/cookies`, the notification bell and **Admin > Appointments**.
4. **Retry schedule:** GitHub > Settings > Secrets and variables > Actions: secret `CRON_SECRET` (the existing value),
   variable `EMAIL_RETRY_ENABLED` = `true`. Run **Email retry** from the Actions tab; it must succeed.
5. **Verify, then subscribe** (commands below).
6. **Test booking:** book with your own address, reschedule it and cancel it. Check the Meet link, notifications, emails and
   the appointment.

### Signing key

PowerShell 7, then save it in your password manager:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

**`CRON_SECRET` needs no change.** The workflow sends it exactly as Vercel's own cron does, whatever characters it has. Copy
the existing value into the GitHub secret. Only if you cannot retrieve the value, and want the 30-minute schedule, replace
it: set the new value in Vercel and GitHub and redeploy once, after which both existing Vercel cron jobs use it
automatically. The release itself does not depend on this; the daily jobs keep running.

### Activation commands (repository folder, on `main` content)

Calendly token: profile menu > Developer > Personal access tokens, with `webhooks:write`, `webhooks:read` and `users:read`
(add `scheduled_events:read` if creation asks for it).

```powershell
$env:CALENDLY_WEBHOOK_SIGNING_KEY = Read-Host "Signing key" -MaskInput
node scripts/calendly-webhook.cjs verify-endpoint --url https://hbeedigitals.com/api/webhooks/calendly
$env:CALENDLY_API_TOKEN = Read-Host "Calendly token" -MaskInput
node scripts/calendly-webhook.cjs check
node scripts/calendly-webhook.cjs create --url https://hbeedigitals.com/api/webhooks/calendly
node scripts/calendly-webhook.cjs create --url https://hbeedigitals.com/api/webhooks/calendly --confirm
```

`verify-endpoint` passes only when the live site refuses unsigned requests, accepts your key and reports its database, email
and worker secret as ready. `create --confirm` repeats that check and will not subscribe if it fails. Close the terminal
afterwards. Never paste a key or token into a chat.

### Environment variables (server only; never `NEXT_PUBLIC_`)

| Variable | Where | Use |
|---|---|---|
| `CALENDLY_WEBHOOK_SIGNING_KEY` | Vercel; your terminal during setup | Verify deliveries (required) |
| `CALENDLY_WEBHOOK_MAX_AGE_SECONDS` | Vercel | Optional, tighter replay window |
| `CALENDLY_API_TOKEN` | Your terminal only | Manage the subscription; the website does not use it |
| `CRON_SECRET` | Vercel (existing) and GitHub secret | Email worker and retention |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`, `NEXT_PUBLIC_SITE_URL` | Vercel (existing) | Database, email, Admin links |

### Rollback

Delete the subscription (`calendly-webhook.cjs delete --id <id> --confirm`), set `EMAIL_RETRY_ENABLED` to `false`, roll back
the Vercel deployment, and only if wanted run `05-realtime-rollback` and `02-rollback` (it refuses to drop appointments or
unresolved failures unless confirmed in the session). Export first. Note that rolling back the deployment also restores the
earlier privacy wording.

## Known limitations

- Not tried against the real Calendly delivery, Supabase or Resend accounts.
- A Google Meet link may not exist yet when Calendly sends the booking; use the calendar invitation.
- No reconciliation job and no import of earlier bookings.
- Calendly no-show events are not subscribed; record no-shows as an outcome.
- Appointments are not linked to CRM leads or merchants.
- Failed emails have no Admin retry button.

## Tests

| Script | Covers |
|---|---|
| `test-appointments-sql.cjs` | Access gate, migration, booking function, failures, retention, deletion, access rules, rollback |
| `test-appointments-webhook.cjs` | Signature, replay, payloads, pipeline, unprocessable deliveries, readiness, worker retention |
| `test-appointments-admin.cjs` | Admin gate, list, updates, recovery, holds, deletion, live updates |
| `test-appointments-setup.cjs` | Owner setup tool |
| `test-appointments-release.cjs` | Campaign data, policy wording, notification panels, retry workflow |

The database parts need PGlite (not a project dependency). Install it outside the repository and set `PGLITE_PATH` to the
`@electric-sql/pglite` folder; without it those parts report SKIPPED. They use stand-ins for the surrounding production tables
and prove nothing about production or about two simultaneous database connections.
