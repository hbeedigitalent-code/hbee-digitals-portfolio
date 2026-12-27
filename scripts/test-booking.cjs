// Offline checks for consultation booking (Phase 01). No network, no database, no Calendly request.
// WHAT IT DOES NOT PROVE: real layout, the live Calendly embed, or that a booking creates a Google Meet link.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const root = path.resolve(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')
const URL_ = 'https://calendly.com/hbeedigitals/30min'

/** A fresh module world: its own browser globals and, optionally, replacement modules. */
function world({ stubs = {}, consent = 'accepted', receipt = null } = {}) {
  const gtag = [], scripts = [], listeners = {}, timers = []
  const local = new Map(consent ? [['hbee_cookie_consent', consent]] : [])
  const session = new Map(receipt ? [['hbee.growthReview.received', receipt]] : [])
  const storage = (map) => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: () => assert.fail('booking never removes stored markers') })
  const window = {
    localStorage: storage(local), sessionStorage: storage(session),
    location: { search: '?utm_source=linkedin&utm_campaign=dec&email=person%40example.test', hostname: 'hbeedigitals.com' },
    gtag: (...args) => gtag.push(args),
    addEventListener: (type, fn) => { listeners[type] = fn }, removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type] },
    setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout: () => {},
  }
  const document = {
    referrer: '',
    createElement: (tag) => ({ tag, removed: false, remove() { this.removed = true } }),
    head: { appendChild: (node) => scripts.push(node) },
  }
  const cache = new Map()
  const load = (file) => {
    file = path.resolve(root, file)
    if (!path.extname(file)) file = ['.ts', '.tsx'].map((e) => file + e).find(fs.existsSync)
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }
    cache.set(file, mod)
    const localRequire = (name) => {
      if (name in stubs) return stubs[name]
      if (name === 'next/link') return { __esModule: true, default: 'a' }
      if (name === 'next/image') return { __esModule: true, default: 'img' }
      if (name.endsWith('.module.css')) return new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : String(key)) })
      if (name.includes('supabase')) throw new Error('No database access in booking tests')
      if (name.startsWith('@/')) return load('src/' + name.slice(2))
      if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
      return require(name)
    }
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, window, document, URL, URLSearchParams, console }, { filename: file })
    return mod.exports
  }
  return { load, gtag, scripts, listeners, timers, window }
}

/** Minimal hook host: enough to drive one client component. */
function host(prepare) {
  const h = { states: [], refs: [], deps: [], cleanups: [], i: 0, r: 0, e: 0, pending: [], tree: null }
  const hooks = {
    useState: (initial) => { const i = h.i++; if (!(i in h.states)) h.states[i] = initial; return [h.states[i], (next) => { h.states[i] = typeof next === 'function' ? next(h.states[i]) : next }] },
    useRef: (initial) => { const r = h.r++; h.refs[r] ??= { current: initial }; return h.refs[r] },
    useEffect: (fn, deps) => { const e = h.e++; const before = h.deps[e]; if (!before || deps.some((d, n) => d !== before[n])) { h.deps[e] = deps; h.pending.push([e, fn]) } },
  }
  h.render = (Component) => {
    h.i = h.r = h.e = 0
    h.tree = Component({})
    prepare?.(h.tree)
    for (const [e, fn] of h.pending.splice(0)) { h.cleanups[e]?.(); h.cleanups[e] = fn() }
    return h.tree
  }
  h.unmount = () => h.cleanups.forEach((c) => c?.())
  return { h, hooks }
}
const walk = (node, out = []) => {
  if (Array.isArray(node)) node.forEach((n) => walk(n, out))
  else if (node && typeof node === 'object') { out.push(node); walk(node.props?.children, out) }
  return out
}
const text = (node) => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : '')
const walkFiles = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walkFiles(`${dir}/${d.name}`) : [`${dir}/${d.name}`]))
const tick = () => new Promise((r) => setImmediate(r))

;(async () => {
  /* ═══ 1. One configured link, no credentials ═══ */
  const w = world()
  const config = w.load('src/lib/site/booking.ts')
  assert.equal(config.CALENDLY_SCHEDULING_URL, URL_)
  const sources = walkFiles('src').filter((f) => /\.(ts|tsx)$/.test(f))
  assert.deepEqual(sources.filter((f) => read(f).includes('calendly.com/hbeedigitals')), ['src/lib/site/booking.ts'], 'the scheduling link is written once')
  assert.deepEqual(sources.filter((f) => /CALENDLY_API|CALENDLY_TOKEN|CALENDLY_SECRET|Bearer[^\n]*calendly/i.test(read(f))), [], 'the application holds no Calendly API token or access')
  assert.deepEqual(sources.filter((f) => read(f).includes('CALENDLY_WEBHOOK_SIGNING_KEY')), ['src/app/api/webhooks/calendly/route.ts'], 'the signing key is read in one server route only')
  assert.deepEqual(sources.filter((f) => /^'use client'/m.test(read(f)) && /appointments\/(calendly-webhook|process-event|api)'/.test(read(f))), [], 'no browser module imports the server webhook code')

  /* ═══ 2. Messages: right origin, right frame, nothing else taken ═══ */
  const frame = {}
  const msg = (data, extra = {}) => config.readCalendlyMessage({ origin: 'https://calendly.com', source: frame, data, ...extra }, frame)
  assert.equal(msg({ event: 'calendly.event_type_viewed' }).kind, 'opened')
  assert.equal(msg({ event: 'calendly.page_height', payload: { height: '900px' } }).kind, 'progress')
  const done = msg({ event: 'calendly.event_scheduled', payload: { invitee: { uri: 'ref-1' }, event: { uri: 'x' }, email: 'person@example.test' } })
  assert.deepEqual({ ...done }, { kind: 'completed', reference: 'ref-1' })
  for (const bad of [msg({ event: 'calendly.event_scheduled' }, { origin: 'https://evil.example' }), msg({ event: 'calendly.event_scheduled' }, { source: {} }), config.readCalendlyMessage({ origin: 'https://calendly.com', source: undefined, data: { event: 'calendly.event_scheduled' } }, undefined), msg({ event: 'other' }), msg(null), msg('calendly.event_scheduled')]) assert.equal(bad, null)

  /* ═══ 3. Analytics: consent, repeats, no personal data ═══ */
  for (const consent of [null, 'declined']) {
    const closed = world({ consent })
    assert.equal(closed.load('src/lib/analytics.ts').trackBookingEvent('booking_page_viewed', {}), false)
    assert.equal(closed.gtag.length, 0)
  }
  const open = world()
  const analytics = open.load('src/lib/analytics.ts')
  assert.equal(analytics.trackBookingEvent('booking_completed_browser', { cta_location: 'inline_scheduler', email: 'person@example.test', name: 'P' }, 'ref-1'), true)
  assert.equal(analytics.trackBookingEvent('booking_completed_browser', {}, 'ref-1'), false, 'the same booking is counted once')
  assert.equal(analytics.trackBookingEvent('booking_completed_browser', {}, 'ref-2'), true)
  assert.deepEqual({ ...open.gtag[0][2] }, { form_name: 'discovery_call', conversion_type: 'discovery_call', cta_location: 'inline_scheduler' })
  assert.ok(!/ref-1|person|@/.test(JSON.stringify(open.gtag)), 'no reference or personal data is sent')
  const context = open.load('src/components/site/booking/booking-context.ts').bookingContext('footer')
  assert.equal(context.utm_source, 'linkedin'); assert.equal(context.cta_location, 'footer'); assert.ok(!JSON.stringify(context).includes('example'), 'only campaign labels are read from the address')

  /* A click is a click */
  const clicks = world()
  const cta = clicks.load('src/components/site/booking/BookingCta.tsx').BookingCta({ location: 'contact', children: 'x' })
  cta.props.onClick()
  assert.deepEqual(clicks.gtag.map((c) => c[1]), ['booking_cta_clicked'])

  /* ═══ 4. Server markup: no third party until asked ═══ */
  const page = world()
  const sections = page.load('src/components/site/booking/BookingSections.tsx')
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null, React.createElement(sections.BookingHero), React.createElement(sections.BookingScheduler)))
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)[1].replace(/<[^>]+>/g, '')
  assert.equal(h1, 'Book your free 30-minute call'); assert.equal((html.match(/<h1\b/g) || []).length, 1)
  for (const words of ['Tell us a little about your store. We’ll look at it before we speak, so you leave the call knowing what we’d fix first.', 'Who it’s for', 'What we’ll discuss', '30 minutes', 'Google Meet', 'no obligation to buy', 'Show available times', 'Calendly privacy notice']) assert.ok(html.replace(/\s+/g, ' ').includes(words), words)
  assert.ok(html.includes(`href="${URL_}"`), 'the direct link is there without JavaScript')
  assert.ok(!/<iframe|assets\.calendly\.com|<script/.test(html), 'nothing from Calendly before the visitor asks')
  assert.ok(!/guarantee/i.test(html))
  assert.match(html, /id="choose-a-time"/)

  /* ═══ 5. The scheduler, driven ═══ */
  const iframe = { title: '', contentWindow: {} }
  let inits = []
  const parent = { querySelector: () => (inits.length ? iframe : null), replaceChildren: () => {} }
  const focus = []
  const { h, hooks } = host((tree) => {
    tree.ref.current = { focus: () => focus.push(1) }
    walk(tree).find((n) => n.ref && n !== tree && n.props?.className === 'frame').ref.current = parent
  })
  const s = world({ stubs: { react: hooks } })
  const { CalendlyScheduler, SLOW_AFTER_MS } = s.load('src/components/site/booking/CalendlyScheduler.tsx')
  const draw = () => h.render(CalendlyScheduler)
  const button = () => walk(h.tree).find((n) => n.props?.onClick && n.props.variant === 'conversion')
  draw()
  assert.equal(h.tree.props['data-state'], 'idle'); assert.equal(s.scripts.length, 0, 'no script on page load')
  // Failure: the script cannot load.
  button().props.onClick(); draw()
  assert.equal(h.tree.props['data-state'], 'loading'); assert.equal(focus.length, 1, 'focus stays at the scheduler')
  assert.equal(s.scripts.length, 1); assert.equal(s.scripts[0].src, 'https://assets.calendly.com/assets/external/widget.js')
  s.scripts[0].onerror(); await tick(); draw()
  assert.equal(h.tree.props['data-state'], 'failed'); assert.ok(s.scripts[0].removed)
  assert.match(text(h.tree), /couldn’t load here/); assert.equal(text(button().props.children), 'Try again')
  assert.ok(walk(h.tree).some((n) => n.props?.href === URL_), 'direct link in the failed state')
  // Slow, then retry that works.
  button().props.onClick(); draw()
  assert.equal(s.scripts.length, 2, 'a failure can be retried')
  s.timers.find((t) => t.ms === SLOW_AFTER_MS).fn(); draw()
  assert.equal(h.tree.props['data-state'], 'slow'); assert.match(text(h.tree), /taking longer than expected/)
  s.window.Calendly = { initInlineWidget: (options) => inits.push(options) }
  s.scripts[1].onload(); await tick(); draw()
  assert.equal(inits.length, 1); assert.equal(inits[0].url, `${URL_}?utm_source=linkedin&utm_campaign=dec`, 'only campaign labels travel with the embed'); assert.equal(inits[0].resize, true); assert.equal(inits[0].parentElement, parent)
  const withCampaign = s.load('src/lib/site/booking.ts').schedulingUrlWithCampaign
  assert.equal(withCampaign({}), URL_, 'the configured link is unchanged without labels')
  assert.equal(withCampaign({ utm_source: 'person@example.test', utm_medium: 'https://x.test', utm_campaign: 'a&b', utm_content: 'x'.repeat(81), email: 'p' }), URL_, 'addresses, links and long values are not passed on')
  assert.equal(iframe.title, 'Calendly booking calendar')
  const send = (event, extra = {}) => s.listeners.message({ origin: 'https://calendly.com', source: iframe.contentWindow, data: { event, payload: { invitee: { uri: 'invitee-9' } } }, ...extra })
  send('calendly.event_scheduled', { origin: 'https://evil.example' }); assert.equal(s.gtag.length, 0, 'a foreign message reports nothing')
  send('calendly.event_type_viewed'); send('calendly.event_type_viewed'); draw()
  assert.equal(h.tree.props['data-state'], 'ready')
  send('calendly.date_and_time_selected'); send('calendly.event_scheduled'); send('calendly.event_scheduled')
  assert.deepEqual(s.gtag.map((c) => c[1]), ['booking_scheduler_opened', 'booking_completed_browser'])
  assert.ok(!JSON.stringify(s.gtag).includes('invitee-9'))
  h.unmount(); assert.equal(s.listeners.message, undefined, 'the listener is removed')

  /* ═══ 6. Entry points ═══ */
  const site = world()
  const contact = site.load('src/components/site/booking/BookingCta.tsx') && read('src/components/site/contact/ContactSections.tsx')
  const talk = contact.slice(contact.indexOf('export function ContactBooking'), contact.indexOf('export function ContactOtherWays'))
  for (const words of ['Prefer to Talk?', 'Schedule a free 30-minute discovery call and discuss your business directly with us.', 'href={BOOK_CALL_HREF}', 'location="contact"', 'styles.hideOnSent']) assert.ok(talk.includes(words), words)
  assert.ok(!/CalendlyScheduler|calendly\.com/.test(contact), 'no second embed on Contact')
  assert.match(read('src/app/(site)/contact/page.tsx'), /<ContactIntro \/>\s*<ContactBooking \/>\s*<ContactOtherWays \/>/, 'the form comes first')
  const nav = site.load('src/components/site/navigation.ts')
  assert.equal(nav.FOOTER_BOOKING.href, '/book-a-call'); assert.equal(nav.FOOTER_BOOKING.label, 'Book a free 30-minute call'); assert.equal(nav.HEADER_CTA.href, '/book-a-call')
  assert.match(read('src/components/site/layout/SiteNav.tsx'), /<BookingCta location="header">/); assert.match(read('src/components/site/layout/SiteFooter.tsx'), /<BookingCta location="footer">/)
  assert.equal(nav.PRIMARY_CTA.href, '/growth-review', 'the in-page Growth Review action is unchanged'); assert.ok(!nav.PRIMARY_NAV.some((l) => l.href === '/book-a-call'), 'booking is the header button, not a menu item')
  // 2027 services pages (guide chapter 2): the last call is one booking button, recorded per page.
  const last = read('src/components/site/capability/ServicePageSections.tsx').split('export function ServiceLast')[1]
  assert.equal((last.match(/<SiteButton /g) || []).length, 1); assert.match(last, /<BookingCta location=\{location\}>\s*<SiteButton href=\{BOOK\.href\} variant="conversion"/)
  assert.match(read('src/app/(site)/services/page.tsx'), /<ServiceLast [^>]*location="services" \/>/); assert.match(read('src/components/site/capability/CapabilityDetailPage.tsx'), /<ServiceLast [^>]*location=\{`service_\$\{slug\}`\} \/>/)
  for (const file of ['src/components/site/capability/CapabilitySections.tsx']) {
    const src = read(file)
    assert.equal((src.match(/href=\{BOOK_CALL_HREF\}/g) || []).length, 1, `${file}: one booking link`)
    assert.match(src, /href=\{GROWTH_REVIEW_HREF\} variant="conversion"/, 'Growth Review keeps the conversion button')
    assert.match(src, /href=\{CONTACT_HREF\} variant="secondary"/, 'Contact button kept')
  }
  assert.ok(!/BOOK_CALL|booking/i.test(read('src/components/site/growth-review/GrowthReviewQuickForm.tsx') + read('src/components/site/growth-review/GrowthReviewForm.tsx')), 'the Growth Review forms are unchanged')

  /* Confirmation: only after a real submission, optional, marker untouched */
  for (const [receipt, shown] of [[null, false], ['{"at":1}', false], [JSON.stringify({ at: Date.now() }), true]]) {
    const { h: rh, hooks: rhooks } = host()
    const r = world({ stubs: { react: rhooks }, receipt })
    const Option = r.load('src/components/site/booking/ReceivedBookingOption.tsx').ReceivedBookingOption
    rh.render(Option); rh.render(Option)
    assert.equal(rh.tree !== null, shown)
    if (shown) assert.match(text(rh.tree), /optional: your Growth Review doesn’t depend on it/)
  }

  /* ═══ 7. Page, sitemap, popup ═══ */
  const route = read('src/app/(site)/book-a-call/page.tsx')
  assert.ok(route.includes("'Book a Growth Discovery Call | Hbee Digitals'") && route.includes("'Schedule a free 30-minute discovery call to discuss your business, website, customer experience and growth objectives.'"))
  assert.match(read('src/app/sitemap.ts'), /route: '\/book-a-call'/)
  assert.match(read('src/components/site/layout/SiteNewsletterPopup.tsx'), /data-booking-scheduler/, 'the newsletter popup never interrupts the scheduler')

  console.log('PASS: booking - one configured link, no credentials, Calendly only on request, failure fallback, origin-checked signals, consent-gated events without personal data, optional entry points')
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
