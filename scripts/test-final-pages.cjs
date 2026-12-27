// Offline checks for the last website stage: unlisted page, Beautovia redirect, titles, share cards, article links, Insights lead,
// Work category and How We Work wording. WHAT IT DOES NOT PROVE: real layout, HTTP status codes or the published CMS rows.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')
const cache = new Map()
function load(file) {
  file = path.resolve(root, file)
  if (!path.extname(file)) file = ['.ts', '.tsx'].map((e) => file + e).find(fs.existsSync)
  if (cache.has(file)) return cache.get(file).exports
  const mod = { exports: {} }
  cache.set(file, mod)
  const localRequire = (name) => {
    if (name === '@/lib/supabase') return { supabase: { from: () => { throw new Error('No database access in this suite') } } }
    if (name === 'react') return { ...require('react'), cache: (fn) => fn }
    if (name.endsWith('.css')) return {}
    if (name.startsWith('@/')) return load('src/' + name.slice(2))
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
    return require(name)
  }
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, console, process, URL, Date, Buffer }, { filename: file })
  return mod.exports
}
let count = 0
const check = async (name, fn) => { await fn(); count++; console.log('  ok ', name) }

;(async () => {
  const pages = fs.readdirSync(path.join(root, 'src/app/(site)'), { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => f.endsWith('page.tsx'))

  await check('Beautovia: one permanent hop from both older addresses, no chain or loop', async () => {
    const rules = await require('../next.config.js').redirects()
    const target = '/case-studies/beautovia-essence-transformation'
    const first = (url) => rules.find((r) => !r.has && (r.source === url || new RegExp('^' + r.source.replace(/:\w+\*/g, '.*').replace(/:\w+/g, '[^/]+') + '$').test(url)))
    for (const from of ['/work/beautovia-essence-transformation', '/portfolio/beautovia-essence-transformation']) {
      assert.deepEqual([first(from).destination, first(from).permanent], [target, true], from)
    }
    assert.equal(first(target), undefined, 'the final address is not redirected')
    assert.equal(first('/portfolio/zappyo').destination, '/work/:slug', 'other projects are unchanged')
    const src = pages.map((f) => read('src/app/(site)/' + f)).join('') + read('src/components/site/growth-support/growth-support-content.ts') + read('src/components/site/home/HomeClosing.tsx')
    assert.ok(!src.includes('/work/beautovia'), 'internal links use the canonical address')
  })

  await check('every public static page has its own title and its own share card', () => {
    const cards = load('src/lib/site/page-cards.ts')
    const titles = Object.values(cards.PAGE_CARD_TITLES)
    assert.equal(new Set(titles).size, titles.length)
    for (const slug of ['about', 'contact', 'book-a-call', 'how-we-work', 'work', 'case-studies', 'insights', 'bfcm-readiness-checklist', 'privacy', 'terms', 'cookies']) {
      assert.ok(read(`src/app/(site)/${slug}/page.tsx`).includes(`pageCard('${slug}')`), slug)
      assert.match(cards.pageCard(slug).url, new RegExp(`^https://hbeedigitals\\.com/og/page/${slug}\\?v=[0-9a-f]{8}$`))
    }
    for (const slug of load('src/lib/portfolio-creative.ts').CAPABILITY_SLUGS) assert.ok(cards.pageCard(slug).url)
    assert.throws(() => cards.pageCard('unknown'))
    assert.ok(read('src/app/(site)/about/page.tsx').includes("'About Hbee Digitals | Ecommerce Growth Studio in Abuja'"))
    assert.ok(read('src/app/(site)/contact/page.tsx').includes("'Contact Hbee Digitals | Reply Within 24 Hours'"))
  })

  await check('structured data: no FAQ markup, ratings or reviews anywhere on the public site', () => {
    const files = [...pages.map((f) => 'src/app/(site)/' + f), 'src/lib/site/page-schema.ts', 'src/lib/site/home-schema.ts', 'src/lib/site/insights-data.ts', 'src/app/layout.tsx']
    for (const f of files) assert.ok(!/['"]@type['"]:\s*['"](?:FAQPage|Review|AggregateRating|Rating|LocalBusiness)['"]/.test(read(f)), f)
  })

  await check('articles: one package, linked in the middle and at the end, from the shared price data', () => {
    const { insightPackage, withPackageLink } = load('src/lib/site/insight-package.ts')
    const { INSIGHT_CAPABILITY_MAP } = load('src/lib/site/insight-capabilities.ts')
    const expected = {
      'identify-shopify-conversion-friction': 'conversion-fix-sprint', 'how-to-build-product-pages-that-answer-buying-questions': 'conversion-fix-sprint',
      'how-to-work-out-break-even-roas': 'store-fix-plan', 'klaviyo-flows-shopify-store-needs-first': 'repeat-buyer-setup',
      'types-of-ugc-ecommerce-brand-needs': 'trust-and-creative-pack', 'why-shopify-store-not-appearing-google': 'found-and-tracked-sprint',
      'an-article-written-later': 'store-fix-plan', constructor: 'store-fix-plan',
    }
    for (const [slug, pkg] of Object.entries(expected)) assert.equal(insightPackage(slug).slug, pkg, slug)
    for (const slug of Object.keys(INSIGHT_CAPABILITY_MAP)) assert.ok(insightPackage(slug).published)

    const section = (n) => `<h2 id="s${n}">S${n}</h2><p>${'word '.repeat(40)}</p><ul><li>a</li></ul>`
    const body = `<p>Intro</p>${[1, 2, 3, 4].map(section).join('')}`
    const out = withPackageLink(body, insightPackage('why-shopify-store-not-appearing-google'), 'line')
    assert.equal((out.match(/data-package-link/g) || []).length, 1)
    assert.match(out, /<\/ul><p class="line" data-package-link="middle"><a href="\/pricing\/found-and-tracked-sprint">Found &amp; Tracked Sprint<\/a>/, 'between sections, escaped')
    assert.ok(out.indexOf('data-package-link') > out.indexOf('id="s2"') && out.indexOf('data-package-link') < out.indexOf('id="s4"'), 'near the middle')
    assert.equal(out.replace(/<p class="line"[\s\S]*?<\/p>/, ''), body, 'the article itself is unchanged')
    assert.equal(withPackageLink('<p>Short</p>', insightPackage('x'), 'line'), '<p>Short</p>')
    const template = read('src/components/site/insights/InsightDetail.tsx')
    assert.ok(template.includes('<RelatedPackage pkg={pkg} />'), 'the closing link is on every article')
    assert.ok(!/\$\d/.test(template + read('src/lib/site/insight-package.ts').replace(/\/\*[\s\S]*?\*\//g, '')), 'no typed price')
  })

  await check('Insights: an evergreen article leads and Black Friday articles come last', () => {
    const { buildInsightsData } = load('src/lib/site/insights-data.ts')
    const row = (slug, day, extra = {}) => ({ id: slug, slug, title: slug, status: 'published', is_featured: false, published_at: `2026-11-${day}T08:00:00Z`, ...extra })
    const now = new Date('2026-12-27T00:00:00Z')
    const rows = [row('make-the-most-of-cyber-monday', 29, { is_featured: true }), row('final-black-friday-store-readiness-check', 26, { is_featured: true }), row('klaviyo-flows-shopify-store-needs-first', '02'), row('identify-shopify-conversion-friction', '03')]
    const data = buildInsightsData(rows, now)
    assert.equal(data.lead.item.slug, 'identify-shopify-conversion-friction')
    assert.equal(data.lead.reason, 'featured', '"Latest" is not claimed while a newer article exists')
    assert.deepEqual([...data.items.map((i) => i.slug)], ['identify-shopify-conversion-friction', 'klaviyo-flows-shopify-store-needs-first', 'make-the-most-of-cyber-monday', 'final-black-friday-store-readiness-check'], 'nothing is hidden')
    assert.equal(buildInsightsData(rows.slice(2), now).lead.reason, 'latest')
    assert.equal(buildInsightsData(rows.slice(0, 2), now).lead, undefined, 'no seasonal article is ever the lead')
  })

  await check('Work: Seed To Surf is Food; other projects keep their stored category', () => {
    const { buildWorkData } = load('src/lib/site/work-data.ts')
    const row = (slug, client) => ({ id: slug, slug, client_name: client, title: client, category: 'Beverage', industry: 'Beverage', is_active: true })
    const { items } = buildWorkData([row('seed-to-surf', 'Seed To Surf'), row('zappyo', 'Zappyo')])
    assert.deepEqual([...items.map((i) => i.category)], ['Food', 'Beverage'])
  })

  await check('Contact accepts a budget under $500, in the form and on the server', () => {
    assert.equal(load('src/lib/contact/enquiry.ts').BUDGETS[0], 'Under $500')
    assert.match(read('src/lib/validators/contact-payload.ts'), /BUDGETS as readonly string\[\]\)\.includes\(budget\)/)
  })

  await check('How We Work agrees with the fixed-price packages', () => {
    const how = load('src/components/site/how-we-work/how-we-work-content.ts')
    const all = JSON.stringify(how)
    assert.ok(!/None is a fixed package|are not a package/.test(all))
    assert.match(how.CAPABILITIES_INTRO.railNote, /our packages have a fixed scope and price/)
    assert.match(how.HOW_QUESTIONS[2].answer, /not sold as one compulsory bundle/)
  })

  await check('no page claims to know the visitor, and no placeholder is left in public copy', () => {
    const files = fs.readdirSync(path.join(root, 'src/components/site'), { recursive: true }).map((f) => 'src/components/site/' + f.replace(/\\/g, '/')).filter((f) => /\.(ts|tsx)$/.test(f))
    for (const f of files) {
      const s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')
      assert.ok(!/so we already know your store/i.test(s), f)
      assert.ok(!/lorem ipsum|\bTBC\b|\bTODO\b|\[(?:your|insert|name|store|price|date)[^\]\n]*\]/i.test(s.replace(/\w+\[\w+\]/g, '')), 'placeholder in ' + f)
    }
  })
  console.log(`final-pages: ${count} checks passed`)
})().catch((error) => { console.error('FAIL', error); process.exit(1) })
