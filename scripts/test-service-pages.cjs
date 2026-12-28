// Offline coverage for the 2027 services overview and six service pages (guide chapter 2): the approved words and order, every
// question and answer still in the page HTML, prices and package names from the shared data, links that exist, native controls.
//
// Run: node scripts/test-service-pages.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const root = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const h = React.createElement
let count = 0
async function check(name, fn) {
  try { await fn(); count += 1 } catch (error) { console.error(`FAIL: ${name}`); throw error }
}

const now = '2026-10-01T00:00:00Z'
const ARTICLES = ['ecommerce-conversion-mistakes-costing-sales', 'identify-shopify-conversion-friction', 'how-to-build-product-pages-that-answer-buying-questions', 'shopify-redesign-vs-optimization', 'why-shopify-store-not-appearing-google', 'types-of-ugc-ecommerce-brand-needs', 'klaviyo-flows-shopify-store-needs-first', 'brand-positioning-vs-brand-identity', 'first-five-things-customers-should-understand-about-your-brand', 'how-to-write-clear-ecommerce-value-proposition']
const PROJECTS = [
  { id: '1', slug: 'beautovia-essence-transformation', client_name: 'Beautovia Essence', is_case_study: true },
  { id: '2', slug: 'free-pour-jennys', client_name: 'Free Pour Jennys' },
].map((row, i) => ({ ...row, is_active: true, featured: true, display_order: i, image_url: `https://x.supabase.co/${row.slug}.png` }))
const DATA = () => ({
  portfolio_items: PROJECTS,
  portfolio_capabilities: ['commerce-experience', 'discovery-traffic', 'digital-systems', 'brand-positioning'].map((capability_slug) => ({ portfolio_id: '1', capability_slug })),
  blog_posts: ARTICLES.map((slug) => ({ id: slug, slug, title: `Article ${slug}`, status: 'published', published_at: now })),
})
function client(data) {
  return {
    storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: p } }) }) },
    from(table) {
      let rows = data[table] ?? []
      const query = {
        select: () => query, order: () => query, limit: () => query, not: () => query, is: () => query, lte: () => query, or: () => query,
        eq: (key, value) => ((rows = rows.filter((row) => row[key] === undefined || row[key] === value)), query),
        in: (key, values) => ((rows = rows.filter((row) => values.includes(row[key]))), query),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data: rows, error: null }).then(resolve, reject),
      }
      return query
    },
  }
}
const css = new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : String(key)) })
function makeLoader(data = DATA(), extra = {}) {
  const social = () => ({ url: '/x', width: 1200, height: 630, type: 'image/png', alt: 'x' })
  const mocks = {
    react: { ...React, cache: (fn) => fn, useEffect: () => {} },
    '@/lib/supabase': { supabase: client(data) },
    '@/lib/site/showcase-data': { getShowcase: async () => [] },
    '@/lib/sanitize-blog-html': { sanitizeBlogHtml: (value) => value },
    'next/link': { __esModule: true, default: ({ children, ...props }) => h('a', props, children) },
    'next/image': { __esModule: true, default: ({ src, alt, width, height, fill }) => h('img', { src, alt, width, height, 'data-fill': fill ? '' : undefined }) },
    'src/components/site/motion/SiteReveal': { SiteReveal: ({ as = 'div', id, className, children }) => h(as, { id, className }, children) },
    'src/components/site/booking/BookingCta': { BookingCta: ({ location, children }) => h('span', { 'data-cta': location }, children) },
    '@/lib/site/social-image': { defaultSocialImage: social, generatedSocialImage: social },
    'src/lib/site/social-image': { defaultSocialImage: social, generatedSocialImage: social },
    ...extra,
  }
  const cache = new Map()
  const env = { ...process, env: { NEXT_PUBLIC_PORTFOLIO_CREATIVE_ENABLED: 'true' } }
  return function load(relative) {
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
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, console, process: env, URL, URLSearchParams, Date, Promise, Intl }, { filename: file })
    return mod.exports
  }
}
const load = makeLoader()
const detailPage = async (slug, data, extra) => {
  const mod = makeLoader(data, extra)('src/app/(site)/services/[capability]/page.tsx')
  return { html: renderToStaticMarkup(await mod.default({ params: { capability: slug } })), metadata: mod.generateMetadata({ params: { capability: slug } }) }
}
const decode = (value) => value.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<\/(p|li|h\d|dt|dd|summary|legend|label)>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => decode(m[1]))
const section = (html, id) => html.match(new RegExp(`<section[^>]*aria-labelledby="${id}"[\\s\\S]*?</section>`))?.[0] ?? assert.fail(`section ${id}`)

/* Approved copy, typed here on purpose. `price` is what the page must show; the pages themselves read it from the shared data. */
const APPROVED = {
  'commerce-experience': { h1: 'Shopify Website Design & Conversion Optimization', opening: 'Your visitors have questions before they buy. We help your store answer them and make checkout easier.', pitch: 'Visitors not buying? We’ll fix up to 8 agreed issues in 5 to 7 days. $990 fixed.', pkg: 'Conversion Fix Sprint', price: '$990', lower: '$742.50', link: '/pricing/conversion-fix-sprint', title: 'Shopify Website Design & Conversion', points: 4 },
  'discovery-traffic': { h1: 'Ecommerce Traffic, Discovery & Visibility', opening: 'Help the right buyers find your products when they are already looking.', pitch: 'Hard to find in search? Get your top pages fixed and your tracking working. $800 fixed.', pkg: 'Found & Tracked Sprint', price: '$800', lower: '$600', link: '/pricing/found-and-tracked-sprint', title: 'Ecommerce Traffic & Search Visibility', points: 4 },
  'digital-systems': { h1: 'Ecommerce Analytics, Tracking & Digital Systems', opening: 'Know which visits become orders, so you can stop guessing what to fix.', pitch: 'Don’t trust your numbers? We’ll set up and test your tracking. $800 fixed.', pkg: 'Found & Tracked Sprint', price: '$800', lower: '$600', link: '/pricing/found-and-tracked-sprint', title: 'Ecommerce Analytics, Tracking & Systems', points: 4 },
  'creative-ugc': { h1: 'Ecommerce UGC & Creative Strategy', opening: 'Show shoppers what your product is like to use, before they own it.', pitch: 'Need better product content? Four edited videos, six edited images and one trust section. $1,200 fixed.', pkg: 'Trust & Creative Pack', price: '$1,200', lower: '$900', link: '/pricing/trust-and-creative-pack', title: 'Ecommerce UGC & Creative Strategy', points: 3 },
  'retention-growth': { h1: 'Ecommerce Retention & Customer Value', opening: 'Give first-time customers a useful reason to come back.', pitch: 'Customers buying once? Get your cart and post-purchase emails set up. $1,000 fixed.', pkg: 'Repeat Buyer Setup', price: '$1,000', lower: '$750', link: '/pricing/repeat-buyer-setup', title: 'Ecommerce Retention & Lifecycle Marketing', points: 4 },
  'brand-positioning': { h1: 'Ecommerce Brand Positioning & Strategy', opening: 'Make it clear who your product is for and why it’s worth choosing.', pitch: 'Not clear why people should choose you? Start with a Store Fix Plan, $165. Larger brand projects are priced after a call.', pkg: 'Store Fix Plan', price: '$165', lower: null, link: '/pricing/store-fix-plan', title: 'Ecommerce Brand Positioning & Strategy', points: 2 },
}
const ORDER = ['capability-hero-title', 'service-opening-title', 'capability-symptoms-title', 'capability-diagnose-title', 'service-price-title', 'capability-approach-title', 'capability-work-title', 'capability-questions-title', 'service-reading-title', 'service-price-again-title', 'service-last-title']
const CONTRADICTION = /does not publish|not a package|fixed package|no fixed price|contact us for (?:a )?(?:price|quote)|prices? (?:on request|depends?)/i

;(async () => {
  const { CAPABILITY_DETAILS } = load('src/components/site/capability/capability-content')
  const pages = {}
  for (const slug of Object.keys(APPROVED)) pages[slug] = await detailPage(slug)
  const hubModule = load('src/app/(site)/services/page.tsx')
  const hub = renderToStaticMarkup(await hubModule.default())
  const allHtml = { services: hub, ...Object.fromEntries(Object.entries(pages).map(([slug, page]) => [slug, page.html])) }

  await check('every page: the original Hbee hero, then the opening sentence, its sample, one main button and the price link', () => {
    const heroes = new Set()
    for (const [slug, want] of Object.entries(APPROVED)) {
      const { html } = pages[slug]
      assert.equal((html.match(/<h1\b/g) || []).length, 1, slug)
      const hero = section(html, 'capability-hero-title')
      const detail = CAPABILITY_DETAILS[slug]
      assert.equal(text(hero.match(/<h1[\s\S]*?<\/h1>/)[0]), want.h1)
      assert.ok(text(hero).includes(detail.semantic.definition) && text(hero).includes('Start Growth Review') && text(hero).includes(detail.cta.secondaryLabel), `${slug}: its own words and buttons`)
      assert.deepEqual(hrefs(hero).filter((v) => /^\/(growth-review|contact)$/.test(v)), ['/growth-review', '/contact'], slug)
      heroes.add(hero.match(/\/brand\/modules\/[a-z]+\.webp/)[0])
      const opening = section(html, 'service-opening-title')
      assert.ok(text(opening).includes(want.opening), slug)
      assert.match(opening, new RegExp(`data-cta="service_${slug}_opening"><a href="/book-a-call"`)); assert.match(text(opening), /Book a free 30-minute call/)
      assert.ok(hrefs(opening).includes(want.link), `${slug}: See the price → ${want.link}`)
      assert.match(text(opening), new RegExp(`See the price of the ${want.pkg}`))
    }
    assert.equal(heroes.size, 6, 'six different hero visuals')
  })

  await check('every page: the approved sections, in order, with one id each and no skipped heading', () => {
    for (const [name, html] of Object.entries(allHtml)) {
      if (name !== 'services') assert.deepEqual([...html.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[1]), ORDER, name)
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
      assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `${name}: unique ids`)
      const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => +m[1])
      levels.forEach((level, i) => assert.ok(i === 0 ? level === 1 : level <= levels[i - 1] + 1, `${name}: heading ${i} is h${level}`))
    }
  })

  await check('signs: four cards, the rest behind "Show more signs", nothing lost', () => {
    for (const slug of Object.keys(APPROVED)) {
      const signs = section(pages[slug].html, 'capability-symptoms-title')
      const [shown, more] = signs.split('<summary>Show more signs</summary>')
      const items = CAPABILITY_DETAILS[slug].semantic.symptoms.items
      assert.equal((shown.match(/<h3/g) || []).length, 4, slug); assert.equal((more.match(/<h3/g) || []).length, items.length - 4, slug)
    }
  })

  await check('what we check: one row per check, only the first open', () => {
    for (const slug of Object.keys(APPROVED)) {
      const rows = [...section(pages[slug].html, 'capability-diagnose-title').matchAll(/<details([^>]*)>/g)].map((m) => /\bopen=""/.test(m[1]))
      assert.equal(rows.length, CAPABILITY_DETAILS[slug].semantic.diagnose.items.length, slug)
      assert.deepEqual(rows, rows.map((_, i) => i === 0), slug)
    }
  })

  await check('nothing useful was dropped: every sign, check, step, area, question and answer is in the server HTML', () => {
    for (const slug of Object.keys(APPROVED)) {
      const words = text(pages[slug].html)
      const d = CAPABILITY_DETAILS[slug]
      const s = d.semantic
      const areas = [s.serviceArea, ...(s.moreServiceAreas ?? [])]
      const pairs = [...s.symptoms.items, ...s.diagnose.items, ...d.opportunity.outcomes, ...d.approach.steps, ...areas.flatMap((a) => a.topics)].flatMap((item) => [item.name, item.text])
      const kept = [s.definition, s.symptoms.eyebrow, s.symptoms.headline, s.diagnose.headline, s.diagnose.intro, d.opportunity.headline, d.opportunity.copy, d.opportunity.bestFor, `${d.approach.headline} ${d.approach.headlineAccent}`, d.approach.copy, d.work.headline, d.systemFit.copy, ...Object.values(d.systemFit.relations), ...(s.deliverables ?? []), s.questions.headline, s.questions.intro, ...s.questions.items.flatMap((q) => [q.question, q.answer]), ...areas.flatMap((a) => [a.title, a.answer, a.connection.text, a.connection.link.label]), d.cta.headline, ...pairs]
      for (const line of kept) assert.ok(words.includes(line.replace(/\s+/g, ' ')), `${slug}: ${line.slice(0, 80)}`)
      const questions = section(pages[slug].html, 'capability-questions-title')
      for (const q of s.questions.items) for (const link of q.links ?? []) assert.ok(hrefs(questions).includes(link.href), `${slug}: ${link.href}`)
      for (const id of [...areas.map((a) => a.id), 'connected-capabilities', 'what-we-diagnose', 'questions', 'what-we-do', 'symptoms-and-diagnosis']) assert.ok(pages[slug].html.includes(`id="${id}"`), `${slug}#${id} still exists`)
    }
  })

  await check('prices: the right package on each page, both price blocks, conditions, never struck through', () => {
    for (const [slug, want] of Object.entries(APPROVED)) {
      const first = section(pages[slug].html, 'service-price-title')
      const again = section(pages[slug].html, 'service-price-again-title')
      for (const block of [first, again]) {
        const words = text(block)
        assert.ok(words.includes(want.pitch), `${slug}: ${words.slice(0, 200)}`); assert.ok(words.includes(want.pkg) && words.includes(want.price), slug)
        assert.ok(hrefs(block).includes(want.link), slug)
        if (want.lower) { assert.ok(words.includes(want.lower) && /With case study agreement: 25% less/.test(words)); assert.match(words, /Pay 25% less if you agree to let us document the project\./) }
        else { assert.doesNotMatch(words, /case study/i); assert.match(words, /The Store Fix Plan is always \$165\./) }
      }
      if (want.lower) assert.match(text(first), /We’ll ask for your separate written approval before we publish/)
      const { servicePackage } = load('src/lib/pricing/packages')
      for (const item of servicePackage(slug).includes) assert.ok(text(first).includes(item), `${slug}: ${item}`)
      assert.ok(text(first).includes(servicePackage(slug).delivery) && text(first).includes(servicePackage(slug).limit), slug)
      assert.doesNotMatch(pages[slug].html, /<s\b|<del\b|line-through/)
    }
  })

  await check('prices: a change in the shared data changes the pages, and no component types one', async () => {
    const packages = load('src/lib/pricing/packages')
    const changed = { ...packages, servicePackage: (slug) => ({ ...packages.servicePackage(slug), standard: 1234, delivery: '9 to 11 days' }) }
    const { html } = await detailPage('commerce-experience', undefined, { 'src/lib/pricing/packages': changed })
    assert.ok(!text(html).includes('$990')); assert.ok(text(html).includes('in 9 to 11 days. $1,234 fixed.')); assert.match(text(html), /The Conversion Fix Sprint is \$1,234 fixed/)
    for (const file of ['capability/service-page-content.ts', 'capability/ServicePageSections.tsx', 'capability/CapabilitySemanticSections.tsx', 'capability/capability-content.ts', 'capability/website-conversion-semantic.ts', 'services/ServicesCapabilitySystem.tsx', 'services/ServicesSections.tsx', 'services/services-content.ts']) {
      assert.doesNotMatch(read(`src/components/site/${file}`), /\$\d/, `${file} holds no price`)
    }
    // The pitches' own counts match the package limits.
    assert.match(packages.servicePackage('commerce-experience').limit, /^Up to 8 /); assert.match(packages.servicePackage('creative-ugc').limit, /^4 videos .* 6 images, 1 trust section$/)
  })

  await check('no page contradicts the published prices', () => {
    for (const [name, html] of Object.entries(allHtml)) assert.doesNotMatch(text(html), CONTRADICTION, name)
    assert.match(text(pages['commerce-experience'].html), /How much does it cost, and how long does it take\? The Conversion Fix Sprint is \$990 fixed, or \$742\.50 with a case study agreement\. It covers up to 8 fixes on the current theme and takes 5 to 7 days\./)
  })

  await check('project example: a real published project with an image, on its canonical address', async () => {
    for (const slug of Object.keys(APPROVED)) {
      const project = section(pages[slug].html, 'capability-work-title')
      const want = slug === 'retention-growth' ? '/work/free-pour-jennys' : '/case-studies/beautovia-essence-transformation'
      assert.ok(hrefs(project).includes(want), `${slug}: ${hrefs(project)}`); assert.match(project, /<img[^>]*alt="[^"]+"/); assert.match(text(project), /not a sales result/)
    }
    assert.match(text(section(pages['creative-ugc'].html, 'capability-work-title')), /not a UGC video project/); assert.match(text(section(pages['retention-growth'].html, 'capability-work-title')), /not an email setup/)
    const assigned = DATA(); assigned.portfolio_items = [...PROJECTS, { ...PROJECTS[1], id: '3', slug: 'email-store', client_name: 'Email Store', title: 'Email flows' }]; assigned.portfolio_capabilities.push({ portfolio_id: '3', capability_slug: 'retention-growth' })
    assert.match(text(section((await detailPage('retention-growth', assigned)).html, 'capability-work-title')), /Email Store Email flows/, 'a project assigned in the admin comes first')
    const none = section((await detailPage('retention-growth', { ...DATA(), portfolio_items: [], portfolio_capabilities: [] })).html, 'capability-work-title')
    assert.match(text(none), /Real capability examples will appear here/)
  })

  await check('related reading: two published articles and one service, never a dead link', async () => {
    for (const slug of Object.keys(APPROVED)) {
      const links = hrefs(section(pages[slug].html, 'service-reading-title'))
      assert.equal(links.length, 3, slug); assert.equal(links.filter((href) => href.startsWith('/insights/') && ARTICLES.includes(href.slice(10))).length, 2, slug)
      assert.ok(APPROVED[links[2].slice('/services/'.length)] && !links[2].endsWith(slug), slug)
    }
    const { html } = await detailPage('creative-ugc', { ...DATA(), blog_posts: [] })
    assert.ok(!html.includes('/insights/'), 'unpublished articles are left out')
  })

  await check('sample visuals: labelled, one option open, native radios, a drawing for every option', () => {
    for (const [slug, want] of Object.entries(APPROVED)) {
      const hero = section(pages[slug].html, 'service-opening-title')
      const radios = [...hero.matchAll(/<input type="radio"([^>]*)>/g)].map((m) => m[1])
      assert.equal(radios.length, want.points, slug); assert.equal(radios.filter((r) => /checked=""/.test(r)).length, 1, slug)
      assert.match(hero, /<legend class="sr-only">/); assert.match(text(hero), /Sample store/)
      const drawn = new Set([...hero.matchAll(/data-fix="(\d)"/g)].map((m) => m[1]))
      assert.equal(drawn.size, want.points, `${slug}: the drawing changes with every option`)
      for (const id of [...hero.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== 'service-opening-title')) assert.ok(hero.includes(`id="${id}"`), id)
      assert.ok([...hero.matchAll(/<svg[^>]*>/g)].every(([tag]) => tag.includes('aria-hidden="true"')), slug)
    }
    assert.match(text(section(pages['digital-systems'].html, 'service-opening-title')), /This is the missing event/)
  })

  await check('overview: approved words, the problem picker, six cards with shared prices', () => {
    const hero = section(hub, 'services-hero-title')
    assert.equal(text(hero.match(/<h1[\s\S]*?<\/h1>/)[0]), 'Ecommerce growth services for Shopify and online brands.')
    assert.deepEqual(hrefs(hero).filter((href) => !/\.\w+$/.test(href)), ['/growth-review', '#capabilities'], 'the original hero and its two actions')
    assert.ok(text(section(hub, 'services-system-title')).includes('Start with the problem you can see. We’ll show you the service that fits and what it costs.'))
    assert.deepEqual([...hub.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[1]), ['services-hero-title', 'home-picker-title', 'services-system-title', 'services-work-title', 'services-faq-title', 'service-last-title'])
    const cards = section(hub, 'services-system-title')
    for (const [slug, want] of Object.entries(APPROVED)) {
      const card = cards.slice(cards.indexOf(`<li id="${slug}"`), cards.indexOf('</details>', cards.indexOf(`<li id="${slug}"`)))
      assert.ok(text(card).includes(want.opening) && text(card).includes(`From ${want.price}${want.pkg}`), `${slug}: ${text(card)}`); assert.deepEqual(hrefs(card), [`/services/${slug}`]); assert.match(card, /<img/)
    }
    assert.match(hub, /id="capabilities"/)
  })

  await check('overview: every earlier question, symptom, connection and stage is still in the server HTML', () => {
    const c = load('src/components/site/services/services-content')
    const { MERCHANT_SYMPTOMS, CAPABILITY_ENTITIES } = load('src/components/site/services/capability-entities')
    const words = text(hub)
    const kept = [c.SERVICES_HERO.question, c.SERVICES_HERO.lede, c.SYMPTOMS_INTRO.headline, c.SYMPTOMS_INTRO.copy, ...MERCHANT_SYMPTOMS.flatMap((s) => [s.symptom, s.explanation]), c.CONNECT_INTRO.headline, c.CONNECT_INTRO.answer, ...c.CONNECT_INTRO.points, c.CONNECT_INTRO.close, ...c.SYSTEM_INTRO.headline, c.SYSTEM_INTRO.copy, ...c.SERVICE_GROUPS.map((g) => g.statement), ...c.METHOD_INTRO.headline, c.METHOD_INTRO.copy, c.METHOD_INTRO.notBundle.title, c.METHOD_INTRO.notBundle.text, ...c.METHOD_STAGES.flatMap((s) => [s.name, s.text]), ...c.SERVICES_FAQ.flatMap((f) => [f.question, f.answer]), ...Object.values(CAPABILITY_ENTITIES).flatMap((e) => [e.definition, ...e.problems, ...e.coreWork])]
    for (const line of kept) assert.ok(words.includes(line), line.slice(0, 80))
    assert.equal(c.SERVICES_FAQ.length, 8)
  })

  await check('packages link back: each service page to its own package, and the four in the monthly plan to that too', () => {
    const { PACKAGES } = load('src/lib/pricing/packages')
    for (const slug of Object.keys(APPROVED)) {
      const linked = [...new Set(hrefs(pages[slug].html).filter((href) => href.startsWith('/pricing/')))].sort()
      assert.deepEqual(linked, [...PACKAGES].filter((p) => p.services.includes(slug)).map((p) => `/pricing/${p.slug}`).sort().map(String), slug)
    }
  })

  await check('links: every destination and anchor exists; arrows come from the shared component', () => {
    const app = path.join(root, 'src/app/(site)')
    const isPage = (p) => fs.existsSync(path.join(app, p, 'page.tsx')) || (fs.existsSync(path.join(app, path.dirname(p))) && fs.readdirSync(path.join(app, path.dirname(p))).some((d) => /^\[/.test(d)))
    const packages = load('src/lib/pricing/packages').PACKAGES.map((p) => p.slug)
    for (const [name, html] of Object.entries(allHtml)) {
      for (const href of new Set(hrefs(html))) {
        const [target, hash] = href.split('#')
        assert.ok(isPage(target), `${name}: ${href}`)
        assert.ok(target !== '/pricing' || !hash, `${name}: ${href} should open the package's own page`)
        if (target.startsWith('/pricing/')) assert.ok(packages.includes(target.split('/')[2]), href)
        if (hash) assert.ok(allHtml[target.split('/')[2] ?? 'services'].includes(`id="${hash}"`), `${name}: ${href}`)
      }
      assert.equal((html.match(/data-action-arrow="steady"/g) || []).length, 0, `${name}: links only, so every arrow moves forward`)
      assert.ok([...html.matchAll(/<img[^>]*>/g)].every(([tag]) => /alt="/.test(tag) && (/data-fill/.test(tag) || (/width=/.test(tag) && /height=/.test(tag)))), name)
    }
    for (const file of ['capability/ServicePageSections', 'capability/CapabilitySemanticSections', 'services/ServicesCapabilitySystem', 'services/ServicesSections']) assert.doesNotMatch(read(`src/components/site/${file}.tsx`), /<svg|→|↗|SiteArrow\b/, file)
    assert.doesNotMatch(read('src/components/site/services/ServicesHero.tsx').replace(/\/\*[\s\S]*?\*\//g, ''), /→|↗|SiteArrow\b/, 'the hero draws only its background grid')
  })

  await check('search: titles, descriptions, canonicals and page data are unchanged, without FAQ, review or price data', () => {
    for (const [slug, want] of Object.entries(APPROVED)) {
      const { html, metadata } = pages[slug]
      assert.ok([metadata.title, metadata.title?.absolute].some((t) => t === want.title), slug); assert.equal(metadata.description, CAPABILITY_DETAILS[slug].seo.description); assert.equal(metadata.alternates.canonical, `https://hbeedigitals.com/services/${slug}`)
      const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
      assert.deepEqual(blocks.map((b) => b['@type']), ['Service', 'BreadcrumbList'])
    }
    assert.equal(hubModule.metadata.alternates.canonical, 'https://hbeedigitals.com/services')
    for (const html of Object.values(allHtml)) assert.doesNotMatch(html, /FAQPage|aggregateRating|"Review"|"offers"/)
  })

  await check('controls: native; the only new script opens a linked row', () => {
    for (const file of ['capability/ServicePageSections', 'capability/ServiceSamples', 'capability/CapabilitySemanticSections', 'services/ServicesCapabilitySystem', 'services/ServicesSections', 'services/ServiceRow', 'home/SampleFinder']) assert.doesNotMatch(read(`src/components/site/${file}.tsx`), /'use client'|onClick|useState/, file)
    assert.doesNotMatch(read('src/components/site/services/service-page.module.css'), /animation|transition/, 'nothing here moves, so reduced motion has nothing to turn off')
    assert.doesNotMatch(read('src/app/(site)/how-we-work/page.tsx'), /HomeConditions/, 'How We Work keeps the six services, not the six conditions')
  })

  console.log(`PASS: ${count} service page checks`)
})().catch((error) => { console.error(error); process.exitCode = 1 })
