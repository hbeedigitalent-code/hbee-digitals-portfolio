// Release safeguards: what campaign data can leave the site, the public policy wording, the notification panel on narrow
// screens, and the scheduled email retry. No network, no credentials.
// WHAT IT DOES NOT PROVE: that Calendly's live embed script still merges parameters as modelled here (read on
// 1 December 2026), that GitHub runs the schedule, or how the panel looks (checked separately in a browser).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { spawn, spawnSync } = require('node:child_process')
const { createLoader, root } = require('./appointments-fixtures.cjs')

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')
const load = createLoader({ env: {} })

/* ═══ Campaign labels ═══ */
const { campaignLabel } = load('src/lib/site/campaign-labels.ts')
for (const ok of ['linkedin', 'social', 'bfcm_readiness_2026', 'Black Friday', 'q4-2026.v2', '2026-12-01', 'email_newsletter', 'a'.repeat(19)])
  assert.equal(campaignLabel(ok), ok, ok)
for (const bad of ['', '   ', 'jo@example.test', 'jo%40example.test', 'https://x.test/a', 'a&b=c', 'name=x', '+2348012345678', '0801 234 5678', '080-1234-5678', '123456789',
  '3f2b9c1e-7a4d-4b8e-9c1a-2d5e6f7a8b9c', 'AKIA1234567890ABCDEFG', 'x'.repeat(40), 'x'.repeat(81), '<script>', 'zoë', '_leading', null, undefined, 42, ['linkedin']])
  assert.equal(campaignLabel(bad), null, String(bad).slice(0, 40))

/* ═══ What reaches Calendly ═══ */
const booking = load('src/lib/site/booking.ts')
const BASE = booking.CALENDLY_SCHEDULING_URL
/** The embed script's own parsing and precedence: page parameters first, then the link's. */
const parse = (search) => (search ? Object.fromEntries(search.slice(1).split('&').map((pair) => pair.split('=')).map(([k, v]) => [k, decodeURIComponent(v)])) : {})
const forwarded = ['utm_campaign', 'utm_source', 'utm_medium', 'utm_content', 'utm_term', 'salesforce_uuid']
const frameQuery = (hostSearch, labels) => {
  const link = booking.schedulingUrlWithCampaign(labels, hostSearch)
  const host = Object.fromEntries(Object.entries(parse(hostSearch)).filter(([k]) => forwarded.includes(k)))
  return { link, query: { ...host, ...parse(new URL(link).search) } }
}
assert.equal(booking.schedulingUrlWithCampaign({}, ''), BASE, 'no labels: the configured link, unchanged')
assert.equal(booking.schedulingUrlWithCampaign({}, '?email=a%40b.test&name=Jo&ref=x'), BASE, 'other page parameters are never involved')
const hostile = '?utm_source=jo%40example.test&utm_medium=%2B2348012345678&utm_campaign=ok_campaign&utm_content=https%3A%2F%2Fx.test&utm_term=jo%40example.test&salesforce_uuid=00Q123456789012&email=jo%40example.test&name=Jo+Doe'
const result = frameQuery(hostile, { utm_source: 'jo@example.test', utm_medium: '+2348012345678', utm_campaign: 'ok_campaign', utm_content: 'https://x.test' })
assert.deepEqual(result.query, { utm_source: '', utm_medium: '', utm_campaign: 'ok_campaign', utm_content: '', utm_term: '', salesforce_uuid: '' })
assert.ok(!/example|2348012|x\.test|00Q|Jo/.test(result.link + JSON.stringify(result.query)))
const clean = frameQuery('?utm_source=linkedin&utm_campaign=Black%20Friday', { utm_source: 'linkedin', utm_campaign: 'Black Friday' })
assert.deepEqual(clean.query, { utm_source: 'linkedin', utm_campaign: 'Black Friday' })
assert.ok(clean.link.startsWith(`${BASE}?`) && !clean.link.includes('+'))
assert.match(read('src/components/site/booking/CalendlyScheduler.tsx'), /schedulingUrlWithCampaign\(bookingContext\('inline_scheduler'\), window\.location\.search\)/)

/* ═══ What reaches analytics ═══ */
const analytics = load('src/lib/analytics.ts')
assert.equal(analytics.analyticsPagePath('/book-a-call', 'utm_source=linkedin&utm_content=jo%40example.test&utm_term=%2B2348012345678&name=Jo&phone=1&salesforce_uuid=x&ref=ok'), '/book-a-call?utm_source=linkedin&ref=ok')
assert.equal(analytics.analyticsPagePath('/x', 'utm_source=ok&utm_source=jo%40example.test'), '/x', 'one unsafe value removes the tag')

/* ═══ Public policy wording ═══ */
const model = load('src/lib/appointments/model.ts')
const privacy = read('src/app/(site)/privacy/page.tsx'), cookies = read('src/app/(site)/cookies/page.tsx')
for (const [name, page] of [['privacy', privacy], ['cookies', cookies]])
  assert.ok(!/enquir|authoris|anonymis|organis|personalis|cancell(ed|ation by)|behaviour|licence|favour|colour/i.test(page), `${name}: American English`)
assert.equal(model.RETENTION_MONTHS, 12)
assert.match(privacy, /for 12 months after the scheduled call date\. After that, they are deleted automatically/)
assert.match(privacy, /only for a documented reason/); assert.match(privacy, /review that reason at least once a year/); assert.ok(model.HOLD_MAX_DAYS <= 366)
assert.match(privacy, /Calendly, Google, and our email providers keep their own copies/)
assert.match(cookies, /Nothing is loaded from Calendly until/)
const forward = read('scripts/admin-appointments-01-forward.sql')
assert.match(forward, /ends_at < now\(\) - interval '12 months'/, 'the database applies the published period')
assert.match(read('src/app/api/cron/email-events/route.ts'), /purge_expired_appointments/, 'and something runs it')
assert.ok(JSON.parse(read('vercel.json')).crons.some((c) => c.path === '/api/cron/email-events'), 'daily, even without the 30-minute schedule')

/* ═══ Notification panels on narrow screens ═══ */
for (const file of ['src/components/notifications/NotificationBell.tsx', 'src/components/notifications/ClientNotificationBell.tsx']) {
  const src = read(file)
  assert.match(src, /className="fixed inset-x-3 top-\[4\.25rem\] z-50 [^"]*sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-\[22rem\]"/, file)
}

/* ═══ Scheduled email retry ═══ */
const workflow = read('.github/workflows/email-retry.yml')
const code = workflow.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n')
assert.match(code, /cron: '7,37 \* \* \* \*'/); assert.match(code, /^permissions: \{\}$/m)
assert.ok(!/\buses:|pull_request|push:/.test(code), 'no third-party action, no run on code events')
assert.match(code, /if: vars\.EMAIL_RETRY_ENABLED == 'true' && github\.ref == 'refs\/heads\/main'/)
assert.ok(!/--location|\s-L\s|--verbose|--trace|\s-v\s/.test(code), 'no redirect following or verbose output')
assert.equal((code.match(/https:\/\/[^\s)'"]+/g) || []).join(), 'https://hbeedigitals.com/api/cron/email-events', 'one fixed address')
const script = code.slice(code.indexOf('run: |') + 'run: |'.length).split('\n').map((line) => line.replace(/^ {10}/, '')).join('\n')

const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' })
let ran = false
if (bash.status === 0 && bash.stdout.trim() === 'ok') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hbee-retry-'))
  const run = (secret, status) => {
    const fake = `curl() { cat > stdin.txt; printf '%s\\n' "$@" > args.txt; printf '%s' '${status}'; }\n`
    const r = spawnSync('bash', ['-c', `${fake}${script}`], { cwd: dir, encoding: 'utf8', env: { ...process.env, CRON_SECRET: secret } })
    const file = (name) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), 'utf8') : '')
    return { code: r.status, output: r.stdout + r.stderr, stdin: file('stdin.txt'), args: file('args.txt') }
  }
  const SECRET = 'fictional-cron-secret-0123456789'
  const good = run(SECRET, '200')
  assert.equal(good.code, 0, good.output); assert.equal(good.stdin, `Authorization: Bearer ${SECRET}\n`); assert.match(good.args, /^--header\n@-\n/)
  assert.ok(!good.args.includes(SECRET) && !good.output.includes(SECRET), 'the secret is neither an argument nor printed')
  assert.match(good.output, /HTTP 200/)
  for (const status of ['401', '500', '308', '000']) assert.notEqual(run(SECRET, status).code, 0, status)
  const missing = run('', '200'); assert.notEqual(missing.code, 0); assert.match(missing.output, /CRON_SECRET repository secret is not set/)
  fs.rmSync(dir, { recursive: true, force: true })
  ran = true
}

/**
 * The existing CRON_SECRET must work unchanged. The real script and the real curl send it to a local copy of the address,
 * and the application's own worker route judges it: 401 means refused, anything else means the secret was accepted.
 */
async function secretCompatibility() {
  if (!ran || spawnSync('bash', ['-c', 'curl --version'], { encoding: 'utf8' }).status !== 0) return false
  let expected = ''
  let received = ''
  const server = http.createServer(async (request, response) => {
    received = request.headers.authorization ?? ''
    const { POST } = createLoader({ env: { CRON_SECRET: expected }, logs: [], stubs: { '@/lib/supabase-server': {} } })('src/app/api/cron/email-events/route.ts')
    const verdict = await POST(new Request('https://hbeedigitals.com/api/cron/email-events', { method: 'POST', headers: request.headers.authorization ? { authorization: received } : {} }))
    response.statusCode = verdict.status === 401 ? 401 : 200
    response.end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const local = script.replace('https://hbeedigitals.com', `http://127.0.0.1:${server.address().port}`)
  const send = (secret) => new Promise((resolve) => {
    const child = spawn('bash', ['-c', local], { env: { ...process.env, CRON_SECRET: secret, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } })
    let output = ''
    child.stdout.on('data', (d) => (output += d)); child.stderr.on('data', (d) => (output += d))
    child.on('close', (code) => resolve({ code, output }))
  })
  try {
    for (const secret of [
      'fictional-cron-secret-0123456789',
      'Zm9v+YmFy/MDEyMzQ1Njc4OQ==',
      'with "double" and \\back\\slash 0123456789',
      "sym $HOME %s %n 'single' `tick` ;|&()!#@{}~^,.?*[]<>:",
    ]) {
      expected = secret
      const result = await send(secret)
      assert.equal(received, `Bearer ${secret}`, 'sent exactly as stored')
      assert.equal(result.code, 0, result.output)
      assert.ok(!result.output.includes(secret))
    }
    expected = 'fictional-cron-secret-0123456789'
    const wrong = await send('some-other-secret-0123456789')
    assert.notEqual(wrong.code, 0); assert.match(wrong.output, /HTTP 401/)
  } finally {
    server.close()
  }
  return true
}

secretCompatibility().then((checked) => {
  console.log(`PASS: release safeguards - campaign label rule, Calendly and analytics forwarding, policy wording and 12-month period, narrow-screen notification panels, retry workflow${ran ? ' (script executed with a stand-in)' : ' (script not executed: no bash)'}${checked ? ', existing worker secret accepted unchanged (real curl against the real route, locally)' : ' (secret compatibility not executed)'}`)
}).catch((error) => { console.error(error); process.exit(1) })
