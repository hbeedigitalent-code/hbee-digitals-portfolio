# Article publishing: activation, daily use and rollback

For the site owner. Nothing here happens automatically: until step 6, publishing stays paused.

Never put real email addresses, user ids or secrets in this file. This repository is public.

## Before activation

| Needed | Where |
|---|---|
| This code on `main` and deployed to Production | GitHub, Vercel |
| `CRON_SECRET` (already used by Email retry) | Vercel Production and GitHub repository secret |
| `CONTENT_WORKER_ENABLED` = `true`, Production only | Vercel, then redeploy |
| `CONTENT_WORKER_ENABLED` = `true` | GitHub repository variable |
| At least one alert recipient | Supabase (SQL below) |
| The setup checks on the publishing screen | no item marked MISSING |

Never add `CONTENT_WORKER_ENABLED` to Preview. The code refuses to publish from a Preview even if it is added.

Alert recipients (replace the placeholder; one row is expected):

```sql
UPDATE public.content_settings SET alert_recipients = ARRAY['owner@example.com'] RETURNING publishing_paused, cardinality(alert_recipients);
```

## Activation

1. Deploy with the Vercel variable unset. Open **Article publishing** and confirm it says PAUSED and "worker switched off".
2. Set the alert recipients.
3. Set the Vercel variable and redeploy. Press **Run safety check**; it must pass.
4. Set the GitHub variable. Under Actions, run **Content worker** once by hand. It must end with HTTP 200, and "Last run" on the
   publishing screen must update. Still paused: nothing is published.
5. Write, approve and schedule one real article for the next day.
6. Type RESUME and press **Resume publishing**. If articles are overdue, the screen says how many will go live.
7. Next morning, after 06:00 Lagos time: the article shows **Live**. Open it on the website.

## Daily use

* One article a day, at 06:00 Lagos time. GitHub may start a few minutes late.
* Editing an approved article removes its approval and date. The screen asks first.
* Change an article that is already live in **Insights**.

| Alert | What to do |
|---|---|
| Publishing failed | Open the article, read the error, then **Try publishing again** or choose a new date |
| Web address already used | Edit the article's web address, approve and schedule again |
| Image changed | Upload the image again, approve and schedule again |
| Live page not confirmed | Open the page. Then **Check live page again**, or **I checked it, it is live** |
| Public access check failed | Publishing pauses itself. Do not resume: the blog access rules in Supabase need to be looked at first |
| Worker was silent | Look at GitHub Actions. GitHub stops schedules after 60 days without repository activity |

A worker that never runs cannot report itself. If "Last run" is more than two hours old, look at GitHub Actions.

## Stop and roll back

1. **Pause all publishing now** on the publishing screen. It takes effect at once, even during a run.
2. If the screen is unavailable, set the GitHub variable to `false`, or remove the Vercel variable and redeploy.
3. To remove the feature: in Vercel, promote the previous Production deployment. No database change is needed; drafts, approvals
   and history are kept.
4. To take one live article down, set it to draft in **Insights**.

## Vercel plan

The schedule runs on GitHub, so it does not depend on the Vercel plan. A run is limited to 60 seconds and stops taking new work at
50 seconds; anything left is done by the next run.
