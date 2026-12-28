// Offline coverage for the 2027 homepage (guide chapter 2): the strip and its setting, the restored brand story and the store sections in order, approved words, prices from
// the shared data, links that exist, native controls, page data and the content that moved.
//
// Run: node scripts/test-homepage-conversion.cjs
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
const HOME = 'src/components/site/home/'
let count = 0
async function check(name, fn) {
  try { await fn(); count += 1 } catch (error) { console.error(`FAIL: ${name}`); throw error }
}

/* A published portfolio, team and articles, shaped like the public tables. */
const now = '2026-10-01T00:00:00Z'
const DATA = () => ({
  trust_section: [{ is_active: true, partner_logos: [{ name: 'Brand one', logo: '/one.png', active: true }] }],
  portfolio_items: [
    { id: '1', slug: 'beautovia-essence-transformation', client_name: 'Beautovia Essence', is_active: true, featured: true, is_case_study: true, display_order: 1, image_url: 'https://x.supabase.co/hero.png', before_image: 'https://x.supabase.co/before.png', after_image: 'https://x.supabase.co/after.png' },
    { id: '2', slug: 'other-store', client_name: 'Other Store', is_active: true, featured: true, display_order: 2, industry: 'Beverage', image_url: 'https://x.supabase.co/other.png' },
  ],
  testimonials: [],
  team_members: [
    { id: 'a', name: 'Habeeb Example', position: 'Founder', image_url: 'https://x.supabase.co/h.jpg', is_active: true, display_order: 0 },
    { id: 'b', name: 'Second Person', image_url: 'https://x.supabase.co/s.jpg', is_active: true, display_order: 1 },
    { id: 'c', name: 'No Photo', is_active: true, display_order: 2 },
  ],
  blog_posts: [
    { id: 'p1', slug: 'klaviyo-flows-shopify-store-needs-first', title: 'Email flows', status: 'published', published_at: '2026-10-03T00:00:00Z', featured_image: 'https://x.supabase.co/p1.jpg', featured_image_alt: 'Email flow', excerpt: 'Flows first.', tags: ['Retention'] },
    { id: 'p2', slug: 'identify-shopify-conversion-friction', title: 'Conversion friction', status: 'published', published_at: '2026-10-02T00:00:00Z' },
    { id: 'p3', slug: 'how-to-build-product-pages-that-answer-buying-questions', title: 'Product pages', status: 'published', published_at: now },
    { id: 'p4', slug: 'make-the-most-of-cyber-monday', title: 'Cyber Monday', status: 'published', is_featured: true, published_at: now },
  ],
})
function client(data) {
  return {
    storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: p } }) }) },
    from(table) {
      let rows = data[table] ?? []
      const query = {
        select: () => query, order: () => query, limit: () => query, not: () => query, is: () => query,
        eq: (key, value) => ((rows = rows.filter((row) => row[key] === value)), query),
        in: (key, values) => ((rows = rows.filter((row) => values.includes(row[key]))), query),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data: rows, error: null }).then(resolve, reject),
      }
      return query
    },
  }
}

const css = new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : String(key)) })
function makeLoader({ data = DATA(), extra = {} } = {}) {
  const mocks = {
    react: { ...React, cache: (fn) => fn },
    '@/lib/supabase': { supabase: client(data) },
    'next/link': { __esModule: true, default: ({ children, ...props }) => h('a', props, children) },
    'next/image': { __esModule: true, default: ({ src, alt, width, height, fill, sizes, priority }) => h('img', { src, alt, width, height, sizes, 'data-fill': fill ? '' : undefined, 'data-priority': priority ? '' : undefined }) },
    'src/components/site/motion/SiteReveal': { SiteReveal: ({ as = 'div', id, className, children }) => h(as, { id, className }, children) },
    'src/components/site/booking/BookingCta': { BookingCta: ({ location, children }) => h('span', { 'data-cta': location }, children) },
    'src/lib/site/social-image': { defaultSocialImage: () => ({ url: '/x', width: 1200, height: 630, type: 'image/png', alt: 'x' }), generatedSocialImage: () => ({ url: '/x', width: 1200, height: 630, type: 'image/png', alt: 'x' }) },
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
    // `import('./x')` becomes a require in CommonJS output, so lazy imports use the same loader.
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, console, process: env, URL, URLSearchParams, Date, Promise, Intl }, { filename: file })
    return mod.exports
  }
}
const page = async (options) => {
  const mod = makeLoader(options)('src/app/(site)/page.tsx')
  return { html: renderToStaticMarkup(await mod.default()), metadata: mod.metadata }
}
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:?])/g, '$1').trim()
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
const section = (html, id) => html.match(new RegExp(`<section[^>]*aria-labelledby="${id}"[\\s\\S]*?</section>`))?.[0] ?? assert.fail(`section ${id}`)
/** A choice and everything in it, up to the next choice. */
const between = (value, from, to) => value.slice(value.indexOf(from), to ? value.indexOf(to, value.indexOf(from)) : undefined)

;(async () => {
  const { html, metadata } = await page()
  const words = text(html)

  await check('strip: approved line, linked, and gone when applications close', async () => {
    const strip = html.match(/<aside[\s\S]*?<\/aside>/)[0]
    assert.equal(text(strip), '2027 Store Growth Programme: apply for one of 10 places.')
    assert.deepEqual(hrefs(strip), ['/growth-programme'])
    assert.ok(html.indexOf('<aside') < html.indexOf('<h1'), 'above the first screen')
    const closed = await page({ extra: { 'src/lib/growth-programme/settings': { GROWTH_PROGRAMME: { path: '/growth-programme', places: 10, applicationsOpen: false } } } })
    assert.ok(!closed.html.includes('<aside') && !closed.html.includes('/growth-programme'), 'one setting removes it')
    assert.doesNotMatch(strip, /only|hurry|left|guarantee/i, 'no false urgency')
  })

  await check('the brand story first, in its original order, then the store sections', () => {
    const ids = [...html.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map((m) => m[1]).filter((id) => !id.startsWith('cap-group-'))
    assert.deepEqual(ids, ['home-hero-title', 'home-bridge-title', 'home-trusted-brands-title', 'home-problem-title', 'home-system-title', 'home-capabilities-title', 'home-principles-title', 'home-work-title', 'home-store-title', 'home-picker-title', 'home-how-title', 'home-offers-title', 'home-proof-title', 'home-fit-title', 'home-people-title', 'home-insights-title', 'home-last-title'])
    for (const id of ids) assert.equal(html.split(`id="${id}"`).length, 2, id)
    const headings = [...html.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => [m[1], text(m[2])])
    assert.deepEqual(headings, [
      ['1', 'Growth works better when everything connects.'], ['2', 'Different parts of the business. One connected growth system.'],
      ['2', 'Selected brands we’ve supported'], ['2', 'Growth rarely breaks in just one place.'], ['2', 'We start with the business. Not the service.'],
      ['2', 'What we bring together.'], ['2', 'Why the work starts differently.'], ['2', 'Built around real businesses.'],
      ['2', 'Getting visitors but not enough sales? Let’s find where your store loses them.'], ['2', 'What is happening in your store?'], ['2', 'Find the leak. Fix it. Check what changed.'],
      ['2', 'Pick the step that fits'], ['2', 'See how we improve a store'], ['2', 'A good fit if'], ['2', 'You’ll know who is working on your store'], ['2', 'Ideas for building better digital businesses.'],
      ['2', 'Bring your store link. We’ll tell you what we’d fix first.'],
    ])
  })

  await check('brand story: the original hero and its actions, and no Growth Conditions', () => {
    const hero = section(html, 'home-hero-title')
    assert.deepEqual(hrefs(hero).filter((v) => v.startsWith('/') && !v.includes('.')), ['/growth-review', '/work'])
    assert.match(hero, /brand\/modules\/hbee-system\.webp/); assert.match(section(html, 'home-problem-title'), /brand\/modules\/brand\.webp/)
    assert.doesNotMatch(words, /Six growth conditions|What lasting growth depends on|Where is growth getting stuck/)
    const work = section(html, 'home-work-title'); assert.ok(hrefs(work).includes('/work/other-store'))
  })

  await check('store problem: approved words, two actions, four points with one open', () => {
    const hero = section(html, 'home-store-title')
    assert.ok(text(hero).includes('We help founder-led Shopify and ecommerce stores fix the pages and steps that stop people buying. You get a clear diagnosis, a fixed price and the work done.'))
    assert.deepEqual(hrefs(hero), ['/book-a-call', '/growth-review'])
    assert.ok(text(hero).includes('Book a free 30-minute call') && text(hero).includes('Get a free Growth Review') && text(hero).includes('Sample store'))
    for (const [q, a] of [['Is this for me?', 'The first screen should say who the product is for.'], ['What will delivery cost?', 'Show it before the cart, not after.'], ['Can I trust this store?', 'Put reviews near the button.'], ['What if it doesn’t fit?', 'Make returns easy to find.']]) assert.ok(text(hero).includes(`${q} ${a}`), q)
    const radios = hero.match(/<input[^>]*name="store-leak"[^>]*>/g)
    assert.equal(radios.length, 4); assert.equal(radios.filter((r) => /checked/.test(r)).length, 1, 'useful before any script')
    for (let i = 1; i <= 4; i++) { assert.ok(hero.includes(`for="leak-${i}"`), 'the point on the phone opens the same answer'); assert.ok(hero.includes(`id="leak-${i}-a"`)) }
    assert.ok(!/<img/.test(hero), 'no image to wait for')
  })

  await check('problem picker: five choices, causes, packages, shared prices and working links', () => {
    const picker = section(html, 'home-picker-title')
    assert.ok(text(picker).includes('Pick the closest answer. We’ll show you where to start.'))
    const choices = [
      ['People visit but don’t buy.', 'The page may not answer their questions.', 'Conversion Fix Sprint', '$990', '$742.50', '/pricing/conversion-fix-sprint'],
      ['Buyers can’t find us.', 'Your main pages may not match what people search for.', 'Found & Tracked Sprint', '$800', '$600', '/pricing/found-and-tracked-sprint'],
      ['Customers buy once.', 'Nothing brings them back after the first order.', 'Repeat Buyer Setup', '$1,000', '$750', '/pricing/repeat-buyer-setup'],
      ['The product looks better in person.', 'Your images and proof may not do it justice.', 'Trust & Creative Pack', '$1,200', '$900', '/pricing/trust-and-creative-pack'],
      ['I’m not sure.', 'Start with a free Growth Review.', null, null, null, '/growth-review'],
    ]
    choices.forEach(([problem, cause, name, standard, lower, href], i) => {
      const part = between(picker, `id="problem-${i + 1}"`, i < 4 ? `id="problem-${i + 2}"` : undefined)
      for (const expected of [problem, cause, name, standard, lower].filter(Boolean)) assert.ok(text(part).includes(expected), `${problem}: ${expected}`)
      if (lower) assert.ok(text(part).includes('With case study agreement') && text(part).includes('if you agree to let us document the project'), 'the condition stays beside the lower price')
      assert.deepEqual(hrefs(part), [href], problem)
    })
    assert.equal((picker.match(/type="radio"/g) || []).length, 5)
  })

  await check('how it works: three steps, always readable, on a labelled sample', () => {
    const how = section(html, 'home-how-title')
    for (const line of ['Find We go through your store on a phone, like a first-time buyer, and rank what gets in the way.', 'Fix We agree the scope and price, then make the changes on a copy of your theme.', 'Check You get before and after screenshots, a list of every change and the numbers to watch.']) assert.ok(text(how).includes(line), line)
    assert.equal((how.match(/<figure/g) || []).length, 3); assert.equal((text(how).match(/Sample store, for illustration/g) || []).length, 3)
    assert.deepEqual(hrefs(how), ['/how-we-work'])
  })

  await check('offers: three cards with the shared prices', () => {
    const offers = section(html, 'home-offers-title')
    const cards = [...offers.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => m[0])
    assert.equal(cards.length, 3)
    ;[['Store Fix Plan', '$165', 'Up to 10 fixes, in order.', '/pricing/store-fix-plan'], ['Conversion Fix Sprint', '$990', 'Up to 8 agreed fixes in 5 to 7 days.', '/pricing/conversion-fix-sprint'], ['Monthly Growth Plan', '$770 a month', 'Up to 10 hours of work each month.', '/pricing/monthly-growth-plan']]
      .forEach((expected, i) => { for (const part of expected.slice(0, 3)) assert.ok(text(cards[i]).includes(part), part); assert.deepEqual(hrefs(cards[i]), [expected[3]]) })
    assert.ok(text(cards[1]).includes('Start here if you already have visitors'))
    assert.ok(hrefs(offers).includes('/pricing') && text(offers).includes('See all packages and prices'))
  })

  await check('prices: read from the shared data everywhere, typed nowhere', async () => {
    for (const file of fs.readdirSync(path.join(root, HOME)).filter((f) => /\.tsx?$/.test(f))) {
      const source = read(HOME + file).replace(/\$\{/g, '')
      // The invented product on the sample store page is the only amount written here.
      assert.deepEqual((source.match(/\$\d[\d,.]*/g) || []).filter((v) => !(file === 'SamplePhone.tsx' && v === '$48') && !(file === 'home-page-content.ts' && /^\$5,?$/.test(v))), [], file)
    }
    const real = makeLoader()('src/lib/pricing/packages')
    const packages = real.PACKAGES.map((pkg) => ({ ...pkg, standard: pkg.standard + 1, caseStudy: pkg.caseStudy === null ? null : pkg.caseStudy + 1 }))
    const load = makeLoader({ extra: { 'src/lib/pricing/packages': { ...real, PACKAGES: packages, getPackage: (slug) => packages.find((pkg) => pkg.slug === slug) }, '@/lib/pricing/packages': { ...real, PACKAGES: packages, getPackage: (slug) => packages.find((pkg) => pkg.slug === slug) } } })
    const changed = text(renderToStaticMarkup(await load('src/app/(site)/page.tsx').default()))
    for (const price of ['$166', '$991', '$743.50', '$771', '$801', '$1,001', '$1,201']) assert.ok(changed.includes(price), `follows the data: ${price}`)
    for (const price of ['$165', '$990', '$770', '$800', '$1,000', '$1,200']) assert.ok(!changed.includes(price), `no copy left behind: ${price}`)
  })

  await check('proof: the published images, a native slider, design changes only', async () => {
    const proof = section(html, 'home-proof-title')
    assert.ok(text(proof).includes('Drag to compare the store before and after our work.'))
    assert.match(proof, /src="https:\/\/x\.supabase\.co\/after\.png" alt="Beautovia Essence store after the design work"/); assert.match(proof, /src="https:\/\/x\.supabase\.co\/before\.png" alt="Beautovia Essence store before the design work"/)
    const range = proof.match(/<input[^>]*type="range"[^>]*>/)[0]
    for (const attribute of ['min="0"', 'max="100"', 'value="50"', 'aria-label="Compare the store before and after"', 'aria-valuetext="50% before, 50% after"']) assert.ok(range.includes(attribute), attribute)
    assert.ok(text(proof).includes('This shows the design changes only, not sales results.'))
    assert.doesNotMatch(text(proof).replace('not sales results', ''), /\d+%|sales|revenue|conversion rate|increase|free shipping/i)
    assert.deepEqual(hrefs(proof), ['/case-studies/beautovia-essence-transformation'], 'the case study only: the other projects are already in Selected work')
    const empty = await page({ data: { ...DATA(), portfolio_items: [] } })
    assert.ok(!empty.html.includes('home-proof-title') && !/type="range"/.test(empty.html), 'nothing published, nothing shown')
    const quoted = await page({ data: { ...DATA(), testimonials: [{ id: 'q', is_active: true, display_order: 1, client_name: 'Person', name: 'Person', content: 'A stored quote', quote: 'A stored quote', testimonial: 'A stored quote' }] } })
    assert.ok(quoted.html.includes('A stored quote'), 'published testimonials still appear'); assert.ok(!html.includes('<blockquote'), 'and none is invented')
  })

  await check('fit, people and questions', async () => {
    for (const line of ['Your store is live and has had real orders.', 'You make the decisions and can give us access when we start.', 'You want one problem fixed properly.', 'We’re not the right choice if you haven’t launched yet or need a guaranteed sales number.', 'I’m Habeeb, founder of Hbee Digitals. My team covers brand, creative, marketing and growth. If we’re not the right help for your store, I’ll tell you.']) assert.ok(words.includes(line), line)
    const people = section(html, 'home-people-title')
    assert.ok(people.includes('alt="Portrait of Habeeb Example"') && people.includes('alt="Second Person"') && !people.includes('No Photo'), 'approved photos only')
    assert.ok(hrefs(people).includes('/about'))
    const rows = [...people.matchAll(/<details[^>]*><summary[^>]*>([\s\S]*?)<\/summary><p[^>]*>([\s\S]*?)<\/p><\/details>/g)].map((m) => [text(m[1]), text(m[2])])
    assert.deepEqual(rows, [
      ['Will you guarantee more sales?', 'No. We commit to the work we agree and show you what changed. Sales also depend on your product, prices and traffic.'],
      ['Will my live store be affected?', 'We work on a copy of your theme and publish after you approve it.'],
      ['How do I pay?', 'Projects are 50% to start and 50% on delivery.'],
      ['What if I don’t know what’s wrong?', 'That’s what the call and the Growth Review are for.'],
    ])
    const nobody = await page({ data: { ...DATA(), team_members: [{ id: 'z', name: 'Someone Else', image_url: 'https://x.supabase.co/z.jpg', is_active: true }] } })
    assert.ok(!nobody.html.includes('Portrait of'), 'the founder’s words never sit beside another person’s portrait')
  })

  await check('insights: image cards from the published articles, featured first then newest, none seasonal', async () => {
    const articles = (value) => hrefs(value).filter((v) => v.startsWith('/insights/'))
    const [friction, product, email] = ['identify-shopify-conversion-friction', 'how-to-build-product-pages-that-answer-buying-questions', 'klaviyo-flows-shopify-store-needs-first'].map((slug) => '/insights/' + slug)
    const insights = section(html, 'home-insights-title')
    assert.deepEqual(articles(insights), [email, friction, product], 'newest first')
    assert.equal(articles(html).length, 3, 'and listed once on the page')
    const card = insights.match(/<article[\s\S]*?<\/article>/)[0]
    assert.match(card, /<img src="https:\/\/x\.supabase\.co\/p1\.jpg" alt="Email flow"/); for (const part of ['Retention', 'Email flows', 'Flows first.', '2026']) assert.ok(text(card).includes(part), part)
    assert.equal((insights.match(/<img/g) || []).length, 1, 'an article without an image gets no stand-in picture')
    assert.ok(hrefs(insights).includes('/insights'))
    const featured = DATA(); featured.blog_posts[2].is_featured = true
    assert.equal(articles((await page({ data: featured })).html)[0], product, 'featuring an article moves it to the front')
    const fresh = DATA(); fresh.blog_posts.push({ id: 'p9', slug: 'a-new-article', title: 'New', status: 'published', published_at: '2026-11-01T00:00:00Z' })
    assert.deepEqual(articles((await page({ data: fresh })).html), ['/insights/a-new-article', email, friction], 'publishing an article adds it, no code change')
    assert.ok(!(await page({ data: { ...DATA(), blog_posts: [] } })).html.includes('home-insights-title'), 'nothing published, nothing shown')
    assert.doesNotMatch(html, /Black Friday|Cyber Monday|BFCM/i)
    const data = DATA(); data.blog_posts[0].status = 'draft'; data.blog_posts[1].published_at = '2999-01-01T00:00:00Z'
    assert.deepEqual(articles((await page({ data })).html), [product], 'drafts and future dates stay hidden')
  })

  await check('last call, footer and newsletter', () => {
    const last = section(html, 'home-last-title')
    assert.deepEqual(hrefs(last), ['/book-a-call']); assert.ok(text(last).includes('We reply within 24 hours. Registered company, RC 10081873.'))
    const hidden = makeLoader()('src/components/site/layout/footer-cta').footerBookingHidden
    assert.equal(hidden('/'), true, 'the footer does not repeat the booking row'); assert.equal(hidden('/about'), false)
    assert.doesNotMatch(html, /newsletter|subscribe|type="email"/i, 'the one sign-up is in the footer')
  })

  await check('links: every destination is a real page, and arrows come from the shared component', () => {
    const app = (p) => fs.existsSync(path.join(root, 'src/app/(site)', p, 'page.tsx'))
    const dynamic = (p) => fs.existsSync(path.join(root, 'src/app/(site)', path.dirname(p))) && fs.readdirSync(path.join(root, 'src/app/(site)', path.dirname(p))).some((d) => /^\[/.test(d))
    for (const href of new Set(hrefs(html))) {
      if (/^#home-(system|capabilities|work)-title-end$/.test(href)) { assert.ok(html.includes(`id="${href.slice(1)}"`), `${href}: Skip has somewhere to go`); continue }
      assert.ok(!href.includes('#'), `${href}: every package has its own page`)
      assert.ok(app(href) || dynamic(href), `${href} exists`)
    }
    for (const file of ['HomeStoreProblem', 'HomeProblemPicker', 'HomeHowItWorks', 'HomeClosing', 'HomeStoreProof']) assert.doesNotMatch(read(`${HOME}${file}.tsx`), /<svg|→|↗|SiteArrow\b/, file)
    assert.equal((html.match(/data-action-arrow="steady"/g) || []).length, 0, 'no form here, so every arrow moves forward')
  })

  await check('search: title, description, canonical and one WebPage node', () => {
    assert.equal(metadata.title.absolute, 'Shopify & Ecommerce Conversion Studio | Hbee Digitals')
    assert.equal(metadata.description, 'Getting store visitors but not enough sales? We find where your Shopify or ecommerce store loses buyers and fix it, with a fixed scope and price.')
    assert.equal(metadata.alternates.canonical, 'https://hbeedigitals.com')
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
    assert.equal(blocks.length, 1); assert.equal(blocks[0]['@type'], 'WebPage'); assert.equal(blocks[0].url, 'https://hbeedigitals.com'); assert.equal(blocks[0].name, metadata.title.absolute)
    assert.equal(blocks[0].about['@id'], 'https://hbeedigitals.com#organization')
    const { homeJsonLd } = makeLoader()('src/lib/site/home-schema')
    assert.ok(!homeJsonLd('</script>', 'x').includes('</script>'), 'cannot close its script')
    assert.ok([...html.matchAll(/<img[^>]*>/g)].every(([tag]) => /alt="/.test(tag) && (/data-fill/.test(tag) || (/width=/.test(tag) && /height=/.test(tag)))), 'every image has alt text and a reserved size')
  })

  await check('controls: native, usable without a script; one client component', () => {
    const clients = fs.readdirSync(path.join(root, HOME)).filter((f) => f.endsWith('.tsx') && /^'use client'/.test(read(HOME + f)))
    const used = ['HomeStoreProblem', 'StoreLeakFinder', 'SamplePhone', 'HomeProblemPicker', 'HomeHowItWorks', 'HomeClosing', 'HomeStoreProof', 'CompareSlider']
    assert.deepEqual(clients.map((f) => f.replace('.tsx', '')).filter((f) => used.includes(f)), ['CompareSlider'])
    const sheet = read(`${HOME}home-conversion.module.css`)
    assert.match(sheet, /@media \(scripting: none\)/, 'without a script both pictures are in view')
    assert.match(sheet, /touch-action: pan-y/, 'the slider leaves page scrolling alone')
    assert.match(sheet, /\.compare:has\(\.compareRange:focus-visible\) \.compareLine svg \{ outline: 3px/, 'visible focus on the handle')
    assert.match(sheet, /prefers-reduced-motion: reduce/)
  })

  console.log(`PASS: ${count} homepage checks`)
})().catch((error) => { console.error(error); process.exitCode = 1 })
