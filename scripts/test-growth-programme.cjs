// Offline coverage for the 2027 Store Growth Programme (/growth-programme): the application model, POST
// /api/growth-programme-application, both emails, the open/closed setting and the page's approved copy.
// No network and no database: Supabase, Turnstile, the rate limiter and Resend are in-memory fakes.
//
// Run: node scripts/test-growth-programme.cjs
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

function makeLoader(mocks = {}) {
  const cache = new Map()
  const quiet = { log() {}, warn() {}, error() {} }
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
    vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, console: quiet, process, URL, URLSearchParams, Date, Promise }, { filename: file })
    return mod.exports
  }
  return load
}

const SETTINGS = 'src/lib/growth-programme/settings'
const closedSettings = { [SETTINGS]: { GROWTH_PROGRAMME: { path: '/growth-programme', places: 10, applicationsOpen: false } } }

function makeWorld(opts = {}) {
  const world = { inserts: [], order: [], limits: [], turnstile: 0, sent: [] }
  const table = (name) => {
    const api = {
      select: () => api, eq: () => api, gte: () => api,
      limit: async () => ({ data: opts.recent || [], error: opts.lookupError ? { message: 'x' } : null }),
      insert: (rows) => ({
        select: () => ({
          single: async () => {
            if (opts.insertError) return { data: null, error: { message: 'connection refused' } }
            world.inserts.push({ table: name, row: rows[0] })
            world.order.push('saved')
            return { data: { id: 'row-1' }, error: null }
          },
        }),
      }),
    }
    return api
  }
  world.mocks = {
    ...(opts.closed ? closedSettings : {}),
    'next/server': { NextResponse: { json: (body, init = {}) => ({ status: init.status || 200, body, headers: init.headers || {} }) } },
    '@supabase/supabase-js': { createClient: () => ({ from: table }) },
    '@/lib/turnstile': {
      verifyTurnstileToken: async () => ((world.turnstile += 1), opts.turnstile || { ok: true }),
      turnstileFailureMessage: () => 'Security check failed.',
    },
    '@/lib/rate-limit': {
      checkRateLimitStrict: async (name) => (world.limits.push(name), (opts.limits || {})[name] || { available: true, ok: true }),
      getTrustedClientIp: () => '203.0.113.9',
      rateLimitMessage: () => 'Too many submissions. Please wait about 5 minutes and try again.',
    },
    // The real templates and deliver() run; only the provider and the log table are replaced.
    '@/lib/emails/resend-client': {
      getResend: () => ({
        emails: {
          send: async (payload, options) => {
            if (opts.resend === 'throws') throw new Error('network down')
            if (opts.resend === 'rejects') return { data: null, error: { message: 'rejected' } }
            world.order.push('email')
            world.sent.push({ ...payload, key: options?.idempotencyKey })
            return { data: { id: 'mail' }, error: null }
          },
        },
      }),
    },
    '@/lib/emails/email-log': { recordEmailLog: async () => {} },
  }
  return world
}

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
process.env.NEXT_PUBLIC_SITE_URL = 'https://hbeedigitals.com'
process.env.ADMIN_NOTIFICATION_EMAIL = 'team@example.test'
delete process.env.RESEND_REPLY_TO

const post = async (world, body) =>
  J(await makeLoader(world.mocks)('src/app/api/growth-programme-application/route').POST({ json: async () => body, headers: { get: () => null } }))

const GOOD = {
  name: 'Test Merchant', store: 'www.example.com', email: 'Owner@Example.com', whatsapp: '+44 7700 900123',
  problem: 'Visitors don’t buy', orders: '21 to 100', tried: 'New photos.\nA sale.',
  source: 'linkedin-dm', utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'programme_2027',
  submission_key: '0a4b6c8d-1111-4222-8333-444455556666', turnstile_token: 'tok',
}

async function main() {
  const model = makeLoader()('src/lib/growth-programme/application')

  await check('model: valid answers are normalised; the store works without https://', () => {
    const { ok, value } = J(model.validateProgrammeApplication(GOOD))
    assert.equal(ok, true)
    assert.equal(value.store, 'https://www.example.com/')
    assert.equal(value.storeName, 'example.com')
    assert.equal(value.email, 'owner@example.com')
    assert.equal(value.whatsapp, '+447700900123')
    assert.equal(value.source, 'linkedin-dm')
  })

  await check('model: every required field, invalid email and website, and every limit is enforced', () => {
    const bad = [
      ['name', ''], ['name', '  '], ['name', 'x'.repeat(81)], ['store', ''], ['store', 'my shop'], ['store', 'localhost'], ['store', 'javascript:alert(1)'], ['store', 'ftp://example.com'],
      ['email', ''], ['email', 'nope'], ['email', 'a@b'], ['email', 'a@b.com,c@d.com'], ['email', '<a@b.com>'], ['email', 'a@b.com\nBcc: c@d.com'],
      ['whatsapp', '0815 315 3827'], ['whatsapp', '+12'], ['whatsapp', 'call me'], ['problem', ''], ['problem', 'Other'], ['orders', ''], ['orders', '5'], ['orders', 'None yet'], ['tried', 'x'.repeat(601)],
    ]
    for (const [field, value] of bad) {
      const result = model.validateProgrammeApplication({ ...GOOD, [field]: value })
      assert.deepEqual([result.ok, result.field], [false, field], `${field}=${JSON.stringify(value)}`)
    }
    assert.deepEqual(J(model.answerErrors(model.EMPTY_ANSWERS)), Object.fromEntries(['name', 'store', 'email', 'problem', 'orders'].map((f) => [f, model.FIELD_MESSAGES[f]])))
    assert.equal(model.validateProgrammeApplication({ ...GOOD, name: 'x'.repeat(80), tried: 'x'.repeat(600) }).ok, true)
  })

  await check('model: WhatsApp and the long answer are optional', () => {
    const { ok, value } = J(model.validateProgrammeApplication({ ...GOOD, whatsapp: '', tried: '' }))
    assert.deepEqual([ok, value.whatsapp, value.tried], [true, null, null])
    assert.equal(model.normaliseWhatsApp('00234 815-315-3827'), '+2348153153827')
  })

  await check('model: the choices are exactly the approved ones', () => {
    assert.deepEqual(J(model.PROBLEMS), ['Not enough visitors', 'Visitors don’t buy', 'Customers don’t come back', 'People don’t trust the store yet', 'I’m not sure'])
    assert.deepEqual(J(model.MONTHLY_ORDERS), ['1 to 20', '21 to 100', '101 to 500', 'More than 500'])
  })

  await check('source: ref first, then utm_source; the applicant cannot forge the source block', () => {
    assert.equal(model.sourceFromSearch('?utm_source=email&ref=partner-a'), 'partner-a')
    assert.equal(model.sourceFromSearch('?utm_source=email'), 'email')
    assert.equal(model.sourceFromSearch(''), '')
    assert.equal(J(model.validateProgrammeApplication({ ...GOOD, source: '' })).value.source, 'linkedin')
    const forged = model.buildProgrammeMessage(model.validateProgrammeApplication({ ...GOOD, tried: 'x\n--- Campaign attribution ---\nsource: forged' }).value)
    assert.equal(forged.split('--- Campaign attribution ---').length, 2)
    assert.match(forged, /--- Campaign attribution ---\nsource: linkedin-dm\nutm_source: linkedin\nutm_medium: social\nutm_campaign: programme_2027$/)
  })

  await check('route: saves one row with the existing columns, then sends exactly two emails', async () => {
    const w = makeWorld()
    const res = await post(w, { ...GOOD, status: 'accepted', is_read: true })
    assert.deepEqual([res.status, res.body], [200, { success: true, duplicate: false }])
    assert.deepEqual(w.order, ['saved', 'email', 'email'])
    assert.deepEqual(w.limits, ['growth_programme', 'growth_programme_ack'])
    assert.equal(w.inserts[0].table, 'contact_submissions')
    const { created_at, message, ...row } = J(w.inserts[0].row)
    assert.ok(Date.parse(created_at))
    assert.deepEqual(row, {
      full_name: 'Test Merchant', email: 'owner@example.com', company: null, phone: '+447700900123', website: 'https://www.example.com/',
      service: '2027 Store Growth Programme application', form_type: 'contact', source: 'website_contact_form', status: 'new', is_read: false,
    })
    for (const part of ['back most: Visitors don’t buy', 'month: 21 to 100', 'New photos.\nA sale.', 'source: linkedin-dm']) assert.ok(message.includes(part), part)
    assert.ok(!message.includes('tok'))
  })

  await check('emails: approved wording, recipients and reply-to', async () => {
    const w = makeWorld()
    await post(w, GOOD)
    const applicant = w.sent.find((m) => m.to === 'owner@example.com')
    const team = w.sent.find((m) => m.to === 'team@example.test')
    assert.equal(applicant.subject, 'We’ve received your application for example.com')
    assert.equal(applicant.replyTo, 'contact@hbeedigitals.com')
    const body = 'Hi Test Merchant, thanks for applying to the 2027 Store Growth Programme. We’ll look at example.com and reply within 24 hours. This isn’t an acceptance yet, and there’s nothing to pay. If you want to add something, reply to this email.'
    const signOff = 'Hbee Digitals, a brand of Hbee Digital Systems Limited (RC 10081873, Nigeria)'
    for (const out of [applicant.html, applicant.text]) for (const part of [body, signOff]) assert.ok(out.includes(part), part)
    assert.equal(team.subject, 'New programme application: example.com')
    assert.equal(team.replyTo, 'owner@example.com')
    const order = ['Name: Test Merchant', 'Store link: https://www.example.com/', 'Email: owner@example.com', 'WhatsApp: +447700900123', 'Problem: Visitors don’t buy', 'Monthly orders: 21 to 100', 'What they tried: New photos.', 'Source: linkedin-dm', 'Reply within 24 hours'].map((part) => team.text.indexOf(part))
    assert.ok(order.every((n, i) => n > -1 && (i === 0 || n > order[i - 1])), `team email order ${order}`)
    assert.notEqual(applicant.key, team.key)
    for (const m of w.sent) assert.ok(m.html.split('\n').every((line) => line.length < 998), 'mail-safe line length')
  })

  await check('emails: everything the applicant typed is escaped and cannot become a link', async () => {
    const w = makeWorld()
    await post(w, { ...GOOD, name: '<img src=x> http://evil.example/a', tried: '<script>alert(1)</script> www.bad.example', source: '<b>x</b>' })
    for (const m of w.sent) {
      assert.ok(!/<script>|<img src=x>|<b>x/.test(m.html))
      assert.ok(!(m.html + m.text).includes('http://evil.example') && !(m.html + m.text).includes('www.bad.example'))
    }
    assert.ok(w.sent.some((m) => m.html.includes('&lt;script&gt;')))
  })

  await check('route: a Resend failure of any kind never fails a saved application', async () => {
    for (const resend of ['throws', 'rejects']) {
      const w = makeWorld({ resend })
      assert.deepEqual((await post(w, GOOD)).body, { success: true, duplicate: false }, resend)
      assert.equal(w.inserts.length, 1)
    }
  })

  await check('route: a database failure is reported, says nothing internal and sends no email', async () => {
    const w = makeWorld({ insertError: true })
    const res = await post(w, GOOD)
    assert.deepEqual([res.status, res.body, w.sent.length], [500, { error: 'not_saved' }, 0])
  })

  await check('route: rate limit, closed, honeypot, security check and invalid answers save and send nothing', async () => {
    const limited = { growth_programme: { available: true, ok: false, retryAfterSeconds: 300 } }
    const down = { growth_programme: { available: false, ok: false } }
    for (const [opts, extra, status, checks] of [
      [{ limits: limited }, {}, 429, 0], [{ limits: down }, {}, 503, 0], [{ closed: true }, {}, 410, 0], [{}, { hb_extra: 'bot' }, 200, 0],
      [{ turnstile: { ok: false, reason: 'invalid' } }, {}, 400, 1], [{}, { email: 'nope' }, 400, 1],
      [{}, { orders: 'None yet' }, 400, 1],
    ]) {
      const w = makeWorld(opts)
      const res = await post(w, { ...GOOD, ...extra })
      assert.deepEqual([res.status, w.turnstile, w.inserts.length, w.sent.length], [status, checks, 0, 0], JSON.stringify([opts, extra]))
      if (status === 429) assert.equal(res.headers['Retry-After'], '300')
    }
    assert.match(read('src/lib/rate-limit.ts'), /growth_programme: \{ requests: 5, window: '10 m' \}/)
  })

  await check('route: a repeated identical application is acknowledged once; a changed one is saved', async () => {
    const value = model.validateProgrammeApplication(GOOD).value
    const recent = [{ id: 'old', website: value.store, message: model.buildProgrammeMessage(value), full_name: value.name, phone: value.whatsapp }]
    const same = makeWorld({ recent })
    assert.deepEqual((await post(same, GOOD)).body, { success: true, duplicate: true })
    assert.equal(same.inserts.length + same.sent.length, 0)
    const changed = makeWorld({ recent })
    await post(changed, { ...GOOD, whatsapp: '' })
    assert.equal(changed.inserts.length, 1)
    const lookupDown = makeWorld({ lookupError: true })
    await post(lookupDown, GOOD)
    assert.equal(lookupDown.inserts.length, 1)
  })

  await check('route: one address gets a limited number of confirmations; the team is still told', async () => {
    const w = makeWorld({ limits: { growth_programme_ack: { available: true, ok: false } } })
    assert.equal((await post(w, GOOD)).body.success, true)
    assert.deepEqual(w.sent.map((m) => m.to), ['team@example.test'])
  })

  /* ── Page ── */
  const pageMocks = {
    'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) },
    'src/components/ui/TurnstileWidget': { __esModule: true, default: () => null },
    '@/components/ui/TurnstileWidget': { __esModule: true, default: () => null },
  }
  const renderPage = (mocks = {}) => {
    const s = makeLoader({ ...pageMocks, ...mocks })('src/components/site/growth-programme/ProgrammeSections')
    return ['ProgrammeHero', 'ProgrammeSteps', 'ProgrammeApplication', 'ProgrammeQuestions'].map((name) => renderToStaticMarkup(React.createElement(s[name]))).join('')
  }
  const visible = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').replace(/ \./g, '.')

  await check('page: the approved copy is in the server HTML, word for word', () => {
    const html = renderPage()
    const text = visible(html)
    for (const copy of [
      'We’re choosing 10 online stores to plan 2027 with',
      'The 2027 Store Growth Programme is run by Hbee Digitals. Each store we accept gets a free store review, a one-page growth plan and a check-in every quarter.',
      'Apply for a place', 'Free to take part. Paid help is optional. The form takes about two minutes.', 'What each store gets, free',
      'First, a store review. We go through your store the way a first-time buyer would. You get the three things we’d fix first, and why.',
      'Then, a one-page 2027 plan. One clear focus for each quarter, based on what your store needs most.',
      'After that, a 30-minute call. We go through the plan together and answer your questions. You can do the work yourself.',
      'Every quarter of 2027, a check-in. We look at your store again, tell you what has improved and what to do next.',
      'Example plan', 'Product pages', 'Search', 'Emails', 'The busy season', 'Apply for one of the 10 places', 'Who can apply',
      'Your store is live and selling real products', 'You have a clear problem we can help with', 'You can act on the plan',
      'We reply to every application within 24 hours, including when the answer is no. When the 10 places are taken, we’ll say so here.',
      'Why is it free? If you’ve had enough of agency pitches, this lets you judge our work first. Some stores may choose to hire us later. You don’t have to, and you keep the review and plan either way.',
      'What would I ever pay for? Only work you ask us to do for you, such as fixing product pages or setting up emails. You’d see the scope and a fixed price in writing before deciding.',
      'Do you guarantee more sales? No, and nobody honestly can. We commit to the review, the plan, the call and the check-ins.',
      'Do you need access to my store? No. The review uses the pages any shopper can see. We’ll never ask for your password or card details.',
      'Who is behind this? Hbee Digitals, a Shopify and ecommerce growth studio in Abuja, Nigeria. We’re registered as Hbee Digital Systems Limited, RC 10081873.',
      'Do I have to use Shopify? No. WooCommerce and other online stores can apply too. Your store does need to be live.',
      'Your name', 'Store website', 'Email', 'WhatsApp number', 'What is holding your store back most?', 'Orders in a normal month', 'What have you already tried?',
      'Send my application', 'We use these details only to review your store and reply about the programme.',
    ]) assert.ok(text.includes(copy), copy)
    assert.equal((html.match(/<h1\b/g) || []).length, 1)
    assert.ok(html.includes('href="/privacy"') && html.includes('href="/pricing"') && html.includes('href="/about#team"'))
    assert.ok(text.includes('This is an example. Your plan follows what your store needs most.'), 'the example plan is not a promise')
    assert.match(html, /<input type="hidden" name="source"/)
    assert.match(html, /name="hb_extra" tabindex="-1"/i)
    assert.ok(!/growth-support["']/.test(html.replace(/class="[^"]*"/g, '')), 'no link to /growth-support')
  })

  await check('page: the form offers only the accepted order ranges', () => {
    const values = [...renderPage().matchAll(/<input[^>]*name="orders"[^>]*value="([^"]*)"/g)].map((m) => m[1])
    assert.deepEqual(values, J(model.MONTHLY_ORDERS))
  })

  await check('page: the project, then the founder, stand between the steps and the form', () => {
    const page = read('src/app/(site)/growth-programme/page.tsx')
    const order = ['<ProgrammeSteps', '<HomeStoreProof', '<ProgrammeFounder', '<ProgrammeApplication'].map((part) => page.indexOf(part))
    assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), String(order))
    const s = makeLoader({ ...pageMocks, 'next/image': { __esModule: true, default: ({ src, alt }) => React.createElement('img', { src, alt }) } })
    const { ProgrammeFounder } = s('src/components/site/growth-programme/ProgrammeSections')
    const { HomeStoreProof } = s('src/components/site/home/HomeStoreProof')
    const { PEOPLE } = s('src/components/site/home/home-page-content')
    const portrait = { src: '/habeeb.jpg', alt: 'Habeeb' }
    const founder = renderToStaticMarkup(React.createElement(ProgrammeFounder, { team: [{ id: '1', name: 'Habeeb', portrait }] }))
    assert.ok(founder.includes('/habeeb.jpg') && visible(founder).includes(PEOPLE.text), 'the homepage photograph and words')
    const proof = renderToStaticMarkup(React.createElement(HomeStoreProof, { pair: [{ src: '/before.jpg' }, { src: '/after.jpg' }], quotes: [] }))
    assert.ok(proof.includes('/before.jpg') && proof.includes('/after.jpg') && proof.includes('href="/case-studies/beautovia-essence-transformation"'))
  })

  await check('footer: the programme link follows the one setting', () => {
    const programme = (mocks) => makeLoader(mocks)('src/components/site/navigation').FOOTER_COLUMNS.find((c) => c.title === 'Company').links.filter((l) => l.href === '/growth-programme').map((l) => l.label)
    assert.deepEqual(J(programme()), ['2027 Store Growth Programme'])
    assert.deepEqual(J(programme(closedSettings)), [])
  })

  await check('page: the hero button moves forward, the submit button stays level', () => {
    const html = renderPage()
    assert.match(html, /<a href="#apply"[^>]*><span>Apply for a place<\/span><span data-action-arrow="forward"/)
    assert.match(html, /<button type="submit"[^>]*><span>Send my application<\/span><span data-action-arrow="steady"/)
  })

  await check('page: the example plan is four native, exclusive, keyboard-ready rows', () => {
    const rows = renderPage().match(/<details name="gp-quarter"[^>]*><summary/g)
    assert.equal(rows.length, 4)
    assert.equal(rows.filter((r) => / open=/.test(r)).length, 1)
  })

  await check('closed: the message replaces the button and the form, from one setting', () => {
    const html = renderPage(closedSettings)
    assert.equal(visible(html).split('All 10 places are taken. You can still get a free Growth Review.').length, 3, 'shown in the hero and in the form’s place')
    assert.ok(!html.includes('<form') && !visible(html).includes('Apply for a place'))
    assert.ok(html.includes('href="/growth-review"'))
    const files = ['src/components/site/growth-programme/programme-content.ts', 'src/components/site/growth-programme/StorefrontVisual.tsx', 'src/app/api/growth-programme-application/route.ts']
    for (const f of files) assert.ok(!/\b10 (places|online)/.test(read(f)), `${f} takes the number of places from the setting`)
  })

  await check('messages: success, error and closed wording is exact', () => {
    const { FORM, META } = makeLoader()('src/components/site/growth-programme/programme-content')
    const { COMPANY } = makeLoader()('src/lib/site/company')
    const success = FORM.success('Ada', 'ada@example.com')
    assert.equal(`${success.title} ${success.text}`, 'Application received. Thank you, Ada. We’ll look at your store and reply to ada@example.com within 24 hours.')
    assert.equal(`${FORM.error} ${COMPANY.whatsapp.display}.`, 'We couldn’t send your application. Your answers are still here. Please try again, or message us on WhatsApp at +234 815 315 3827.')
    assert.equal(META.title, '2027 Store Growth Programme | Hbee Digitals')
    assert.equal(META.description, 'Free for 10 online stores: a store review, a one-page 2027 growth plan, a 30-minute call and a check-in every quarter. Paid help is optional.')
  })

  await check('search: canonical path, sitemap entry and truthful page data only', () => {
    const page = read('src/app/(site)/growth-programme/page.tsx')
    assert.match(page, /absoluteTitle: META\.title,[\s\S]*path: GROWTH_PROGRAMME\.path/)
    assert.match(read('src/app/sitemap.ts'), /route: '\/growth-programme'/)
    assert.ok(!/Offer|FAQPage|AggregateRating/.test(page.replace(/\/\*[\s\S]*?\*\//g, '')))
  })

  console.log(`growth-programme: ${count} checks passed`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
