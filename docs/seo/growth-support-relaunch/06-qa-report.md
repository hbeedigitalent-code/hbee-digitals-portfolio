# Technical QA report (15 December 2026)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass, no errors |
| `npm run build` | Pass (exit 0). Google Fonts fetches were blocked in the sandbox and retried; build used the fallback and completed |
| `npm run lint` | Not runnable: `next lint` prompts for interactive ESLint setup (repo uses `eslint.config.mjs`). Not changed |
| `scripts/test-growth-support.cjs` | 22 checks pass (assertions updated for the new copy: title length, single CTA language, ten FAQ items, WhatsApp number, no preferential terms) |
| test-technical-seo, test-capability-seo, test-entity-clarity, test-conversion-measurement, test-about-entity-hero, test-services-semantic, test-homepage-modules, test-bfcm-checklist, test-how-we-work-growth-review | Pass |
| `scripts/test-social-previews.cjs` | 12 pass, 1 fail: P12 fails on any modified file outside its allow-list from an earlier workstream. It was already failing before this work (`docs/consultation-booking.md` modified, `docs/seo/` untracked). Not a behavioural failure |
| Local production server, `/growth-support` HTML | Title, description, canonical (no parameters), OG image URL, one H1, 10 FAQ items, WhatsApp link present; no meta keywords; "Apply for Growth" absent |
| Screenshots (headless Edge) | Desktop 1280 and tablet 820 render correctly, hero and first sections inspected. Only the top of the tablet page and the upper desktop page were inspected |
| Mobile 390 | **Not verified.** Headless Edge enforces a minimum window width, so the 390 capture was cropped and inconclusive |
| `/og/page/growth-support` locally | Could not render on Windows: `@vercel/og` fails on a `file:\c:\...` font path locally. Existing card kinds render on production (Linux). **Verify the new card after deploy** |
| Form submission | Not exercised: no real submissions, emails or database rows were created. Server code is untouched and its tests pass |
| Lighthouse, PageSpeed, Rich Results Test, Core Web Vitals field data | Not run |
