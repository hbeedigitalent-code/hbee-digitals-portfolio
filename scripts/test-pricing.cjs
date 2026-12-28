// Offline coverage for pricing: the shared package data, /pricing, the six package pages, their links and page data.
// The approved figures are typed out here on purpose, so a wrong price in the data cannot pass by agreeing with itself.
//
// Run: node scripts/test-pricing.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const root = path.resolve(__dirname, '..')
const J = (x) => JSON.parse(JSON.stringify(x))
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const h = React.createElement
let count = 0
async function check(name, fn) {
  try {
    await fn()
    count += 1
  } catch (error) {
    console.error(`FAIL: ${name}`)
    throw error
  }
}

const css = new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : String(key)) })
const GALLERY = [['beautovia-essence-transformation', 'Beautovia Essence', '/case-studies/beautovia-essence-transformation'], ['free-pour-jennys', 'Free Pour Jennys', '/work/free-pour-jennys'], ['other', 'Other', '/work/other']].map(([slug, client, href]) => ({ id: slug, slug, client, href, services: [], image: { src: `https://x.supabase.co/${slug}.png`, alt: `${client} project preview` } }))
const PAIR = [{ src: 'https://x.supabase.co/before.png' }, { src: 'https://x.supabase.co/after.png' }]
function makeLoader(extra = {}) {
  const mocks = {
    'next/link': { __esModule: true, default: ({ children, ...props }) => h('a', props, children) },
    'next/image': { __esModule: true, default: ({ src, alt }) => h('img', { src, alt }) },
    'src/components/site/motion/SiteReveal': { SiteReveal: ({ as = 'div', id, className, children }) => h(as, { id, className }, children) },
    'src/components/site/booking/BookingCta': { BookingCta: ({ location, children }) => h('span', { 'data-cta': location }, children) },
    'src/lib/site/work-data': { getWorkDetail: async () => ({ beforeAfter: PAIR }) },
    'src/lib/site/home-data': { getFeaturedWork: async () => GALLERY },
    ...extra,
  }
  const cache = new Map()
  function load(relative) {
    const base = path.resolve(root, relative)
    const file = ['', '.ts', '.tsx'].map((ext) => base + ext).find((f) => fs.existsSync(f) && fs.statSync(f).isFile())
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }
    cache.set(file, mod)
    const localRequire = (name) => {
      if (name.endsWith('.module.css')) return css
      const target = name.startsWith('@/') ? `src/${name.slice(2)}` : name.startsWith('.') ? path.relative(root, path.resolve(path.dirname(file), name)).replace(/\\/g, '/') : null
      if (name in mocks) return mocks[name]
      if (target && target in mocks) return mocks[target]
      return target ? load(target) : require(name)
    }
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, console, process, URL, URLSearchParams, Date, Promise }, { filename: file })
    return mod.exports
  }
  return load
}

/** Text as a reader gets it: scripts removed, tags as spaces, entities decoded. */
const text = (html) =>
  html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:?])/g, '$1').trim()
const ldJson = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])

// Guide chapters 5 and 6.
const APPROVED = {
  'store-fix-plan': ['Store Fix Plan', 165, null, '3 working days', 'Up to 10 fixes', 'full', ['brand-positioning']],
  'conversion-fix-sprint': ['Conversion Fix Sprint', 990, 742.5, '5 to 7 days', 'Up to 8 fixes on the current theme', 'halves', ['commerce-experience']],
  'found-and-tracked-sprint': ['Found & Tracked Sprint', 800, 600, '5 to 7 days', 'Up to 10 priority pages', 'halves', ['discovery-traffic', 'digital-systems']],
  'repeat-buyer-setup': ['Repeat Buyer Setup', 1000, 750, '7 to 10 days', '2 flows, 6 emails in total', 'halves', ['retention-growth']],
  'trust-and-creative-pack': ['Trust & Creative Pack', 1200, 900, '7 to 14 days', '4 videos of up to 30 seconds, 6 images, 1 trust section', 'halves', ['creative-ugc']],
  'monthly-growth-plan': ['Monthly Growth Plan', 770, 577.5, '3-month minimum', 'Up to 10 hours a month. Unused hours do not roll over', 'monthly', ['commerce-experience', 'discovery-traffic', 'retention-growth', 'creative-ugc']],
}
const DISPLAY = { 'store-fix-plan': ['$165'], 'conversion-fix-sprint': ['$990', '$742.50'], 'found-and-tracked-sprint': ['$800', '$600'], 'repeat-buyer-setup': ['$1,000', '$750'], 'trust-and-creative-pack': ['$1,200', '$900'], 'monthly-growth-plan': ['$770 a month', '$577.50 a month'] }
const BUILT = Object.keys(APPROVED)
/** The four pages that share PackagePage: page key → slug. */
const SHARED = { found: 'found-and-tracked-sprint', repeat: 'repeat-buyer-setup', creative: 'trust-and-creative-pack', monthly: 'monthly-growth-plan' }
const CONDITION = 'Pay 25% less if you agree to let us document the project. We’ll ask for your separate written approval before we publish your name, screenshots, words or results. Confidential information stays private.'

async function main() {
  const load = makeLoader()
  const P = load('src/lib/pricing/packages')
  const nav = load('src/components/site/navigation')
  const render = async (rel, loader = load) => renderToStaticMarkup(await loader(rel).default({}))
  const files = { pricing: 'src/app/(site)/pricing/page', sprint: 'src/app/(site)/pricing/conversion-fix-sprint/page', plan: 'src/app/(site)/pricing/store-fix-plan/page', ...Object.fromEntries(Object.entries(SHARED).map(([k, s]) => [k, `src/app/(site)/pricing/${s}/page`])) }
  const page = {}
  for (const [key, rel] of Object.entries(files)) page[key] = await render(rel)

  await check('1. six packages, with the approved price, delivery, limit, payment and service', () => {
    assert.deepEqual(J(P.PACKAGES.map((p) => p.slug)), Object.keys(APPROVED))
    for (const p of P.PACKAGES) {
      assert.deepEqual(J([p.name, p.standard, p.caseStudy, p.delivery, p.limit, p.payment, p.services]), APPROVED[p.slug], p.slug)
      assert.deepEqual([P.standardPrice(p), P.caseStudyPrice(p)].filter(Boolean), DISPLAY[p.slug])
      if (p.caseStudy !== null) assert.equal(p.caseStudy, p.standard * (1 - P.PRICING_SETTINGS.caseStudyPercent / 100), `${p.slug} is 25% less`)
      assert.ok(p.includes.length && p.problem)
      for (const s of p.services) assert.ok(nav.CAPABILITIES.some((c) => c.href === `/services/${s}`), `${s} is a real service page`)
    }
    assert.deepEqual(J(P.PAYMENT_TERMS), { full: 'Paid in full before work starts', halves: '50% to start and 50% on delivery', monthly: 'Paid at the start of each month' })
  })

  await check('2. one source: no price is typed outside the shared data', () => {
    const dir = 'src/components/site/pricing'
    const own = [...fs.readdirSync(path.join(root, dir)).map((f) => `${dir}/${f}`), 'src/lib/pricing/schema.ts', ...Object.values(files).map((f) => `${f}.tsx`)]
    for (const f of own) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      assert.doesNotMatch(code, /\$\d|\b(165|990|742|800|1000|1200|770|577)\b/, `${f} types a price`)
    }
  })

  await check('3. every card on /pricing shows its own prices, condition, limit, delivery and payment', () => {
    const cards = page.pricing.split(/<li id="/).slice(1)
    assert.equal(cards.length, 6)
    for (const raw of cards) {
      const slug = raw.slice(0, raw.indexOf('"'))
      const p = P.getPackage(slug)
      const t = text('<li id="' + raw.slice(0, raw.indexOf('</dl>') + 600).split('<li id=')[0])
      for (const bit of [p.name, ...DISPLAY[slug], p.delivery, p.limit, P.PAYMENT_TERMS[p.payment], ...p.includes]) assert.ok(t.includes(bit), `${slug}: ${bit}`)
      assert.equal(/case study agreement: 25% less/.test(t) && t.includes('Pay 25% less if you agree to let us document the project.'), p.caseStudy !== null, slug)
      const money = new Set(t.match(/\$[\d,.]*\d/g))
      for (const m of money) assert.ok(DISPLAY[slug].some((d) => d.startsWith(m)), `${slug} shows no other amount (${m})`)
    }
    assert.ok(text(page.pricing).includes(CONDITION))
  })

  await check('4. Store Fix Plan: always $165, no case study price, paid in full, and the credit is explained', () => {
    for (const html of [page.pricing, page.plan]) {
      const t = text(html)
      assert.ok(t.includes('The Store Fix Plan is always $165.'))
      assert.ok(t.includes('If you book a sprint within 7 days, the $165 comes off its standard price. It cannot be combined with the case study price.'))
      assert.ok(t.includes('Paid in full before work starts'))
    }
    assert.doesNotMatch(text(page.plan), /with case study agreement|25% less/i)
    assert.deepEqual([...new Set(text(page.plan).match(/\$[\d,.]*\d/g))], ['$165'])
  })

  await check('5. Monthly plan: the lower price is for three months only', () => {
    assert.equal(P.caseStudyTransition(P.getPackage('monthly-growth-plan')), 'The lower price covers your first 3 months. After that, the plan is $770 a month.')
    assert.ok(text(page.pricing).includes('After that, the plan is $770 a month.'))
    for (const s of Object.keys(APPROVED).filter((x) => x !== 'monthly-growth-plan')) assert.equal(P.caseStudyTransition(P.getPackage(s)), null)
  })

  await check('6. strikethrough is off, and works when the owner turns it on', async () => {
    assert.equal(P.PRICING_SETTINGS.showStrikethrough, false)
    for (const html of Object.values(page)) assert.doesNotMatch(html, /<s[ >]|<del|% off/)
    const on = makeLoader({ 'src/lib/pricing/packages': { ...P, PRICING_SETTINGS: { ...P.PRICING_SETTINGS, showStrikethrough: true } } })
    assert.match(text(await render(files.sprint, on)), /\$990 \$742\.50 \(25% off\)/)
  })

  await check('7. no urgency, and nothing the owner has left open', () => {
    const all = text(Object.values(page).join(' '))
    assert.doesNotMatch(all, /countdown|hurry|expires?\b|limited (time|places|offer)|places left|last chance|only \d+ left/i)
    assert.doesNotMatch(all, /refund|cancel|rounds? of revision|client portal|certified|\[|lorem/i)
    assert.doesNotMatch(Object.values(page).join(' '), /growth-support"/)
  })

  await check('8. approved copy', () => {
    const t = Object.fromEntries(Object.entries(page).map(([k, v]) => [k, text(v)]))
    for (const s of [
      'Know the price before you book a call', 'Every package has a fixed scope and a fixed price, agreed in writing before work starts. Pick the problem that sounds like your store.',
      'Book a free 30-minute call', 'Not sure what you need? Start with a free Growth Review',
      'People visit but don’t buy: Conversion Fix Sprint', 'Buyers can’t find you, or you can’t trust your numbers: Found & Tracked Sprint', 'Customers buy once and don’t come back: Repeat Buyer Setup',
      'Your product looks better in person than online: Trust & Creative Pack', 'You want steady improvements every month: Monthly Growth Plan', 'You want to know what to fix before paying for the work: Store Fix Plan',
      'Up to 10 fixes, in order', 'Up to 8 agreed fixes in 5 to 7 days', 'Up to 10 hours of work each month', 'Start here if you already have visitors', 'Pay less if we can show the work',
      'A written scope, price and start date. Changes made on a copy of your theme, published after you approve them. A list of changes with before and after screenshots.',
      'Paid apps, ad spend, creators, stock images and themes are charged at cost, and only after you say yes.',
      'Talk Book a free call, or send a Growth Review if you’d rather write. Agree Within one working day of the call, you get a one-page proposal. Start You pay 50% and give us access. We save your current numbers. Finish You review the work, we publish it, and you pay the other 50%.',
      'Bring your store link. We’ll tell you which package fits, or if none do.', 'Registered company, RC 10081873. Written scope, fixed price and a proper invoice on every project.',
      'Do you guarantee more sales? No. We guarantee the work we agreed. Sales also depend on your product, prices and traffic.',
      'What’s the difference between the Growth Review and the Store Fix Plan? The free review tells you which area to look at first. The plan is a written list of exact fixes, in order, that anyone can carry out.',
      'What if I choose the wrong package? We’ll tell you on the call, before you pay for anything.',
      'Can I pay in parts? Projects are 50% to start and 50% on delivery. Monthly support is paid at the start of each month. The Store Fix Plan is paid in full before we start.',
      'Do you take a share of sales instead? No. Fixed prices keep it clear for both of us.', 'Do you do full redesigns? Yes, priced after a call, because the size varies a lot from store to store.', 'How fast will you reply? Within 24 hours.',
    ]) assert.ok(t.pricing.includes(s), `/pricing: ${s}`)
    for (const s of [
      'Your visitors are interested. Let’s fix what stops them buying.',
      'In 5 to 7 days, we go through your product page, cart and path to checkout, agree the fixes that matter most, and make them. $990, or $742.50 with a case study agreement.',
      'This is for you if People reach your product pages but few add to cart. Carts fill up, but orders don’t follow. You’ve paid for ads or a new theme and sales haven’t moved.',
      'You get A review of the product page, cart and checkout path on a phone and a computer, with the issues ranked. Up to 8 agreed fixes on your current theme: page layout and wording, delivery and returns information, trust signals and buttons. Before and after screenshots and a one-page list of changes. The numbers to watch over the next 30 days, and what they mean.',
      'Not included A full redesign, a new theme, ads, product photography, paid apps, or a promise of a sales number.',
      'Day 1 You give us access. We save your numbers and review the store. Day 2 You see the ranked issues and approve what we fix. Days 3 to 5 We make the changes on a copy of your theme. Day 6 You check them on your phone. Day 7 We publish, and you get the list of changes.',
      'We need Staff access, one person who can approve changes, and replies within a day.', CONDITION, 'Before you pay for more visitors, make the most of the ones you have.',
    ]) assert.ok(t.sprint.includes(s), `sprint: ${s}`)
    for (const s of [
      'Know what to fix first, and why',
      'We go through your store the way a first-time buyer would and write you a list of what to fix, in order. Do it yourself, hand it to your developer, or ask us. If you book a sprint within 7 days, the $165 comes off its standard price.',
      'You get Up to 10 ranked problems with screenshots, why each one matters, how to fix it, and what to leave alone for now.', 'Not included Making the changes.', 'Sample page. Not a real store.',
    ]) assert.ok(t.plan.includes(s), `plan: ${s}`)
  })

  await check('9. the example is design work, and disappears without a genuine pair', async () => {
    assert.match(text(page.sprint), /These images show the design changes only, not sales results\./)
    assert.equal((page.sprint.match(/<img /g) || []).length, 2)
    for (const work of [null, { beforeAfter: undefined }]) {
      const html = await render(files.sprint, makeLoader({ 'src/lib/site/work-data': { getWorkDetail: async () => work } }))
      assert.doesNotMatch(html, /Beautovia|<img /)
    }
  })

  await check('10. links: package pages that exist only, and always back to pricing, the call and the review', () => {
    const appRoutes = (href) => ['src/app/(site)', 'src/app'].some((base) => fs.existsSync(path.join(root, base, href, 'page.tsx')))
    for (const [key, html] of Object.entries(page)) {
      for (const href of hrefs(html)) {
        if (href.startsWith('#')) { assert.ok(html.includes(`id="${href.slice(1)}"`), `${key} ${href}`); continue }
        if (href.startsWith('/services/')) { assert.ok(nav.CAPABILITIES.some((c) => c.href === href), href); continue }
        if (href === '/work/free-pour-jennys') { assert.equal(key, 'creative'); continue }
        if (href.startsWith('/case-studies/')) { assert.equal(href, '/case-studies/beautovia-essence-transformation'); continue }
        assert.ok(appRoutes(href), `${key} ${href} exists`)
      }
      for (const must of ['/book-a-call', '/growth-review']) assert.ok(hrefs(html).includes(must), `${key} ${must}`)
    }
    for (const slug of BUILT) assert.ok(hrefs(page.pricing).includes(`/pricing/${slug}`))
    for (const key of ['sprint', 'plan', ...Object.keys(SHARED)]) assert.ok(hrefs(page[key]).includes('/pricing'))
    for (const [key, slug] of [['sprint', 'conversion-fix-sprint'], ['plan', 'store-fix-plan'], ...Object.entries(SHARED)]) {
      assert.deepEqual(hrefs(page[key]).filter((x) => x.startsWith('/services/')).sort(), APPROVED[slug][6].map((s) => `/services/${s}`).sort(), `${key} links to exactly its service pages`)
    }
    assert.ok(hrefs(page.sprint).includes('/services/commerce-experience'))
    for (const p of P.PACKAGES) {
      const exists = fs.existsSync(path.join(root, 'src/app/(site)/pricing', p.slug, 'page.tsx'))
      assert.equal(p.published, exists, `${p.slug}: published matches its page`)
      assert.equal(P.publishedPath(p), exists ? `/pricing/${p.slug}` : null)
    }
  })

  await check('11. menu, footer row and redirect', async () => {
    assert.deepEqual(J(nav.PRIMARY_NAV.map((l) => l.label)), ['Services', 'Pricing', 'Work', 'How We Work', 'Insights', 'About', 'Contact'])
    assert.ok(nav.FOOTER_COLUMNS.find((c) => c.title === 'Company').links.some((l) => l.href === '/pricing'))
    const hidden = load('src/components/site/layout/footer-cta').footerBookingHidden
    for (const p of ['/pricing', ...BUILT.map((s) => `/pricing/${s}`)]) assert.equal(hidden(p), true, 'the page closes with its own booking button')
    const redirects = await require(path.join(root, 'next.config.js')).redirects()
    assert.ok(!redirects.some((r) => r.source.startsWith('/pricing')))
    assert.ok(!fs.existsSync(path.join(root, 'src/app/(marketing)/pricing')), 'one /pricing page')
  })

  await check('12. metadata, canonicals, one H1 and heading order', () => {
    const expected = {
      pricing: ['Shopify Service Pricing | Hbee Digitals', 'Fixed prices for Shopify conversion fixes, SEO and tracking, email flows and monthly support. See what each package includes and what it costs.', '/pricing'],
      sprint: ['Shopify Conversion Fix Sprint | Hbee Digitals', 'We find what stops visitors buying from your Shopify store and fix the agreed issues in 5 to 7 days. Fixed scope and price, with no sales promises.', '/pricing/conversion-fix-sprint'],
      plan: ['Shopify Store Audit and Fix Plan | Hbee Digitals', 'Get a written list of what to fix first in your Shopify store, why it matters and how to do it. Use it yourself or give it to your developer.', '/pricing/store-fix-plan'],
      found: ['Shopify SEO and Tracking Setup | Hbee Digitals', 'Fix the search basics on your top Shopify pages and set up GA4 and Meta tracking you can trust. Fixed scope, tested and explained in 5 to 7 days.', '/pricing/found-and-tracked-sprint'],
      repeat: ['Shopify Email Flow Setup | Hbee Digitals', 'Get abandoned cart and post-purchase emails written, designed and tested for your Shopify store, with a short guide to reading the results.', '/pricing/repeat-buyer-setup'],
      creative: ['UGC and Product Creative for Shopify | Hbee Digitals', 'Product videos and images planned and edited for your Shopify store and ads, with a trust section placed where shoppers hesitate before buying.', '/pricing/trust-and-creative-pack'],
      monthly: ['Monthly Shopify Growth Plan | Hbee Digitals', 'Up to 10 hours of Shopify improvements each month across your website, search, emails and creative, with one clear priority agreed at the start.', '/pricing/monthly-growth-plan'],
    }
    const cards = load('src/lib/site/page-cards')
    for (const [key, [title, description, route]] of Object.entries(expected)) {
      const meta = load(files[key]).metadata
      assert.deepEqual([meta.title.absolute, meta.description, meta.alternates.canonical], [title, description, `https://hbeedigitals.com${route}`])
      assert.ok(cards.pageCardTitle(route.split('/').pop()), 'has a share card')
      const levels = [...page[key].matchAll(/<h([1-6])/g)].map((m) => Number(m[1]))
      assert.equal(levels.filter((l) => l === 1).length, 1)
      levels.reduce((prev, l) => (assert.ok(l <= prev + 1, `${key} heading order ${levels}`), l), 0)
      const ids = [...page[key].matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
      assert.equal(new Set(ids).size, ids.length, `${key} duplicate id`)
    }
  })

  await check('13. page data: standard prices only; no ratings, FAQ, expiry or sale price', () => {
    const money = (o) => [o.price, o.priceCurrency]
    const [web, crumbs, catalog] = ldJson(page.pricing)
    assert.equal(web['@type'], 'WebPage')
    assert.equal(crumbs.itemListElement.length, 2)
    assert.deepEqual(catalog.itemListElement.map((o) => [o.itemOffered.name, ...money(o)]), Object.values(APPROVED).map((a) => [a[0], a[1].toFixed(2), 'USD']))
    const monthly = catalog.itemListElement[5].priceSpecification
    assert.deepEqual([monthly.price, monthly.referenceQuantity.unitCode], ['770.00', 'MON'])
    for (const [key, slug] of [['sprint', 'conversion-fix-sprint'], ['plan', 'store-fix-plan'], ...Object.entries(SHARED)]) {
      const [, trail, service] = ldJson(page[key])
      assert.deepEqual(trail.itemListElement.map((i) => i.item), ['https://hbeedigitals.com', 'https://hbeedigitals.com/pricing', `https://hbeedigitals.com/pricing/${slug}`])
      assert.deepEqual([service['@type'], service.name, ...money(service.offers), service.provider['@id']], ['Service', APPROVED[slug][0], APPROVED[slug][1].toFixed(2), 'USD', 'https://hbeedigitals.com#organization'])
    }
    const all = JSON.stringify(Object.values(page).flatMap(ldJson))
    assert.doesNotMatch(all, /FAQPage|Rating|Review"|priceValidUntil|SalePrice|case study/i)
    for (const p of P.PACKAGES) if (p.caseStudy) assert.ok(!all.includes(`"${p.caseStudy.toFixed(2)}"`) && !all.includes(`"${p.caseStudy}"`), `${p.slug} case study price is not published`)
  })

  await check('14. arrows: every link moves forward; controls work without JavaScript; reduced motion respected', () => {
    for (const html of Object.values(page)) assert.ok(!/data-action-arrow="steady"/.test(html) && /data-action-arrow="forward"/.test(html))
    assert.equal((page.plan.match(/<details name="pk-problem"/g) || []).length, 4)
    const sheet = read('src/components/site/pricing/pricing.module.css')
    assert.doesNotMatch(sheet, /@keyframes|animation:/)
    assert.match(sheet, /prefers-reduced-motion: reduce\)\s*\{\s*\.problem, \.sampleItem \{ transition: none; \}/)
  })

  const APPROVED_PAGES = {
    found: ['Help buyers find you, and see what brings them in', 'Your best products should be easy to find in search, and your numbers should match your real orders. We work on both in 5 to 7 days. $800, or $600 with a case study agreement.',
      'You get Titles, descriptions and headings fixed on up to 10 priority pages. Basic indexing checks. GA4 and Meta tracking set up and checked with one test order. One simple report.',
      'Not included A promise of rankings or traffic. Search changes usually take weeks to show.', 'Limit Up to 10 priority pages Delivery 5 to 7 days Payment 50% to start and 50% on delivery'],
    repeat: ['Give your customers a reason to come back', 'You’ve already paid to win the first order. We set up the emails that follow an abandoned cart and a first purchase, so more of that effort can turn into a second one. $1,000, or $750 with a case study agreement.',
      'You get An abandoned cart flow and a post-purchase flow, with 6 emails in total. Every email written, designed and tested in your email tool. A short guide to reading the results.',
      'Not included Your email tool subscription, SMS, or ongoing campaigns.', 'Limit 2 flows, 6 emails in total Delivery 7 to 10 days Payment 50% to start and 50% on delivery'],
    creative: ['Show people what it’s like to own your product', 'Shoppers can’t pick it up and try it. Good creative helps them imagine it. We plan and edit product videos and images for your store and ads, and place proof where buyers hesitate. $1,200, or $900 with a case study agreement.',
      'You get A creative brief and shot list. 4 edited videos of up to 30 seconds. 6 edited images. One trust section. We work from your footage and photos.',
      'Not included Creator fees and product shipping, which are charged at cost.', 'Limit 4 videos of up to 30 seconds, 6 images, 1 trust section Delivery 7 to 14 days Payment 50% to start and 50% on delivery'],
    monthly: ['One useful improvement after another, every month', 'Your store keeps changing, and so do your customers. You get up to 10 hours of work a month across your website, search, emails and creative. We agree the priority together each month.',
      'You get A monthly priority call. The agreed work. A short report on what changed and what comes next.',
      'Good to know $770 a month, or $577.50 a month for the first 3 months with a case study agreement. 3-month minimum. Unused hours do not roll over. The plan works best after a sprint, when we already know your store.',
      'The lower price covers your first 3 months. After that, the plan is $770 a month.', 'Limit Up to 10 hours a month. Unused hours do not roll over Commitment 3-month minimum Payment Paid at the start of each month'],
  }

  await check('15. the four shared pages: approved copy, both prices with the condition, limits, exclusions and terms', () => {
    for (const [key, bits] of Object.entries(APPROVED_PAGES)) {
      const t = text(page[key])
      for (const bit of [...bits, CONDITION, 'Standard ' + DISPLAY[SHARED[key]][0], 'With case study agreement: 25% less ' + DISPLAY[SHARED[key]][1]]) assert.ok(t.includes(bit), `${key}: ${bit}`)
      const own = DISPLAY[SHARED[key]].map((d) => d.split(' ')[0])
      const sample = ['$48', '$5']
      for (const m of new Set(t.match(/\$[\d,.]*\d/g))) assert.ok(own.includes(m) || sample.includes(m), `${key} shows ${m}`)
      assert.equal((page[key].match(/data-cta="/g) || []).length, 2, 'the call at the top and at the end')
    }
    assert.doesNotMatch(text(page.monthly).split('Pricing questions')[0], /50%|Not included/, 'the monthly plan is not billed like a project')
    for (const key of ['found', 'repeat', 'creative']) assert.ok(text(page[key]).includes('How it works Talk'), key)
  })

  await check('16. samples are labelled and native; signs are the published ones; no invented examples', () => {
    for (const [key, n, label] of [['found', 3, 'Sample store'], ['repeat', 6, 'Sample emails'], ['creative', 3, 'Sample store'], ['monthly', 4, 'Sample month']]) {
      const inputs = [...page[key].matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0])
      assert.equal(inputs.length, n, key)
      assert.equal(inputs.filter((i) => /checked/.test(i)).length, 1)
      assert.ok(text(page[key]).includes(label), `${key} label`)
      for (let i = 1; i <= n; i++) assert.ok(page[key].includes(`data-fix="${i}"`), `${key} drawing ${i}`)
      assert.doesNotMatch(text(page[key]), /increased|boosted|% more|testimonial|guaranteed results/i)
    }
    const signs = Object.fromEntries(['discovery-traffic', 'digital-systems', 'creative-ugc', 'retention-growth'].map((s) => [s, Object.values(load(`src/components/site/capability/${s}-semantic`)).find((x) => x && x.symptoms).symptoms.items.map((i) => i.name + '.')]))
    const pages = load('src/components/site/pricing/package-pages-content').PACKAGE_PAGES
    for (const slug of ['found-and-tracked-sprint', 'repeat-buyer-setup', 'trust-and-creative-pack']) for (const s of pages[slug].signs) assert.ok(APPROVED[slug][6].some((service) => signs[service].includes(s)), s)
    const sheet = read('src/components/site/home/home-conversion.module.css')
    for (let i = 1; i <= 6; i++) assert.ok(sheet.includes(`[data-leak='${i}']:checked) [data-fix='${i}']`), `point ${i} shows its drawing`)
  })

  await check('17. the gallery is published store design, described as that, and disappears when nothing is published', async () => {
    const t = text(page.creative)
    assert.ok(t.includes('These are published Shopify store projects, not videos or UGC. They show the design work we delivered, not sales results.'))
    assert.ok(t.includes('Beautovia Essence Store design') && t.includes('Free Pour Jennys Store design') && !t.includes('See the Other project'))
    const none = await render(files.creative, makeLoader({ 'src/lib/site/home-data': { getFeaturedWork: async () => [] } }))
    assert.doesNotMatch(none, /<img |Real work/)
  })

  console.log(`pricing: ${count} checks passed`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
