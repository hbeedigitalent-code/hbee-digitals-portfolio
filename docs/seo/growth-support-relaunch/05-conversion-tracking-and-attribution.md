# Conversion tracking and campaign attribution

## What already existed (reused; no second tracking script was added)

GA4 via the existing consent-gated `gtag` helper in `src/lib/analytics.ts`. Events fire only after cookie consent is accepted and carry no names, emails, store URLs or answers.

| Step | Event | Status |
|---|---|---|
| Page view | GA4 `page_view` (single sender) | Existing |
| Primary CTA click | `growth_support_cta_clicked` (`cta_location`: `hero` or `final_cta`) | Existing; location values updated for the new layout |
| Form started | `growth_support_application_started` (once per page view) | Existing |
| Successful submission | `growth_support_application_submitted` (new, non-duplicate only, receipt-deduplicated) | Existing |
| WhatsApp click | `growth_support_whatsapp_clicked` (`cta_location`: `hero` or `application`) | **Added** (event name and link component) |

The event names keep the word "application" because renaming them would split historical GA4 data. In reports, read them as "enquiry" events.

Growth Review, Contact and booking events (`growth_review_request_*`, `booking_*`) are untouched.

## Scouting URLs

The page reads `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` in the browser and sends them with the form (stored on the `contact_submissions` message as an attribution block). Canonical stays `https://hbeedigitals.com/growth-support` without parameters.

- Email: `https://hbeedigitals.com/growth-support?utm_source=outreach&utm_medium=email&utm_campaign=growth_support_2027`
- WhatsApp: `https://hbeedigitals.com/growth-support?utm_source=outreach&utm_medium=whatsapp&utm_campaign=growth_support_2027`

Use `utm_content` to tell message variants apart (for example `nomination_v1`). Keep parameter values lowercase and plain; the site discards unusual values from analytics.

## Reporting segments (GA4 explorations and the Admin inbox)

| Segment | How to read it |
|---|---|
| Organic search | Source `google` / `bing`, medium `organic`, landing page `/growth-support` or service pages |
| Direct outreach | `utm_source=outreach` |
| Social | LinkedIn / Instagram referrals |
| Referral | Other referrers |
| Growth Support enquiries | `growth_support_application_submitted` |
| Free Growth Review requests | `growth_review_request_submitted` |
| Qualified conversations, paid projects | **Not measurable in GA4.** Record them by hand from the Admin inbox (qualified = a real discussion held; paid = payment received). Do not equate a form submission with a client |

## Unverified

Event delivery to GA4 has not been observed live in this session (needs consent accepted and GA4 DebugView, which requires account access). Confirm after deploy.
