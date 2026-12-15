# Growth Support page: what changed and why

Journey the page now serves: Scouting -> Nomination -> Prospect response -> Initiative explanation -> **this page** -> Business discussion -> Agreed scope -> Payment -> Implementation -> Feedback -> Permission-based case study.

## Page flow (before -> after)

| Before (10 sections) | After (10 sections) |
|---|---|
| Hero "2027 Starts Now" | Hero: "Your Store Has Been Nominated for Growth Support" |
| Why now (holiday timeline, 7 situations) | What your nomination means (is / is not) |
| Six areas | Six areas, trimmed to "when it helps" + practical work examples |
| Implementation examples | Starter projects (five small, concrete examples) |
| Investment (with "preferential engagement terms") | Investment: "Suitable projects start from $75 USD" |
| How support is structured (dark section) | removed (content folded into FAQ and process) |
| Who should apply | removed (duplicated the form's purpose) |
| How it works (5 steps + framework visual) | How it works (4 steps; feedback and permission-based case study noted) |
| Application form | Genuine work (four published projects) |
| Final CTA | FAQ (10 questions, native details elements) |
| | Enquiry form, then final CTA |

## Specific changes

- **Nomination first.** H1, lede and a dedicated section say what a nomination is and is not: an invitation to talk; not a cash grant, scholarship, guaranteed award, automatic acceptance or a free service. The page still reads correctly to someone arriving from search.
- **One primary CTA: "Discuss Your Store"** on the hero, the final section and the form's submit button. "Apply for Growth Support" and "Submit application" no longer appear.
- **WhatsApp secondary path** using the number already published on `/contact` and in the floating button, with a pre-filled "my store was nominated" message. No new number or destination.
- **$75 wording** matches the brief: "Suitable, clearly defined projects start from $75 USD. Larger or more complex requirements are scoped and priced separately." The approved total-fee note (not a deposit, hourly rate or application fee; taxes and third-party costs disclosed separately) is kept. The "preferential engagement terms" block is removed because it had no operational definition.
- **Friction.** Form fields are unchanged and the endpoint, validation, Turnstile, honeypot, rate limit, database row and emails are untouched. Preferred timing and investment range now start on their non-committal answers ("Flexible", "Not sure yet") and are labelled Optional; the server still receives a valid value for both. Required: name, email, business, store URL, biggest challenge, area of support.
- **Proof.** Four existing public pages linked with one-line descriptions taken from those pages (Beautovia Essence case study, Zappyo, Seed To Surf, Free Pour Jennys). No metrics, outcomes or testimonials are claimed, and the page says so.
- **FAQ.** The ten questions in the brief, answered without fixed timelines or new promises. No FAQPage structured data was added (Google restricts FAQ rich results for most sites; the page keeps WebPage + BreadcrumbList).
- **Metadata.** Title `Growth Support Initiative for Shopify Stores | Hbee Digitals` (59 characters); description 143 characters; canonical unchanged and parameter-free; generated social card at `/og/page/growth-support`.
- **Separation.** Growth Review is still described as a separate free offer; nothing in the two offers' promises, forms or terms was merged.

## Items to confirm

- The hero still shows the campaign period label "December 2026 - Q1 2027" (`GROWTH_SUPPORT_CAMPAIGN.periodLabel`). Review it in early January.
- "No obligation after we talk" and "Newer live stores are welcome" restate the previous page and the brief. Tell me if either should change.
- Page not yet viewed in a browser at desktop, tablet and mobile widths (see QA report).
