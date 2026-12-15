# Growth Support conversion and full-site SEO: audit and implementation

Date: 15 December 2026. Branch: `growth-support/conversion-seo-relaunch` (from `origin/main` at 955f09c).
Repository confirmed as the source of hbeedigitals.com: remote `hbeedigitalent-code/hbee-digitals-portfolio`; AGENTS.md names it the primary worktree. `C:\Users\USER\hbee-growth-support` is a linked worktree on `growth-support-initiative-landing-page` (same commit as `origin/main`, 955f09c) and was not touched.

## What could and could not be verified

| Area | Status |
|---|---|
| Live crawl of robots.txt, sitemap and all 45 URLs (status, canonical, robots, title, description, H1, JSON-LD types, image alt, OG image) | Done 15 Dec 2026 against production |
| Keyword volumes, difficulty, competitor traffic | Unavailable: no keyword platform. Nothing in this folder claims a number |
| Search Console, Bing Webmaster, GA4 data | No authorized access in this session. Account-level actions listed at the end |
| Rich Results Test, PageSpeed Insights, Lighthouse | Not run (no browser or network tooling in this session). Structured data was reviewed in code and in the served HTML only |
| Competitor SERP review | Not repeated; the 2 Dec 2026 research in `../b61-demand-research/` is the evidence base (qualitative) |

## Live crawl results (45 URLs)

| Check | Result |
|---|---|
| Sitemap | 45 URLs, all HTTP 200, all self-canonical, all `index, follow`. No private, noindex or redirected URLs listed |
| robots.txt | Allows `/`; disallows `/admin`, `/admin-2fa-challenge`, `/client-portal`, `/api`. Points to the sitemap. Public pages are not blocked. Left unchanged |
| `/client-login` | 200 with `noindex, nofollow, nocache`; not in the sitemap. Correct |
| `/growth-review/received` | Noindex confirmation state; not in the sitemap. Correct |
| Hostname | `http://` and `www.` both 308 to `https://hbeedigitals.com/` (one hop). Correct |
| H1 | Exactly one per page on all 45 |
| Image alt | No `<img>` without an `alt` attribute on any of the 45 pages |
| Structured data | Organization + WebSite on every page; BreadcrumbList on all non-home pages; Service on the six capability pages; BlogPosting on articles; CollectionPage / AboutPage / ContactPage where relevant. No review, rating or address claims |
| Open Graph image | Articles and work pages already use generated 1200x630 cards. Every other top-level page used the one default image |
| Meta keywords | Present site-wide (generic list). Google ignores the tag |

## Issues and what was done

| # | Current state | Problem and why it matters | Implementation | Verification |
|---|---|---|---|---|
| 1 | `/growth-support` opened with "2027 Starts Now" and "Apply for Growth Support" | Did not match the outreach line "Your store has been nominated"; application framing felt like procurement | Rebuilt hero, copy and CTA language (see 02) | Source tests; page not yet viewed in a browser |
| 2 | Legal pages had 32-35 character descriptions ("Cookie Policy for Hbee Digitals.") | Weak snippets; no information | Descriptive, accurate descriptions for `/privacy`, `/terms`, `/cookies` | tsc + technical SEO test; **live check pending deploy** |
| 3 | Descriptions over 160 characters on `/work` (183), `/bfcm-readiness-checklist` (172), `/services` (171), `/how-we-work` (168), `/about` (163), `/` (165) | Truncated in results | Tightened to 160 or less, meaning preserved | Same as above |
| 4 | `/case-studies` description 87 characters | Too thin for the hub page | Rewritten (about 140 characters) | Same as above |
| 5 | Homepage title "Hbee Digitals - Digital Growth Studio" says nothing about Shopify or ecommerce | Weak match to the audience | `Shopify & Ecommerce Growth Studio | Hbee Digitals`; description now names Abuja, Shopify and ecommerce | Same as above |
| 6 | One default social image on `/services`, `/growth-review`, `/growth-support` | Identical previews when shared (Growth Support is shared directly in outreach) | New `page` card kind (`/og/page/{slug}`) using the existing card renderer and a fixed allow-list of titles in `src/lib/site/page-cards.ts`; wired to the three pages | tsc + social-preview tests; **live card check pending deploy** |
| 7 | Generic site-wide meta keywords | No value to Google; adds noise | Removed from `src/app/layout.tsx`. Article-level keywords (from the CMS focus keyword and tags) are untouched | tsc |
| 8 | Insight titles over 60 characters (about 12 articles, up to 80) | Likely truncated in results | **Not changed.** Titles come from the CMS (`seo_title`); changing them is a production data edit. Recommended replacements below | n/a |
| 9 | 9 BFCM and Black Friday articles | Seasonal; dormant until autumn 2027 | **Retained.** No deletion or redirect (no replacement exists). See 04 | n/a |

### Recommended insight title edits (owner, in the Insights admin; not applied)

| Slug | Current (chars) | Suggested |
|---|---|---|
| shopify-redesign-vs-optimization | 80 | Shopify Redesign vs Optimization: Which Do You Need? |
| how-to-build-product-pages-that-answer-buying-questions | 79 | Shopify Product Pages That Answer Buying Questions |
| ecommerce-conversion-mistakes-costing-sales | 75 | 10 Ecommerce Conversion Mistakes Costing You Sales |
| first-five-things-customers-should-understand-about-your-brand | 74 | 5 Things Customers Should Understand About Your Brand |
| q3-growth-readiness-why-most-ecommerce-stores-struggle-to-scale | 73 | Ecommerce Growth Readiness: Prepare Before You Scale |
| product-page-questions-before-black-friday | 70 | 7 Product Page Questions to Answer Before Black Friday |

(Titles are shown without the "| Hbee Digitals" suffix the template adds; target 45-50 characters before the suffix.) The Q3 article's slug still says Q3: keep the slug (changing it needs a redirect) and refresh the introduction instead.

## Not changed, by design

Sitemap generation, robots rules, canonical handling, admin and portal protections, Growth Review, the application endpoint, Turnstile, rate limiting, email handling, database. No `llms.txt`, no keyword pages, no city pages.

## Account-level actions still outstanding (need your access)

1. Search Console: after deploy, inspect `/growth-support`, `/`, `/services`, `/growth-review` and request indexing for those four only.
2. Search Console: export queries and pages (16 months) to replace the hypotheses in 03 with measurements.
3. Bing Webmaster Tools: confirm the property and the sitemap; IndexNow support is not implemented in this codebase and was not added.
4. Run Rich Results Test and PageSpeed Insights on the updated pages after deploy.
5. Insights: apply the title edits above if you agree.
