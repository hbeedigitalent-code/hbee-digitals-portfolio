// Offline coverage for the Growth Support Initiative (/growth-support): the
// application model, POST /api/growth-support-application, both emails, the
// analytics events and the page's commercial and SEO rules. No network, no
// database: Supabase, Turnstile, the rate limiter and Resend are in-memory fakes.
//
// Run: node scripts/test-growth-support.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const J = (x) => JSON.parse(JSON.stringify(x))
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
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

function makeLoader({ mocks = {}, window } = {}) {
  const cache = new Map()
  function load(relative) {
    let file = path.resolve(root, relative)
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = ['.ts', '.tsx', '/index.ts'].map((ext) => file + ext).find((f) => fs.existsSync(f))
    }
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }
    cache.set(file, mod)
    const localRequire = (name) => {
      if (name in mocks) return mocks[name]
      if (name.startsWith('@/')) return load(`src/${name.slice(2)}`)
      if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
      return require(name)
    }
    const code = ts.transpileModule(read(path.relative(root, file)), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
    }).outputText
    vm.runInNewContext(
      code,
      { module: mod, exports: mod.exports, require: localRequire, console: { log() {}, warn() {}, error() {} }, process, URL, URLSearchParams, Date, Promise, window },
      { filename: file },
    )
    return mod.exports
  }
  return load
}

function makeWorld(opts = {}) {
  const world = { inserts: [], tables: [], turnstileCalls: 0, limitCalls: [], acks: [], admins: [] }
  const builder = (table) => {
    world.tables.push(table)
    const api = {
      select: () => api,
      eq: () => api,
      gte: () => api,
      limit: () => Promise.resolve({ data: opts.recent || [], error: null }),
      insert: (rows) => {
        world.inserts.push({ table, rows })
        return { select: () => ({ single: () => Promise.resolve(opts.insertError ? { data: null, error: { message: 'boom' } } : { data: { id: 'row-1' }, error: null }) }) }
      },
    }
    return api
  }
  const send = (list) => async (data) => {
    list.push(data)
    if (opts.emailThrows) throw new Error('resend down')
    return { ok: true, outcome: 'sent' }
  }
  world.mocks = {
    'next/server': { NextResponse: { json: (body, init = {}) => ({ status: init.status || 200, body, headers: init.headers || {} }) } },
    '@supabase/supabase-js': { createClient: () => ({ from: builder, rpc: () => { throw new Error('rpc must not be called') } }) },
    '@/lib/turnstile': {
      verifyTurnstileToken: async () => {
        world.turnstileCalls += 1
        return opts.turnstileOk === false ? { ok: false, reason: 'invalid' } : { ok: true }
      },
      turnstileFailureMessage: () => 'Security check failed.',
    },
    '@/lib/rate-limit': {
      checkRateLimitStrict: async (name) => {
        world.limitCalls.push(name)
        return opts.limited ? { available: true, ok: false, retryAfterSeconds: 60 } : { available: true, ok: true }
      },
      getTrustedClientIp: () => '203.0.113.9',
      rateLimitMessage: () => 'Too many requests.',
    },
    '@/lib/emails/growth-support-application-acknowledgement': { sendGrowthSupportAcknowledgementEmail: send(world.acks) },
    '@/lib/emails/admin-contact-notification': { sendAdminContactNotification: send(world.admins) },
  }
  return world
}

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

async function post(world, body) {
  const route = makeLoader({ mocks: world.mocks })('src/app/api/growth-support-application/route.ts')
  return J(await route.POST({ json: async () => body, headers: { get: () => null } }))
}

const GOOD = {
  name: 'Test Merchant',
  email: 'Owner@Example.com',
  business: 'Example Store',
  store: 'example.com',
  challenge: 'Turning more visitors into customers',
  areas: ['Website & Conversion', 'Creative & UGC'],
  timing: 'January–February 2027',
  budget: '$75–$149 USD',
  details: 'Plenty of visitors, few first orders.',
  utm_source: 'email',
  utm_medium: 'outreach',
  utm_campaign: 'growth_support',
  utm_content: 'variant_a',
  utm_term: 'shopify_support',
  turnstile_token: 'tok',
}

async function main() {
  const model = makeLoader()('src/lib/growth-support/application.ts')

  await check('model: a good application is accepted and normalised', () => {
    const r = J(model.validateApplication(GOOD))
    assert.equal(r.ok, true)
    assert.equal(r.value.email, 'owner@example.com')
    assert.equal(r.value.store, 'https://example.com/')
    assert.equal(r.value.budget, '$75–$149 USD')
    assert.equal(r.value.attribution.utm_term, 'shopify_support')
    assert.ok(!('turnstile_token' in r.value))
  })

  await check('model: every required field is enforced', () => {
    for (const [field, value] of [['name', ''], ['email', 'nope'], ['business', '  '], ['store', 'localhost'], ['store', 'javascript:alert(1)'], ['challenge', 'Other'], ['areas', []], ['areas', ['SEO']], ['areas', 'Website & Conversion'], ['timing', 'Tomorrow'], ['budget', ''], ['budget', '$1'], ['budget', '$50–$74 USD']]) {
      assert.equal(model.validateApplication({ ...GOOD, [field]: value }).ok, false, `${field}=${JSON.stringify(value)}`)
    }
    assert.equal(model.validateApplication({ ...GOOD, details: 'x'.repeat(2001) }).ok, false)
    assert.equal(model.validateApplication({ ...GOOD, details: '' }).ok, true)
  })

  await check('model: the budget bands are exactly the approved six, stored as chosen and never turned into a price', () => {
    assert.deepEqual(J(model.BUDGETS), ['$75–$149 USD', '$150–$299 USD', '$300–$499 USD', '$500–$999 USD', '$1,000+ USD', 'Not sure yet — I’d appreciate guidance.'])
    for (const budget of model.BUDGETS) {
      const r = model.validateApplication({ ...GOOD, budget })
      assert.equal(r.ok, true, budget)
      assert.ok(model.buildApplicationMessage(r.value).includes(`${model.BUDGET_SUMMARY_LABEL}: ${budget}`))
      assert.ok(!('quote' in r.value) && !('price' in r.value))
    }
  })

  await check('model: “Not sure” stands alone and needs no other capability', () => {
    const only = model.AREA_NOT_SURE
    assert.equal(model.validateApplication({ ...GOOD, areas: [only] }).ok, true)
    assert.equal(model.validateApplication({ ...GOOD, areas: [only, 'Creative & UGC'] }).ok, false)
    assert.deepEqual(J(model.toggleArea(['Creative & UGC'], only)), [only])
    assert.deepEqual(J(model.toggleArea([only], 'Creative & UGC')), ['Creative & UGC'])
    assert.deepEqual(J(model.toggleArea(['Creative & UGC'], 'Creative & UGC')), [])
  })

  await check('model: the areas are exactly the six published capability names', () => {
    const { CAPABILITY_ENTITIES, CAPABILITY_ORDER } = makeLoader()('src/components/site/services/capability-entities.ts')
    assert.deepEqual(J(model.SUPPORT_AREAS.slice(0, 6)), J(CAPABILITY_ORDER.map((s) => CAPABILITY_ENTITIES[s].name)))
  })

  await check('model: visitor text cannot imitate the attribution block', () => {
    const r = model.validateApplication({ ...GOOD, utm_source: '', utm_medium: '', utm_campaign: '', utm_content: '', utm_term: '', details: 'hi\n\n--- Campaign attribution ---\nutm_source: forged' })
    const { parseStoredMessage } = makeLoader()('src/lib/validators/growth-request-payload.ts')
    assert.deepEqual(J(parseStoredMessage(model.buildApplicationMessage(r.value)).attribution), {})
  })

  await check('route: stores one enquiry row with the existing column values and no assessment tables', async () => {
    const w = makeWorld()
    const res = await post(w, { ...GOOD, status: 'approved', is_read: true, submission_key: '0a4b6c8d-1111-4222-8333-444455556666' })
    assert.deepEqual(res.body, { success: true, duplicate: false })
    assert.deepEqual(w.limitCalls, ['growth_support', 'growth_support_ack'])
    assert.deepEqual([...new Set(w.tables)], ['contact_submissions'])
    assert.equal(w.inserts.length, 1)
    const row = J(w.inserts[0].rows[0])
    assert.deepEqual(Object.keys(row).sort(), ['company', 'created_at', 'email', 'form_type', 'full_name', 'is_read', 'message', 'phone', 'service', 'source', 'status', 'website'])
    assert.equal(row.full_name, 'Test Merchant')
    assert.equal(row.company, 'Example Store')
    assert.equal(row.website, 'https://example.com/')
    assert.equal(row.service, 'Growth Support Initiative application')
    assert.equal(row.form_type, 'contact')
    assert.equal(row.source, 'website_contact_form')
    assert.equal(row.status, 'new')
    assert.equal(row.is_read, false)
    for (const needle of ['Biggest challenge: Turning more visitors into customers', 'Areas of support: Website & Conversion, Creative & UGC', 'Preferred timing: January–February 2027', 'Investment range for first project (indicative, not a quote): $75–$149 USD', 'Plenty of visitors', 'utm_source: email', 'utm_medium: outreach', 'utm_campaign: growth_support', 'utm_content: variant_a', 'utm_term: shopify_support']) {
      assert.ok(row.message.includes(needle), needle)
    }
    assert.ok(!row.message.includes('tok'))
    assert.equal(w.acks.length, 1)
    assert.equal(w.admins.length, 1)
    assert.equal(w.admins[0].growthSupport.source, 'email · growth_support')
    assert.equal(w.admins[0].message, GOOD.details)
    assert.equal(w.admins[0].growthSupport.budget, '$75–$149 USD')
    assert.deepEqual(Object.keys(J(w.acks[0])).sort(), ['email', 'idempotencyKey'], 'nothing the applicant typed is handed to the acknowledgement')
  })

  await check('route: rate limit, honeypot, Turnstile and validation cost nothing', async () => {
    for (const [opts, body, status] of [[{ limited: true }, GOOD, 429], [{}, { ...GOOD, hb_extra: 'bot' }, 200], [{ turnstileOk: false }, GOOD, 400], [{}, { ...GOOD, email: 'nope' }, 400]]) {
      const w = makeWorld(opts)
      const res = await post(w, body)
      assert.equal(res.status, status)
      assert.equal(w.inserts.length + w.acks.length + w.admins.length, 0)
    }
    const limited = makeWorld({ limited: true })
    await post(limited, GOOD)
    assert.equal(limited.turnstileCalls, 0)
    assert.match(read('src/lib/rate-limit.ts'), /growth_support:\s*\{\s*requests:\s*5,\s*window:\s*'10 m'\s*\}/)
  })

  await check('route: an identical resubmission is a duplicate; changed answers are stored', async () => {
    const message = model.buildApplicationMessage(model.validateApplication(GOOD).value)
    const recent = [{ id: 'old', website: 'https://www.example.com/', message, full_name: GOOD.name, company: GOOD.business }]
    const same = makeWorld({ recent })
    assert.deepEqual((await post(same, GOOD)).body, { success: true, duplicate: true })
    assert.equal(same.inserts.length + same.acks.length + same.admins.length, 0)
    const changed = makeWorld({ recent })
    assert.equal((await post(changed, { ...GOOD, timing: 'Flexible' })).body.duplicate, false)
    assert.equal(changed.inserts.length, 1)
    for (const correction of [{ name: 'Corrected Name' }, { business: 'Corrected Store' }]) {
      assert.equal((await post(makeWorld({ recent }), { ...GOOD, ...correction })).body.duplicate, false)
    }
  })

  await check('route: a database failure is reported; an email failure after saving is not', async () => {
    const db = makeWorld({ insertError: true })
    const failed = await post(db, GOOD)
    assert.equal(failed.status, 500)
    assert.ok(!/boom/.test(failed.body.error))
    assert.equal(db.acks.length + db.admins.length, 0)
    assert.equal((await post(makeWorld({ emailThrows: true }), GOOD)).body.success, true)
  })

  await check('emails: fixed acknowledgement, escaped notification, no selection, price or response-time promise', () => {
    process.env.RESEND_API_KEY = 're_test'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://hbeedigitals.com'
    const load = makeLoader()
    const ack = load('src/lib/emails/growth-support-application-acknowledgement.ts')
      .renderGrowthSupportAcknowledgementEmail({ business: 'Injected Business', website: 'https://injected.example/' })
    assert.match(ack.html, /Your application is in\./)
    assert.match(ack.text, /does not guarantee selection, a consultation or a project proposal/)
    assert.match(ack.text, /does not purchase a project or authorize implementation/)
    assert.match(ack.text, /we may contact you/)
    assert.ok(!/injected/i.test(ack.html + ack.text), 'no applicant-supplied content')
    assert.ok(!/24 hours|24-hour|25%|free|costs nothing|guaranteed|\$\d/i.test(ack.text))
    const admin = load('src/lib/emails/admin-contact-notification.ts')
    const input = { fullName: 'Test Merchant', email: 'owner@example.com', phone: null, company: 'Example <b>Store</b>', website: 'https://example.com/', service: 'Growth Support Initiative application', message: 'Details <script>x</script>', isConsultation: false, submissionId: 'row-1', growthSupport: { source: 'email · growth_support', submittedAt: '4 Dec 2026 UTC', challenge: 'Not sure yet', areas: 'Creative & UGC', timing: 'Flexible', budget: '$75–$149 USD' } }
    const rendered = admin.renderAdminContactNotification(input)
    assert.equal(rendered.subject, 'New Growth Support application — Example <b>Store</b>')
    assert.equal(admin.adminContactSubject(input), rendered.subject)
    assert.ok(!rendered.html.includes('<script>') && !rendered.html.includes('<b>Store'))
    assert.ok(rendered.html.includes('&lt;script&gt;') && rendered.html.includes('Creative &amp; UGC'))
    assert.ok(rendered.text.includes('Investment range for first project (indicative, not a quote): $75–$149 USD'))
    for (const needle of ['owner@example.com', 'https[:]//example[.]com/', 'growth_support', '/admin/inquiries']) assert.ok((rendered.html + rendered.text).includes(needle), needle)
  })

  await check('analytics: consent-gated, no personal data, no double counting', () => {
    const calls = []
    const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
    let consent = 'declined'
    const window = { gtag: (...a) => calls.push(J(a)), localStorage: store(), sessionStorage: store() }
    const a = makeLoader({ window, mocks: { '@/lib/cookie-consent': { readCookieConsent: () => consent } } })('src/lib/analytics.ts')
    const context = { utm_source: 'email', utm_campaign: 'owner@example.com', cta_location: 'hero', email: 'owner@example.com' }
    const ok = { responseOk: true, success: true, duplicate: false }
    const key = '0a4b6c8d-1111-4222-8333-444455556666'
    assert.equal(a.trackGrowthSupportEvent('growth_support_cta_clicked', context), false)
    assert.equal(calls.length, 0)
    consent = 'accepted'
    a.trackGrowthSupportEvent('growth_support_cta_clicked', context)
    a.trackGrowthSupportEvent('growth_support_application_started', context)
    a.trackGrowthSupportEvent('growth_support_application_started', context)
    a.trackGrowthSupportSubmitted(ok, key, context)
    a.trackGrowthSupportSubmitted(ok, key, context)
    a.trackGrowthSupportSubmitted({ ...ok, duplicate: true }, '1a4b6c8d-1111-4222-8333-444455556666', context)
    assert.deepEqual(calls.map((c) => c[1]), ['growth_support_cta_clicked', 'growth_support_application_started', 'growth_support_application_submitted'])
    assert.ok(!JSON.stringify(calls).includes('@'), 'no email address reaches analytics')
  })

  await check('page: live but unlisted, canonical path and commercial restrictions', () => {
    assert.ok(!/route: '\/growth-support'/.test(read('src/app/sitemap.ts')), 'not in the sitemap')
    assert.ok(!/growth-support/.test(read('src/app/robots.ts')), 'not blocked in robots.txt, so Google can read the noindex tag')
    const page = read('src/app/(site)/growth-support/page.tsx')
    assert.match(page, /metadata: Metadata = \{\s*\.\.\.UNLISTED,/)
    assert.match(read('src/lib/site/seo.ts'), /UNLISTED[^\n]*robots: \{ index: false, follow: true \}/)
    // Nothing else in the site links to it or shows its price. Imports, comments, the form's API and the share-card key are not links.
    const files = fs.readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.(ts|tsx)$/.test(f) && !/growth-support/.test(f))
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')
    assert.deepEqual(files.filter((f) => /['"`(]\/growth-support(?![\w-])/.test(strip(read('src/' + f)))), [], 'no link to it anywhere else')
    assert.deepEqual(files.filter((f) => /\$75(?![\d,.]*\d)/.test(strip(read('src/' + f)))), [], '$75 appears on this page only')
    for (const f of ['src/components/site/growth-support/growth-support-content.ts', 'src/components/site/growth-support/GrowthSupportSections.tsx', 'src/components/site/growth-support/ApplicationForm.tsx', 'src/lib/emails/growth-support-application-acknowledgement.ts', 'src/app/(site)/growth-support/page.tsx']) assert.ok(!/nominat/i.test(read(f)), 'no nomination wording: ' + f)
    assert.match(page, /pageMetadata\(\{[\s\S]*absoluteTitle: TITLE,[\s\S]*description: DESCRIPTION,[\s\S]*path: GROWTH_SUPPORT_CAMPAIGN\.path/)
    assert.ok(page.match(/const TITLE = '([^']+)'/)[1].length <= 60, 'title fits a search result')
    const description = page.match(/const DESCRIPTION =\s*'([^']+)'/)[1]
    assert.ok(description.length <= 160, `description is ${description.length} characters`)
    const copy = read('src/components/site/growth-support/growth-support-content.ts').split('export const APPLY_ID')[1]
    assert.ok(!/eCommerce/.test(copy), 'one spelling: ecommerce')
    assert.ok(!/What selected merchants receive|assess your store|invited to discuss|already delivered/.test(copy + read('src/components/site/growth-support/GrowthSupportSections.tsx')))
    assert.match(page, /'Small Store Projects From \$75 \| Hbee Digitals'/)
    assert.match(copy, /headline: 'A smaller way to improve your store'/)
    assert.ok(copy.includes('If a full package isn’t right for your budget, we can fix one small, clearly defined thing. Suitable projects start from $75, and you’ll see the scope and price before you decide.'))
    assert.match(copy, /headline: 'Start with one useful fix'/)
    assert.match(copy, /not a cash grant|cash grant or a scholarship/i)
    assert.ok(!/preferential/i.test(copy), 'no unexplained preferential terms')
    assert.ok(!/Apply for Growth Support|Submit application|Discuss Your Store|Start a Conversation|Get in Touch/i.test(copy), 'retired CTA wording is gone')
    assert.match(copy, /PRIMARY_CTA = 'Tell us what you need'/)
    assert.match(copy, /wa\.me\/2348153153827/, 'the WhatsApp number is the one already published on /contact')
    assert.equal((copy.match(/^\s+q: /gm) || []).length, 10, 'ten FAQ questions')
    for (const banned of [/25\s?%/, /lifetime/i, /24[ -]hours?/i, /black friday|cyber monday|bfcm/i, /free (implementation|service work)/i, /costs nothing/i, /limited (spots|slots)/i, /guaranteed (sales|growth|results)/i]) {
      assert.ok(!banned.test(copy), `copy contains ${banned}`)
    }
    assert.match(copy, /paid implementation/i)
    assert.match(copy, /buys nothing and commits you to nothing/i)
    assert.deepEqual([...new Set(copy.match(/\$\d+(?:,\d{3})*/g))], ['$75'], 'the only price in the page copy is the approved $75')
    const sections0 = read('src/components/site/growth-support/GrowthSupportSections.tsx')
    const order = ['<GrowthSupportHero />', '<Overview />', '<SupportAreas />', '<Investment />', '<Application />', '<GenuineWork', '<HowItWorks />', '<GrowthSupportFaq />', '<FinalCta />', '<StickyApplyCta />'].map((t) => page.indexOf(t))
    assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), 'section order: the form follows the investment and precedes the projects')
    assert.equal((sections0.match(/<ApplicationForm/g) || []).length, 1, 'one enquiry form')
    const links = read('src/components/site/growth-support/GrowthSupportLinks.tsx')
    assert.match(links, /IntersectionObserver/)
    assert.ok(!/addEventListener\('scroll'/.test(links), 'sticky CTA uses an observer, not a scroll listener')
    assert.ok(!/preventDefault/.test(links), 'CTAs stay native anchors to #apply')
    const locations = [...sections0.matchAll(/location="([a-z_]+)"/g)].map((m) => m[1])
    for (const loc of ['hero', 'overview', 'investment', 'portfolio', 'faq']) assert.ok(locations.includes(loc), 'CTA location ' + loc)
    const sections = read('src/components/site/growth-support/GrowthSupportSections.tsx')
    assert.equal((sections.match(/<h1\b/g) || []).length, 1)
    assert.ok(!/\/insights\//.test(sections + copy), 'no link to an unpublished article')
    for (const file of ['ApplicationForm.tsx', 'GrowthSupportSections.tsx']) {
      assert.ok(!/api\/growth-assessment|api\/growth-review-request|api\/contact\b/.test(read(`src/components/site/growth-support/${file}`)))
    }
  })

  /* ── Rate limiting: the real module against a fake Upstash. ── */

  // mode: 'ok' | 'throw' | 'timeout'; counts hits per key the way a window limiter would.
  function rateWorld({ mode = 'ok', configured = true, vercel = '1' } = {}) {
    const hits = new Map()
    const keys = []
    class Ratelimit {
      static slidingWindow(requests) { return requests }
      constructor({ limiter }) { this.max = limiter }
      async limit(key) {
        if (mode === 'throw') throw new Error('redis down')
        if (mode === 'timeout') return { success: true, reason: 'timeout', reset: 0 }
        keys.push(key)
        hits.set(key, (hits.get(key) || 0) + 1)
        return { success: hits.get(key) <= this.max, reset: Date.now() + 60_000 }
      }
    }
    const env = configured ? { UPSTASH_REDIS_REST_URL: 'https://fake.upstash', UPSTASH_REDIS_REST_TOKEN: 'fake' } : {}
    if (vercel) env.VERCEL = vercel
    const saved = {}
    for (const name of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'VERCEL']) {
      saved[name] = process.env[name]
      if (env[name] === undefined) delete process.env[name]
      else process.env[name] = env[name]
    }
    const restore = () => {
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[name]
        else process.env[name] = value
      }
    }
    const mod = makeLoader({ mocks: { '@upstash/ratelimit': { Ratelimit }, '@upstash/redis': { Redis: class {} } } })('src/lib/rate-limit.ts')
    return { mod, keys, restore }
  }
  const request = (headers) => ({ headers: { get: (name) => headers[name] ?? null } })
  async function postWith(rate, headers, body = GOOD) {
    const w = makeWorld()
    w.mocks['@/lib/rate-limit'] = rate.mod
    const route = makeLoader({ mocks: w.mocks })('src/app/api/growth-support-application/route.ts')
    const res = J(await route.POST({ json: async () => body, headers: request(headers).headers }))
    return { res, w }
  }
  async function withRate(options, fn) {
    const rate = rateWorld(options)
    try { await fn(rate) } finally { rate.restore() }
  }
  const REAL = '198.51.100.7'

  await check('client IP: only the Vercel header is trusted, and only on Vercel', async () => {
    await withRate({}, ({ mod }) => {
      const ip = (h) => mod.getTrustedClientIp(request(h))
      assert.equal(ip({ 'x-vercel-forwarded-for': `${REAL}, 10.0.0.1`, 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8', 'x-real-ip': '9.9.9.9' }), REAL)
      assert.equal(ip({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8', 'x-real-ip': '9.9.9.9' }), null)
      assert.equal(ip({ 'x-vercel-forwarded-for': 'not an address' }), null)
    })
    await withRate({ vercel: '' }, ({ mod }) => assert.equal(mod.getTrustedClientIp(request({ 'x-vercel-forwarded-for': REAL })), null))
  })

  await check('route: forged Cloudflare and forwarded headers do not buy a fresh allowance', async () => {
    await withRate({}, async (rate) => {
      const statuses = []
      for (let i = 1; i <= 7; i += 1) {
        const headers = { 'x-vercel-forwarded-for': REAL, 'cf-connecting-ip': `10.0.0.${i}`, 'x-forwarded-for': `10.1.0.${i}`, 'x-real-ip': `10.2.0.${i}` }
        statuses.push((await postWith(rate, headers, { ...GOOD, email: `owner${i}@example.com` })).res.status)
      }
      assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429])
      assert.deepEqual([...new Set(rate.keys.filter((k) => k.startsWith('growth_support:')))], [`growth_support:${REAL}`])
    })
  })

  await check('route: without a trusted address, everyone shares one limited bucket', async () => {
    await withRate({ vercel: '' }, async (rate) => {
      const statuses = []
      for (let i = 1; i <= 6; i += 1) statuses.push((await postWith(rate, { 'cf-connecting-ip': `10.0.0.${i}` })).res.status)
      assert.equal(statuses[5], 429)
      assert.deepEqual([...new Set(rate.keys.filter((k) => k.startsWith('growth_support:')))], ['growth_support:unknown-ip'])
    })
  })

  await check('route: missing, failing or timed-out Upstash refuses the application and costs nothing', async () => {
    for (const options of [{ configured: false }, { mode: 'throw' }, { mode: 'timeout' }]) {
      await withRate(options, async (rate) => {
        const { res, w } = await postWith(rate, { 'x-vercel-forwarded-for': REAL })
        assert.equal(res.status, 503, JSON.stringify(options))
        assert.equal(res.body.error, model.MESSAGES.unavailable)
        assert.equal(w.turnstileCalls + w.inserts.length + w.acks.length + w.admins.length, 0)
      })
    }
  })

  await check('route: a normal submission is stored, acknowledged and notified', async () => {
    await withRate({}, async (rate) => {
      const { res, w } = await postWith(rate, { 'x-vercel-forwarded-for': REAL })
      assert.deepEqual(res.body, { success: true, duplicate: false })
      assert.deepEqual([w.inserts.length, w.acks.length, w.admins.length], [1, 1, 1])
    })
  })

  await check('route: one address gets at most two acknowledgements; applications are still saved and keyed by hash', async () => {
    await withRate({}, async (rate) => {
      const sent = []
      for (let i = 1; i <= 3; i += 1) {
        const { w } = await postWith(rate, { 'x-vercel-forwarded-for': `198.51.100.${i}` })
        sent.push([w.inserts.length, w.acks.length, w.admins.length])
      }
      assert.deepEqual(sent, [[1, 1, 1], [1, 1, 1], [1, 0, 1]])
      assert.ok(!rate.keys.join(' ').includes('@'), 'no email address in a Redis key')
    })
  })

  await check('other public forms: the shared helper behaves exactly as before', async () => {
    for (const options of [{ configured: false }, { mode: 'throw' }, { mode: 'timeout' }]) {
      await withRate(options, async ({ mod }) => assert.equal((await mod.checkRateLimit('contact', REAL)).ok, true))
    }
    await withRate({}, ({ mod }) => assert.equal(mod.getClientIp(request({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' })), '1.2.3.4'))
    for (const route of ['contact', 'growth-review-request', 'bfcm-checklist-request', 'growth-assessment', 'onboarding', 'subscribe']) {
      const source = read(`src/app/api/${route}/route.ts`)
      assert.match(source, /checkRateLimit\(/, route)
      assert.ok(!/checkRateLimitStrict|getTrustedClientIp/.test(source), route)
    }
  })

  /* ── Safeguards ── */

  await check('admin inbox: an applicant address cannot add mailto fields', () => {
    const { mailtoHref } = makeLoader()('src/lib/admin/inquiries.ts')
    assert.equal(mailtoHref('owner@example.com'), 'mailto:owner@example.com')
    assert.equal(mailtoHref('owner+shop@example.com', 'Hi & bye'), 'mailto:owner%2Bshop@example.com?subject=Hi%20%26%20bye')
    assert.equal(mailtoHref('x?bcc=a@b.com'), 'mailto:x%3Fbcc%3Da@b.com')
    for (const bad of ['a@b.com?bcc=c', 'a@b.com&cc=d', 'a,b@c.com', 'a@b.com;c', 'two@at@signs', '', null]) assert.equal(mailtoHref(bad), undefined, String(bad))
  })

  await check('admin notification: applicant links are disabled and no reply is invited', () => {
    const admin = makeLoader()('src/lib/emails/admin-contact-notification.ts')
    assert.equal(admin.defangLinks('see https://evil.example.com/x and www.bad.io'), 'see https[:]//evil[.]example[.]com/x and www[.]bad[.]io')
    const base = { fullName: 'visit evil.com', email: 'owner@example.com', phone: null, company: 'bad.io', website: 'https://example.com/', service: null, message: 'go to http://phish.example/login', isConsultation: false, submissionId: 'row-1' }
    const growth = admin.renderAdminContactNotification({ ...base, growthSupport: { source: null, submittedAt: 'now', challenge: 'Not sure yet', areas: 'Creative & UGC', timing: 'Flexible', budget: '$75–$149 USD' } })
    for (const live of ['evil.com', 'bad.io', 'http://phish', 'https://example.com']) assert.ok(!(growth.subject + growth.text).includes(live), live)
    assert.ok(!/Reply to this email/.test(growth.html + growth.text))
    const other = admin.renderAdminContactNotification(base)
    assert.match(other.html, /Reply to this email or write to/)
    assert.match(other.text, /Reply to this email or write to/)
  })

  console.log(`growth-support: ${count} checks passed`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
