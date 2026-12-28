// Offline Phase 1 checks. No environment, data/storage writes or external fetches.
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const ts = require('typescript'), React = require('react'), postcss = require('postcss')
const { renderToStaticMarkup } = require('react-dom/server')
const root = path.resolve(__dirname, '..'), modules = new Map(), events = new Map(), scrolls = [], navigations = []
let active, storedConsent = null, reduced = false, focused = false, onDocumentResize, resizeDisconnected = false
let observerAvailable = true
const intersections = [], preferenceEvents = new Map()
const preference = {
  get matches() { return reduced },
  addEventListener: (name, callback) => preferenceEvents.set(name, callback),
  removeEventListener: name => preferenceEvents.delete(name),
}
class MockIntersectionObserver {
  constructor(callback, options) { this.callback = callback; this.options = options; this.disconnected = false; intersections.push(this) }
  observe(node) { this.node = node }
  disconnect() { this.disconnected = true }
}
const documentElement = { scrollHeight: 2600 }
class MockResizeObserver {
  constructor(callback) { onDocumentResize = callback }
  observe(element) { assert.equal(element, documentElement) }
  disconnect() { resizeDisconnected = true }
}
const browser = {
  scrollY: 0, innerHeight: 800,
  localStorage: { getItem: () => storedConsent },
  addEventListener: (name, handler) => events.set(name, handler),
  removeEventListener: name => events.delete(name),
  matchMedia: () => preference, scrollTo: options => scrolls.push(options),
}
const hooks = { ...React,
  useState(initial) { if (!active) return React.useState(initial); const h = active, i = h.index++; if (!(i in h.state)) h.state[i] = initial; return [h.state[i], value => { h.state[i] = typeof value === 'function' ? value(h.state[i]) : value }] },
  useRef(initial) { if (!active) return React.useRef(initial); const h = active, i = h.index++; if (!(i in h.state)) h.state[i] = { current: initial }; return h.state[i] },
  useEffect(fn) { if (!active) return React.useEffect(fn); const h = active, i = h.index++; if (!h.state[i]) { h.state[i] = true; h.effects.push(fn) } },
}
const MockImage = ({ fill, priority, unoptimized, ...props }) => React.createElement('img', props)
function load(file) {
  file = path.resolve(root, file)
  if (!path.extname(file)) file = ['.ts', '.tsx'].map(ext => file + ext).find(fs.existsSync)
  if (modules.has(file)) return modules.get(file).exports
  const mod = { exports: {} }; modules.set(file, mod)
  const localRequire = name => {
    if (name === 'react') return hooks
    if (name === 'next/link') return { __esModule: true, default: 'a' }
    if (name === 'next/image') return { __esModule: true, default: MockImage }
    if (name === '@/components/site/fonts') return { manrope: { variable: 'test-manrope' } }
    if (name.endsWith('.module.css')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) })
    if (name.endsWith('.css')) return {}
    if (name.includes('supabase')) throw Error('No database access in presentation tests')
    if (name.startsWith('@/')) return load('src/' + name.slice(2))
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
    return require(name)
  }
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: localRequire, URL, get IntersectionObserver() { return observerAvailable ? MockIntersectionObserver : undefined }, ResizeObserver: MockResizeObserver, window: browser, document: { documentElement, getElementById: id => id === 'main-content' ? { focus: options => { assert.equal(options.preventScroll, true); focused = true } } : null }, console }, { filename: file })
  return mod.exports
}
function host(Component, node) { const h = { index: 0, state: [], effects: [], cleanups: [], tree: null }; h.render = () => { active = h; h.index = 0; h.tree = Component(); active = null; if (node && h.tree?.ref) h.tree.ref.current = node; for (const effect of h.effects.splice(0)) { const cleanup = effect(); if (cleanup) h.cleanups.push(cleanup) } return h.tree }; return h }
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props))

const { SiteFooter } = load('src/components/site/layout/SiteFooter.tsx')
const nav = load('src/components/site/navigation.ts')
const footer = render(SiteFooter)
for (const column of nav.FOOTER_COLUMNS) for (const link of column.links) assert.ok(footer.includes(`href="${link.href}"`), link.href)
for (const link of nav.LEGAL_LINKS) assert.ok(footer.includes(`href="${link.href}"`))
assert.ok(footer.includes(`mailto:${nav.CONTACT_EMAIL}`))
assert.equal((footer.match(/<details/g) || []).length, nav.FOOTER_COLUMNS.length)
assert.ok(!footer.includes('<details open'), 'Mobile groups start collapsed without JS')
assert.match(footer, /data-newsletter-slot="reserved"/)
assert.ok(!/<form|type="email"|Subscribed|successfully subscribed/.test(footer), 'No nonfunctional signup form or fake success')
assert.ok(!/instagram.com|linkedin.com|youtube.com|x.com/.test(footer), 'No invented social profiles')
const anchorsFor = (html, href) => html.match(new RegExp(`<a [^>]*href="${href}"[^>]*>([\\s\\S]*?)</a>`))[1]
const customFooter = render(SiteFooter, { social: [{ label: 'Provided profile', href: 'https://example.test/profile' }] })
assert.match(customFooter, /https:\/\/example.test\/profile/)
assert.match(customFooter, /noopener noreferrer/)
assert.ok(footer.indexOf('class="decor" aria-hidden="true"') > 0 && footer.indexOf('class="signature"') < footer.indexOf('hb-container'), 'watermark and signature sit in the decorative layer, before the content')
const year = new Date().getFullYear()
const footerText = footer.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
assert.ok(footerText.includes(`© ${year} Hbee Digital Systems Limited. All rights reserved. Hbee Digitals is a brand of Hbee Digital Systems Limited, a company registered in Nigeria (RC 10081873).`))
for (const words of ['Bring your store link. We’ll tell you what we’d fix first.', 'Book a free 30-minute call', 'We help online stores find where buyers drop out, and fix it.', 'WhatsApp +234 815 315 3827', 'Useful tips by email', 'Practical store advice, sent occasionally.', 'Client Portal']) assert.ok(footerText.includes(words), words)
assert.ok(footer.includes('href="https://wa.me/2348153153827"') && footer.includes('href="/client-login"'))
{ // Contact, profile and portal links: one decorative icon each, the words stay as the link's name, and only the approved destinations.
  const { COMPANY, COMPANY_SOCIAL } = load('src/lib/site/company.ts')
  const withSocial = render(SiteFooter, { social: COMPANY_SOCIAL })
  const anchors = [...withSocial.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ href: m[1], html: m[2], text: m[2].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '') }))
  const expected = [[`mailto:${COMPANY.email}`, COMPANY.email], [COMPANY.whatsapp.href, `WhatsApp ${COMPANY.whatsapp.display} (opens in a new tab)`], ['https://instagram.com/thehbeedigitals', 'Instagram (opens in a new tab)'], ['https://linkedin.com/company/hbee-digitals', 'LinkedIn (opens in a new tab)'], ['/client-login', 'Client Portal']]
  const drawings = expected.map(([href, name]) => {
    const link = anchors.find((a) => a.href === href); assert.ok(link, href); assert.equal(link.text, name)
    const icons = link.html.match(/<svg[^>]*>/g) || []; assert.equal(icons.length, 1, name + ' has one icon'); assert.match(icons[0], /aria-hidden="true"/)
    return link.html.match(/<svg[\s\S]*?<\/svg>/)[0]
  })
  assert.equal(new Set(drawings).size, expected.length, 'five different icons')
  assert.ok(!/<svg/.test(anchorsFor(customFooter, 'https://example.test/profile')), 'a network without an icon still shows its name')
}
for (const column of nav.FOOTER_COLUMNS) { assert.ok(footer.includes(`<nav aria-label="${column.title} in footer"`)); assert.ok(!new RegExp(`<h[1-6][^>]*>${column.title}`).test(footer), 'link groups are labelled navigation, not headings') }
assert.ok(footer.indexOf('Book a free 30-minute call') < footer.indexOf('mailto:') && footer.indexOf('mailto:') < footer.indexOf('<details'), 'phones read booking, then contact details, then the groups')
assert.ok(render(SiteFooter, { description: 'Owner text', newsletter: { version: 1, headline: 'Owner headline', description: 'Owner note', popup_headline: 'x', enabled: false, footer_enabled: false, popup_enabled: false, popup_delay_seconds: 240 } }).includes('Owner headline'), 'text customised in Admin still wins')
assert.match(footer, /class="crest"/, 'the shared wave renders'); assert.match(footer, /src="\/brand\/hbee-mark-light\.webp" alt=""/, 'the watermark is the approved mark')
const footerCss = postcss.parse(fs.readFileSync(path.join(root, 'src/components/site/layout/site-footer.module.css'), 'utf8'))
footerCss.walkRules(rule => {
  if ((rule.selector.includes('.link:') || rule.selector.includes('.contact:')) && /hover|focus-visible/.test(rule.selector)) {
    assert.deepEqual(rule.nodes.map(node => node.prop), ['color'], 'Footer link feedback only changes text color; site keyboard focus ring remains')
  }
})
const ambient = []; footerCss.walkDecls('animation', decl => { if (decl.parent.parent.type === 'root') ambient.push(decl.parent.selector) })
assert.deepEqual(ambient, ['.crestLayer', '.mark', '.word::after'], 'only the decoration loops')
assert.ok(footerCss.nodes.some(node => node.selector === ".newsletter input[type='email']" && node.nodes.some(decl => decl.prop === 'flex-basis' && decl.value === '13.75rem')), 'the email field fits its placeholder before sharing a row')
const linkCss = footerCss.nodes.find(node => node.selector === '.link')
for (const prop of ['min-height', 'min-width']) assert.ok(linkCss.nodes.some(node => node.prop === prop && node.value === '44px'), 'footer links are 44px touch targets')

const { SiteScrollToTop } = load('src/components/site/layout/SiteScrollToTop.tsx')
const consent = load('src/lib/cookie-consent.ts')
const utility = host(SiteScrollToTop)
assert.equal(utility.render(), null); utility.render()
browser.scrollY = 900; events.get('scroll')(); assert.equal(utility.render(), null, 'Cookie controls take priority before consent choice')
events.get(consent.COOKIE_CONSENT_EVENT)(); utility.render()
assert.equal(utility.tree.props['aria-label'], 'Scroll to top')
const progressRing = () => utility.tree.props.children[0].props.children.props
assert.equal(progressRing().strokeDashoffset, 50, 'Halfway down the scrollable distance draws half the ring')
assert.equal(progressRing().stroke, 'var(--hb-orange)')
browser.scrollY = 1800; events.get('scroll')(); utility.render(); assert.equal(progressRing().strokeDashoffset, 0)
browser.scrollY = 3000; events.get('scroll')(); utility.render(); assert.equal(progressRing().strokeDashoffset, 0, 'Overscroll is clamped')
browser.scrollY = 900; documentElement.scrollHeight = 4400; onDocumentResize(); utility.render(); assert.equal(progressRing().strokeDashoffset, 75, 'Async document growth updates progress')
documentElement.scrollHeight = 800; onDocumentResize(); utility.render(); assert.equal(progressRing().strokeDashoffset, 100, 'Non-scrollable page cannot divide by zero')
documentElement.scrollHeight = 2600; onDocumentResize(); utility.render()
utility.tree.props.onClick(); assert.equal(scrolls.at(-1).behavior, 'smooth'); assert.equal(focused, true)
reduced = true; utility.tree.props.onClick(); assert.equal(scrolls.at(-1).behavior, 'instant')
assert.match(utility.tree.props.className, /safe-area-inset-bottom/)
browser.scrollY = 0; events.get('scroll')(); assert.equal(utility.render(), null)
browser.scrollY = 900; events.get('scroll')(); utility.render(); assert.ok(utility.tree)
storedConsent = null; events.get('storage')({ key: consent.COOKIE_CONSENT_KEY }); assert.equal(utility.render(), null)
storedConsent = 'declined'; events.get('storage')({ key: consent.COOKIE_CONSENT_KEY }); assert.ok(utility.render())
browser.innerHeight = 2000; events.get('resize')(); assert.equal(utility.render(), null)
for (const cleanup of utility.cleanups) cleanup(); assert.equal(events.size, 0); assert.equal(resizeDisconnected, true)

const { SiteNotFound } = load('src/components/site/not-found/SiteNotFound.tsx')
const missing = render(SiteNotFound)
assert.equal((missing.match(/<h1/g) || []).length, 1)
assert.match(missing, /Looks like this/); assert.match(missing, /connection broke/)
assert.match(missing, /href="\/"/); assert.match(missing, /href="\/work"/)
assert.match(missing, /Return Home/); assert.match(missing, /View Work/)
assert.match(missing, /aria-hidden="true"/); assert.match(missing, /\/svgs\/logo.png/)
assert.ok(!/<form|type="search"/.test(missing), 'No fake search experience')
const rootMissing = load('src/app/not-found.tsx')
assert.equal(rootMissing.metadata.robots, null)
const rootHtml = render(rootMissing.default)
assert.match(rootHtml, /data-surface="site"/); assert.equal((rootHtml.match(/<main/g) || []).length, 1)
const siteMissing = render(load('src/app/(site)/not-found.tsx').default)
assert.ok(!siteMissing.includes('<header'), 'Site-level boundary reuses its existing chrome')

const { TestimonialQuote } = load('src/components/site/proof/TestimonialQuote.tsx')
const quoteHtml = render(TestimonialQuote, { quote: { id: 'fixture', name: 'Fixture', quote: '<script>exact wording</script>' } })
assert.match(quoteHtml, /&lt;script&gt;exact wording&lt;\/script&gt;/)
assert.match(quoteHtml, /aria-hidden="true"/); assert.match(quoteHtml, /rounded-br-/)
assert.ok(!/rating|★/.test(quoteHtml))
for (const file of ['src/components/site/layout/site-footer.module.css', 'src/components/site/not-found/not-found.module.css']) {
  const css = postcss.parse(fs.readFileSync(path.join(root, file), 'utf8'))
  assert.ok(css.nodes.some(node => node.type === 'atrule' && node.params === '(prefers-reduced-motion: reduce)'), 'Interactive presentation has reduced-motion handling')
}
const layout = fs.readFileSync(path.join(root, 'src/app/(site)/layout.tsx'), 'utf8')
assert.match(layout, /<SiteScrollToTop \/>/); assert.ok(!fs.readFileSync(path.join(root, 'src/components/site/layout/SiteFooter.tsx'), 'utf8').includes('SiteScrollToTop'))
const homeData = fs.readFileSync(path.join(root, 'src/lib/site/home-data.ts'), 'utf8')
assert.ok(homeData.includes(".eq('featured', true)"), 'Homepage work query requires explicit featuring')
assert.ok(homeData.includes('.filter((row) => row.featured === true)'), 'Homepage work defensively excludes unfeatured rows')
// The original article cards, restored: featured first, then the newest, so publishing or featuring in the CMS updates the homepage.
assert.ok(homeData.includes(".eq('status', 'published')") && homeData.includes(".order('is_featured', { ascending: false, nullsFirst: false })"), 'Homepage articles follow the CMS and must be published')
assert.ok(homeData.includes('.filter((row) => isPublishedByDate(row, now)'), 'Homepage articles defensively exclude future-dated rows')
assert.ok(!/row\.metric_(?:value|label)/.test(homeData), 'Homepage work does not publish unverified CMS metrics')
const blogEditor = fs.readFileSync(path.join(root, 'src/components/admin/BlogPostEditor.tsx'), 'utf8')
assert.ok(blogEditor.includes('https://hbeedigitals.com/growth-review'))
assert.ok(!blogEditor.includes('https://hbeedigitals.com/contact'))
const structuredData = fs.readFileSync(path.join(root, 'src/components/StructuredData.tsx'), 'utf8')
assert.ok(structuredData.includes('https://facebook.com/thehbeedigitals'))
assert.ok(structuredData.includes('...COMPANY_SOCIAL.map((profile) => profile.href)'), 'Instagram and LinkedIn come from the approved company profiles')
for (const genericProfile of ['https://facebook.com\"', 'https://instagram.com\"', 'linkedin.com', 'twitter.com', 'x.com']) assert.ok(!structuredData.includes(genericProfile), `No generic or unverified sameAs profile: ${genericProfile}`)
const rootLayout = fs.readFileSync(path.join(root, 'src/app/layout.tsx'), 'utf8')
assert.ok(!rootLayout.includes("creator: '@hbeedigitals'"), 'No unverified X creator metadata')
console.log('PASS: footer config/links/native mobile disclosures/newsletter reservation/color-only hover; scroll progress/clamping/document resize/cookie priority/safe area/reduced motion/focus/cleanup; root and site 404 semantics/actions/branding; quote escaping/visual treatment; reduced-motion CSS. No browser screenshots, animation, or HTTP routing assertions.')
