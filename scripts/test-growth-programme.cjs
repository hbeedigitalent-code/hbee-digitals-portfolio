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
            if (opts.missingColumn && 'application_answers' in rows[0]) return { data: null, error: { code: opts.missingColumn, message: 'column not found' } }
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
  store: 'www.example.com', shop: 'Example Shop', shopify: 'Yes', firstOrder: 'Yes', sales: '$1,000 to $5,000', frequency: 'Most weeks',
  visitors: '2,000 to 10,000', sources: ['Paid ads', 'Google'], problem: 'Visitors don’t buy', tried: ['Ads', 'Discounts'], readiness: 'Yes, soon',
  name: 'Test Merchant', email: 'Owner@Example.com', contact: 'WhatsApp', phone: '+44 7700 900123', goal: 'Double our\nrepeat orders.',
  source: 'linkedin-dm', utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'programme_2027',
  submission_key: '0a4b6c8d-1111-4222-8333-444455556666', turnstile_token: 'tok',
}
const STORED = {
  form: 'growth-programme-2027', version: 1, store_name: 'Example Shop', runs_on_shopify: true, first_order: 'Yes', monthly_sales: '$1,000 to $5,000',
  order_frequency: 'Most weeks', monthly_visitors: '2,000 to 10,000', traffic_sources: ['Paid ads', 'Google'], biggest_problem: 'Visitors don’t buy',
  already_tried: ['Ads', 'Discounts'], readiness: 'Yes, soon', contact_method: 'WhatsApp', goal_2027: 'Double our\nrepeat orders.', source: 'linkedin-dm',
}

async function main() {
  const model = makeLoader()('src/lib/growth-programme/application')

  await check('model: valid answers are normalised; the store works without https://', () => {
    const { ok, value } = J(model.validateProgrammeApplication(GOOD))
    assert.equal(ok, true)
    assert.equal(value.store, 'https://www.example.com/')
    assert.equal(value.storeName, 'example.com')
    assert.equal(value.email, 'owner@example.com')
    assert.equal(value.phone, '+447700900123')
    assert.deepEqual(value.answers, STORED)
  })

  await check('model: every question is checked, and unexpected values are refused', () => {
    const bad = [
      ['store', ''], ['store', 'my shop'], ['store', 'localhost'], ['store', 'javascript:alert(1)'], ['store', 'ftp://example.com'], ['shop', 'x'.repeat(81)], ['shopify', ''], ['shopify', 'No'], ['shopify', true],
      ['firstOrder', ''], ['firstOrder', 'None yet'], ['sales', ''], ['sales', 'Nothing yet'], ['frequency', ''], ['frequency', 'None yet'], ['frequency', 'Not yet'], ['visitors', ''], ['visitors', '900'],
      ['sources', []], ['sources', 'Google'], ['sources', ['Bing']], ['sources', ['Google', 'Google']], ['sources', ['Google', 'I don’t know']], ['sources', undefined], ['problem', 'Other'], ['tried', []], ['tried', ['Ads', 'Nothing yet']], ['tried', [{}]],
      ['readiness', ''], ['readiness', 'Maybe'], ['name', '  '], ['name', 'x'.repeat(81)], ['email', ''], ['email', 'nope'], ['email', 'a@b'], ['email', 'a@b.com,c@d.com'], ['email', '<a@b.com>'], ['email', 'a@b.com\nBcc: c@d.com'],
      ['contact', ''], ['contact', 'Pigeon'], ['phone', ''], ['phone', '0815 315 3827'], ['phone', '+12'], ['phone', 'call me'], ['goal', 'x'.repeat(401)],
    ]
    for (const [field, value] of bad) {
      const result = model.validateProgrammeApplication({ ...GOOD, [field]: value })
      assert.deepEqual([result.ok, result.field], [false, field], `${field}=${JSON.stringify(value)}`)
    }
    assert.equal(model.validateProgrammeApplication({ ...GOOD, shop: '', goal: '' }).ok, true, 'the two optional answers')
    assert.equal(model.normalisePhone('00234 815-315-3827'), '+2348153153827')
  })

  await check('model: questions that do not apply are not asked, needed or stored', () => {
    const early = J(model.validateProgrammeApplication({ ...GOOD, firstOrder: 'Not yet', sales: '', frequency: 'Every day', contact: 'Email', phone: 'junk' }))
    assert.equal(early.ok, true)
    assert.deepEqual([early.value.answers.first_order, early.value.answers.monthly_sales, early.value.answers.order_frequency, early.value.phone], ['Not yet', null, null, null])
    for (const contact of ['WhatsApp', 'Phone']) assert.equal(model.validateProgrammeApplication({ ...GOOD, contact, phone: '' }).field, 'phone')
  })

  await check('model: five steps in the approved order; "Not yet" belongs to the first order only', () => {
    assert.deepEqual(J(model.STEPS.map((s) => s.title)), ['Your store', 'Your sales', 'Your visitors', 'Your challenge', 'You'])
    assert.deepEqual(J(model.FIELD_ORDER).sort(), Object.keys(model.EMPTY_ANSWERS).sort(), 'every question is on a step')
    assert.deepEqual(J(model.FIRST_ORDER), ['Yes', 'Not yet'])
    assert.deepEqual(J(model.FREQUENCY), ['Every day', 'Most weeks', 'Now and then'])
    assert.deepEqual(J(model.answerErrors(model.EMPTY_ANSWERS, model.STEPS[0].fields)), { store: model.FIELD_MESSAGES.store, shopify: model.FIELD_MESSAGES.shopify })
    assert.deepEqual(J(model.toggleChoice(['Google', 'Email'], 'I don’t know')), ['I don’t know'])
    assert.deepEqual(J(model.toggleChoice(['I don’t know'], 'Google')), ['Google'])
    assert.deepEqual(J(model.toggleChoice(['Google', 'Email'], 'Google')), ['Email'])
  })

  await check('admin: stored answers become titled groups; other forms, old applications and damaged data fall back to the message', () => {
    const sections = J(model.answerSections(STORED))
    const all = sections.flatMap((s) => s.rows.map((r) => `${r.label}: ${r.value}`))
    for (const row of ['Store name: Example Shop', 'Runs on Shopify: Yes, confirmed', 'First order: Yes', 'Monthly sales: $1,000 to $5,000', 'How often orders come in: Most weeks', 'Monthly visitors: 2,000 to 10,000', 'Where they come from: Paid ads, Google', 'Biggest problem: Visitors don’t buy', 'Already tried: Ads, Discounts', 'Could invest in fixes: Yes, soon', 'Best way to reach them: WhatsApp', 'A great 2027 would be: Double our\nrepeat orders.']) assert.ok(all.includes(row), row)
    for (const other of [undefined, null, '', 'text', [], {}, { form: 'x' }]) assert.equal(model.answerSections(other), null)
    assert.ok(model.answerSections({ form: 'growth-programme-2027', traffic_sources: [1, {}] }).length === 5, 'damaged data never throws')
    const admin = read('src/app/admin/inquiries/page.tsx')
    assert.ok(admin.includes('answerSections(selected?.application_answers)') && admin.includes('{selected.message}'))
  })

  await check('database: one optional column, no change to rows, access or other columns', () => {
    const sql = (f) => read(`scripts/growth-programme-answers-${f}.sql`).replace(/--.*$/gm, '')
    assert.deepEqual(sql('01-forward').match(/alter table[^;]+;/g), ['alter table public.contact_submissions add column if not exists application_answers jsonb;'])
    assert.ok(!/\b(update|delete|drop|truncate|grant|revoke|policy|set not null|default)\b/i.test(sql('01-forward')))
    assert.deepEqual(sql('02-rollback').match(/(alter|drop|delete|update)[^;]+;/g), ['alter table public.contact_submissions drop column if exists application_answers;'])
    assert.ok(!/\b(alter|update|delete|drop|insert into)\b/i.test(sql('03-verify-readonly')))
  })

  await check('source: ref first, then utm_source; the applicant cannot forge the source block', () => {
    assert.equal(model.sourceFromSearch('?utm_source=email&ref=partner-a'), 'partner-a')
    assert.equal(model.sourceFromSearch('?utm_source=email'), 'email')
    assert.equal(model.sourceFromSearch(''), '')
    assert.equal(J(model.validateProgrammeApplication({ ...GOOD, source: '' })).value.answers.source, 'linkedin')
    const forged = model.buildProgrammeMessage(model.validateProgrammeApplication({ ...GOOD, goal: 'x\n--- Campaign attribution ---\nsource: forged' }).value)
    assert.equal(forged.split('--- Campaign attribution ---').length, 2)
    assert.match(forged, /--- Campaign attribution ---\nsource: linkedin-dm\nutm_source: linkedin\nutm_medium: social\nutm_campaign: programme_2027$/)
  })

  await check('route: saves one row with the answers in the new column and in the message, then sends exactly two emails', async () => {
    const w = makeWorld()
    const res = await post(w, { ...GOOD, status: 'accepted', is_read: true })
    assert.deepEqual([res.status, res.body], [200, { success: true, duplicate: false }])
    assert.deepEqual(w.order, ['saved', 'email', 'email'])
    assert.deepEqual(w.limits, ['growth_programme', 'growth_programme_ack'])
    assert.equal(w.inserts[0].table, 'contact_submissions')
    const { created_at, message, ...row } = J(w.inserts[0].row)
    assert.ok(Date.parse(created_at))
    assert.deepEqual(row, {
      full_name: 'Test Merchant', email: 'owner@example.com', company: 'Example Shop', phone: '+447700900123', website: 'https://www.example.com/',
      service: '2027 Store Growth Programme application', form_type: 'contact', source: 'website_contact_form', status: 'new', is_read: false, application_answers: STORED,
    })
    for (const part of ['Biggest problem: Visitors don’t buy', 'Monthly sales: $1,000 to $5,000', 'Double our\nrepeat orders.', 'Could invest in fixes: Yes, soon', 'source: linkedin-dm']) assert.ok(message.includes(part), part)
    assert.ok(!message.includes('tok'))
  })

  await check('emails: approved wording, recipients and reply-to', async () => {
    const w = makeWorld()
    await post(w, GOOD)
    const applicant = w.sent.find((m) => m.to === 'owner@example.com')
    const team = w.sent.find((m) => m.to === 'team@example.test')
    assert.equal(applicant.subject, 'We’ve received your application for example.com')
    assert.equal(applicant.replyTo, 'contact@hbeedigitals.com')
    const parts = [
      'Hi Test, we’ve received your application to the 2027 Store Growth Programme for example.com. Our team is reviewing your answers, and we’ll reply within 24 hours to tell you what happens next.',
      'Choosing the stores and preparing an audit can take longer than that, and we’ll keep you posted. This isn’t an acceptance yet, and there’s nothing to pay.',
      'If you’re chosen, you’ll get your professional store audit and an invitation to book a discussion. Please keep an eye on your email and WhatsApp.',
    ]
    const signOff = 'Hbee Digitals, a brand of Hbee Digital Systems Limited (RC 10081873, Nigeria)'
    for (const out of [applicant.html, applicant.text]) for (const part of [...parts, signOff]) assert.ok(out.includes(part), part)
    assert.equal(team.subject, 'New programme application: example.com')
    assert.equal(team.replyTo, 'owner@example.com')
    const order = ['Name: Test Merchant', 'Store link: https://www.example.com/', 'Email: owner@example.com', 'Phone or WhatsApp: +447700900123', 'Store name: Example Shop', 'First order: Yes', 'Monthly sales: $1,000 to $5,000', 'How often orders come in: Most weeks', 'Monthly visitors: 2,000 to 10,000', 'Where they come from: Paid ads, Google', 'Biggest problem: Visitors don’t buy', 'Already tried: Ads, Discounts', 'Could invest in fixes: Yes, soon', 'A great 2027 would be: Double our', 'Source: linkedin-dm', 'Reply within 24 hours'].map((part) => team.text.lastIndexOf(part))
    assert.ok(order.every((n, i) => n > -1 && (i === 0 || n > order[i - 1])), `team email order ${order}`)
    assert.notEqual(applicant.key, team.key)
    for (const m of w.sent) assert.ok(m.html.split('\n').every((line) => line.length < 998), 'mail-safe line length')
  })

  await check('emails: everything the applicant typed is escaped and cannot become a link', async () => {
    const w = makeWorld()
    await post(w, { ...GOOD, name: '<img src=x>http://evil.example/a', goal: '<script>alert(1)</script> www.bad.example', source: '<b>x</b>' })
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
      [{}, { frequency: 'None yet' }, 400, 1], [{}, { shopify: '' }, 400, 1],
    ]) {
      const w = makeWorld(opts)
      const res = await post(w, { ...GOOD, ...extra })
      assert.deepEqual([res.status, w.turnstile, w.inserts.length, w.sent.length], [status, checks, 0, 0], JSON.stringify([opts, extra]))
      if (status === 429) assert.equal(res.headers['Retry-After'], '300')
    }
    assert.match(read('src/lib/rate-limit.ts'), /growth_programme: \{ requests: 5, window: '10 m' \}/)
  })

  await check('route: without the new column the application is still saved, with every answer in the message', async () => {
    for (const missingColumn of ['PGRST204', '42703']) {
      const w = makeWorld({ missingColumn })
      assert.deepEqual((await post(w, GOOD)).body, { success: true, duplicate: false })
      assert.equal(w.inserts.length, 1)
      assert.ok(!('application_answers' in w.inserts[0].row) && w.inserts[0].row.message.includes('Where they come from: Paid ads, Google'))
    }
  })

  await check('route: a page opened before this form is asked to refresh', async () => {
    const w = makeWorld()
    const res = await post(w, { name: 'A', store: 'a.com', email: 'a@b.com', problem: 'Visitors don’t buy', orders: '1 to 20', tried: '' })
    assert.deepEqual([res.status, res.body.error, w.inserts.length], [400, 'outdated_form', 0])
    assert.match(res.body.detail, /refresh this page/)
  })

  await check('route: a repeated identical application is acknowledged once; a changed one is saved', async () => {
    const value = model.validateProgrammeApplication(GOOD).value
    const recent = [{ id: 'old', website: value.store, message: model.buildProgrammeMessage(value), full_name: value.name, phone: value.phone }]
    const same = makeWorld({ recent })
    assert.deepEqual((await post(same, GOOD)).body, { success: true, duplicate: true })
    assert.equal(same.inserts.length + same.sent.length, 0)
    const changed = makeWorld({ recent })
    await post(changed, { ...GOOD, readiness: 'Not in 2027' })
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
    'next/image': { __esModule: true, default: ({ src, alt }) => React.createElement('img', { src, alt }) },
  }
  const PAIR = [{ src: '/before.jpg' }, { src: '/after.jpg' }]
  const PEOPLE = [{ id: '1', name: 'Habeeb Ismaila', role: 'Founder & CEO', portrait: { src: '/habeeb.jpg', alt: 'Portrait of Habeeb Ismaila' } }, { id: '2', name: 'Samuel Joseph', role: 'Digital Marketing Strategist' }]
  const SECTIONS = ['ProgrammeHero', 'ProgrammeStory', 'ProgrammeCheck', 'ProgrammeTraffic', 'ProgrammeGet', 'ProgrammeCost', 'ProgrammeProject', 'ProgrammeTeam', 'ProgrammeApplication', 'ProgrammeQuestions', 'ProgrammeClosing', 'ProgrammeStickyApply']
  const renderPage = (mocks = {}) => {
    const s = makeLoader({ ...pageMocks, ...mocks })('src/components/site/growth-programme/ProgrammeSections')
    return SECTIONS.map((name) => renderToStaticMarkup(React.createElement(s[name], { pair: PAIR, team: PEOPLE }))).join('')
  }
  const visible = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').replace(/ \./g, '.')

  await check('page: the approved copy is in the server HTML, word for word', () => {
    const html = renderPage()
    const text = visible(html)
    for (const copy of [
      'The 2027 Store Growth Programme', 'People are visiting your store. Why aren’t more of them buying?',
      'Our team finds the point where buyers give up, shows you why, and plans 2027 with you. We’re choosing ten Shopify stores.',
      'Applying is free. Paid work starts only if you ask for it.', 'She opens a product she likes', 'An example visit, not real customer data',
      'She wanted the backpack. You paid to bring her here. She had one question, and your store didn’t answer it.', '“I’ll come back later.” She didn’t.',
      'Open your store like a stranger See what she saw. Look at your best product on your phone. Can you answer these in ten seconds?', 'Why this one, and not a cheaper one?',
      'Be honest. Nobody else sees this. Every “no” gives a ready buyer a reason to wait.',
      'More traffic won’t fix a store that loses buyers. Now imagine paying to send more people like her to the same page.', 'Illustration, not store data',
      'What the ten stores get You know your product too well to see your store like a stranger. We don’t.',
      'We go through your store the way a buyer would and show you what’s getting in the way, with evidence.',
      'We go through what we found, what you want from 2027, and what should come first.',
      'One clear focus for each quarter, so you know what matters now and what can wait.',
      'Four times in 2027, we look at the store again and agree what changes next. Only the ten stores get this.',
      'The assessment is on us. The work is paid. See what’s holding your store back before you spend anything. If you want our help after that, we agree the scope and price first.',
      'Five short steps. No card and no store access.', 'A practical plan of what to work on each quarter',
      'Projects from $165 to $1,200, or $770 a month. We only suggest what your store needs.',
      'Same store. A better reason to buy.', 'This shows design changes only, not sales results.', 'A real team reads your application', 'Founder &amp; CEO',
      'Mostly taps. About three minutes. Our team reads every one.', 'Within 24 hours: a reply from our team with the next step.',
      'We’re registered as Hbee Digital Systems Limited, RC 10081873. You can write to us at contact@hbeedigitals.com.',
      'Are you part of Shopify? No. We’re an independent studio that works on Shopify stores.',
      'What does it cost? Applying costs nothing, and neither do the audit, discussion, plan and quarterly reviews if you’re chosen.',
      'Step-by-step fixes, and making them, are part of our paid work.',
      'Our team replies within 24 hours to tell you what happens next. The audit and the final choice of stores can take longer.',
      'Buying it doesn’t reserve a place.', 'Can you promise more sales? No, and be careful with anyone who does.',
      'Someone will open your store tonight Will they find a reason to buy, or a reason to wait?',
      'Your store Step 1 of 5', 'Your store’s web address', 'My store runs on Shopify', 'Continue',
    ]) assert.ok(text.includes(copy), copy)
    assert.equal((html.match(/<h1\b/g) || []).length, 1)
    assert.ok(html.includes('href="/pricing"') && html.includes('href="/about#team"'))
    assert.equal((text.match(/\bSample\b/g) || []).length, 4, 'every sample document says so')
    assert.ok(!/WooCommerce|online stores/i.test(text), 'the programme is for Shopify stores')
    assert.ok(!/\$75\b/.test(text), 'the $75 offer is never shown here')
    assert.match(html, /<input type="hidden" name="source"/)
    assert.match(html, /name="hb_extra" tabindex="-1"/i)
    assert.ok(!/growth-support["']/.test(html.replace(/class="[^"]*"/g, '')), 'no link to /growth-support')
  })

  await check('page: the form opens on its first step, keeps the other questions for later and shows no selection criteria', () => {
    const form = renderPage().match(/<form[\s\S]*<\/form>/)[0]
    assert.match(form, /role="progressbar"[^>]*aria-valuemax="5" aria-valuenow="1"/)
    assert.deepEqual([...form.matchAll(/ id="gp-([a-z]+)"/gi)].map((m) => m[1]), ['store', 'shop', 'shopify'])
    const src = read('src/components/site/growth-programme/ProgrammeForm.tsx')
    assert.match(src, /res\.ok && json\?\.success === true\) setSentTo/)
    assert.ok(!/score|criteria|eligib/i.test(src + read('src/lib/growth-programme/application.ts').replace(/\/\/.*$/gm, '')))
  })

  await check('page: the sections stand in the approved order; the project and the team come from their records', () => {
    const page = read('src/app/(site)/growth-programme/page.tsx')
    const order = SECTIONS.map((name) => page.indexOf(`<${name}`))
    assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), String(order))
    assert.ok(page.includes('pair={project?.beforeAfter}') && page.includes('team={about.team}'))
    const html = renderPage()
    assert.ok(html.includes('/before.jpg') && html.includes('/after.jpg') && html.includes('href="/case-studies/beautovia-essence-transformation"'))
    assert.ok(html.includes('/habeeb.jpg') && />SJ<\/span>/.test(html), 'a photograph, or initials when there is none')
    const { ProgrammeProject } = makeLoader(pageMocks)('src/components/site/growth-programme/ProgrammeSections')
    assert.equal(renderToStaticMarkup(React.createElement(ProgrammeProject, {})), '', 'no published pair, no section')
  })

  await check('page: the supplied photographs exist and are described', () => {
    const html = renderPage()
    assert.ok(html.includes('alt="A shopper looking at a phone"') && !/at home/i.test(html))
    for (const src of new Set([...html.matchAll(/src="(\/images\/[^"]+)"/g)].map((m) => m[1]))) assert.ok(fs.existsSync(path.join(root, 'public', src)), src)
  })

  await check('footer: the programme link follows the one setting', () => {
    const programme = (mocks) => makeLoader(mocks)('src/components/site/navigation').FOOTER_COLUMNS.find((c) => c.title === 'Company').links.filter((l) => l.href === '/growth-programme').map((l) => l.label)
    assert.deepEqual(J(programme()), ['2027 Store Growth Programme'])
    assert.deepEqual(J(programme(closedSettings)), [])
  })

  await check('page: the hero button moves forward, the next step moves forward', () => {
    const html = renderPage()
    assert.match(html, /<a href="#apply"[^>]*><span>Apply for one of ten places<\/span><span data-action-arrow="forward"/)
    assert.equal(html.match(/href="#apply"/g).length, 6, 'every Apply button reaches the form')
    assert.match(html, /<button type="submit"[^>]*><span>Continue<\/span><span data-action-arrow="forward"/)
  })

  await check('page: the store check and the sample documents are native, keyboard-ready choices', () => {
    const html = renderPage()
    assert.equal((html.match(/type="radio" name="gp-check-\d"/g) || []).length, 10)
    const tabs = html.match(/<input type="radio" name="gp-get"[^>]*>/g)
    assert.equal(tabs.length, 4)
    assert.equal(tabs.filter((t) => / checked=/.test(t)).length, 1)
  })

  await check('hero: four moments in order, each with its own control, and one pause/replay control', () => {
    const html = renderPage()
    const moments = [...html.matchAll(/aria-label="Moment (\d) of 4: ([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`)
    assert.deepEqual(moments, ['1 She opens a product she likes', '2 She adds it to her cart', '3 She looks for a delivery date', '4 She leaves without buying'])
    assert.match(html, /aria-label="Play the visit"/)
    assert.ok(html.includes('backpack-wide.webp') && html.includes('Left behind') === false, 'the visit starts on the product, not at its end')
    const visit = read('src/components/site/growth-programme/HeroVisit.tsx')
    for (const label of ['Pause the visit', 'Play the visit again', 'prefers-reduced-motion: reduce']) assert.ok(visit.includes(label), label)
  })

  await check('store check: every set of answers gets a fitting result, and never a fix', () => {
    const { checkResult, CHECK } = makeLoader()('src/components/site/growth-programme/programme-content')
    const result = (...a) => J(checkResult(a))
    assert.equal(result(null, null, null, null, null).title, 'Be honest. Nobody else sees this.')
    assert.deepEqual(result('Yes', null, null, null, null), { title: 'Good so far', text: 'Keep going.', doubts: [] })
    assert.equal(result('No', null, null, null, null).title, '1 reason to leave so far')
    assert.deepEqual(result('No', 'Yes', 'No', null, null).doubts, ['Someone buying for a date has to guess.', 'A new buyer isn’t sure they can trust you.'])
    assert.equal(result('Yes', 'Yes', 'Yes', 'Yes', 'No').title, '1 reason to leave')
    assert.equal(result('No', 'No', 'No', 'No', 'No').title, '5 reasons to leave')
    assert.equal(result('No', 'No', 'No', 'No', 'No').doubts.length, 5)
    assert.equal(result('Yes', 'Yes', 'Yes', 'Yes', 'Yes').title, 'Your basics are clear')
    assert.match(CHECK.note, /not an audit/)
  })

  await check('traffic: today and double, labelled as an illustration, with no figures or claims', () => {
    const { TRAFFIC } = makeLoader()('src/components/site/growth-programme/programme-content')
    const html = renderPage()
    assert.match(html, /aria-pressed="true">Today<\/button><button[^>]*aria-pressed="false">Double the ads</)
    assert.equal(TRAFFIC.note, 'Illustration, not store data')
    assert.ok(!/\d|%/.test(JSON.stringify(TRAFFIC)), 'no invented numbers')
  })

  await check('team: every record is shown once, in record order, in one list', () => {
    const list = renderPage().match(/<ul[^>]*class="people"[^>]*>[\s\S]*?<\/ul>/)[0]
    assert.deepEqual([...list.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]), PEOPLE.map((p) => p.name))
    const css = read('src/components/site/growth-programme/growth-programme.module.css')
    assert.match(css, /\n\.people \{ display: flex;[^}]*overflow-x: auto;[^}]*scroll-snap-type: x mandatory/)
  })

  await check('motion: the element that waits to be seen is never clipped itself, or it would stay hidden', () => {
    const css = read('src/components/site/growth-programme/growth-programme.module.css')
    for (const [selector] of css.matchAll(/[^{};]*\[data-revealed='false'\][^{]*(?=\{ clip-path)/g)) assert.match(selector, /\[data-revealed='false'\] > \*/)
    assert.match(css, /\.compareReveal\[data-revealed='false'\] > \* \{ clip-path/)
  })

  await check('sticky Apply bar: phones only, and it does not depend on cookie consent', () => {
    const { ProgrammeStickyApply } = makeLoader(pageMocks)('src/components/site/growth-programme/ProgrammeSections')
    assert.match(renderToStaticMarkup(React.createElement(ProgrammeStickyApply)), /href="#apply"[^>]*><span>Apply now<\/span><span data-action-arrow="forward"/)
    const css = read('src/components/site/growth-programme/growth-programme.module.css')
    assert.match(css, /@media \(min-width: 900px\) \{ \.sticky \{ display: none; \} \}/)
    assert.match(css, /env\(safe-area-inset-bottom/)
    assert.ok(!/readCookieConsent|COOKIE_CONSENT/.test(read('src/components/site/growth-programme/StickyApply.tsx')))
  })

  await check('closed: the message replaces the button and the form, from one setting', () => {
    const html = renderPage(closedSettings)
    assert.equal(visible(html).split('All 10 places are taken. You can still get a free Growth Review.').length, 3, 'shown in the hero and in the form’s place')
    assert.ok(!html.includes('<form') && !html.includes('href="#apply"'))
    assert.ok(html.includes('href="/growth-review"'))
    const files = ['src/components/site/growth-programme/programme-content.ts', 'src/components/site/growth-programme/ProgrammeSections.tsx', 'src/app/api/growth-programme-application/route.ts']
    for (const f of files) assert.ok(!/\b(10|ten) (places|online|Shopify|stores)/.test(read(f)), `${f} takes the number of places from the setting`)
  })

  await check('messages: success, error and closed wording is exact', () => {
    const { FORM, META } = makeLoader()('src/components/site/growth-programme/programme-content')
    const { COMPANY } = makeLoader()('src/lib/site/company')
    const success = FORM.success('Ada', 'email and WhatsApp')
    assert.equal([success.title, ...success.text].join(' '), 'We’ve got it, Ada. Our team is reviewing your application. We’ll reply within 24 hours to tell you what happens next. Choosing the ten stores and preparing an audit can take longer, and we’ll keep you posted. If you’re chosen, you’ll get your audit and a link to book your discussion. Please keep an eye on your email and WhatsApp.')
    assert.equal(`${FORM.error} ${COMPANY.whatsapp.display}.`, 'We couldn’t send your application. Your answers are still here. Please try again, or message us on WhatsApp at +234 815 315 3827.')
    assert.equal(META.title, '2027 Store Growth Programme | Hbee Digitals')
    assert.equal(META.description, 'We’re choosing ten Shopify stores for 2027. Selected stores get an audit, a private growth discussion, a quarterly plan and quarterly reviews. Applying is free.')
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
