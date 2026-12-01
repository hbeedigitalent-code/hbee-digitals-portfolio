// The owner's webhook setup tool, against a scripted Calendly and endpoint. No network, no real credentials.
const assert = require('node:assert/strict')
const { createHmac } = require('node:crypto')
const { run } = require('./calendly-webhook.cjs')

const URL_OK = 'https://hbeedigitals.com/api/webhooks/calendly'
const env = { CALENDLY_API_TOKEN: 'fictional-token-value', CALENDLY_WEBHOOK_SIGNING_KEY: 'fictional-signing-key-0123456789abcdef' }

const READY = { ok: true, ignored: true, database: 'ready', email: 'configured', worker: 'configured' }

/** A deployment that verifies signatures the way the application does. */
function endpointAnswer(init, key, report = READY) {
  const header = init.headers['Calendly-Webhook-Signature']
  if (!header) return { status: 401, json: async () => ({}) }
  const [t, v1] = header.split(',').map((p) => p.split('=')[1])
  const ok = v1 === createHmac('sha256', key).update(`${t}.${init.body}`).digest('hex')
  return { status: ok ? 200 : 401, json: async () => (ok ? report : {}) }
}

function calendly({ existing = [], status = {}, report = READY } = {}) {
  const calls = [], output = [], probes = []
  const fetch = async (url, init) => {
    if (!url.startsWith('https://api.calendly.com')) {
      probes.push(init)
      return endpointAnswer(init, env.CALENDLY_WEBHOOK_SIGNING_KEY, report)
    }
    calls.push({ url, method: init.method, headers: init.headers, body: init.body })
    const path = url.replace('https://api.calendly.com', '')
    if (status[init.method]) return { ok: false, status: status[init.method], json: async () => ({ title: 'Permission Denied', message: 'You do not have permission.' }) }
    const json = path === '/users/me' ? { resource: { uri: 'https://api.calendly.com/users/U', current_organization: 'https://api.calendly.com/organizations/O' } }
      : init.method === 'GET' ? { collection: existing } : { resource: { uri: 'https://api.calendly.com/webhook_subscriptions/abcdef12', state: 'active' } }
    return { ok: true, status: init.method === 'DELETE' ? 204 : 200, json: async () => json }
  }
  return { calls, output, probes, go: (argv, e = env) => run(argv, { env: e, fetch, log: (l) => output.push(l) }) }
}

;(async () => {
  // Nothing is created or deleted without --confirm.
  let c = calendly()
  assert.equal(await c.go(['create', '--url', URL_OK]), 0)
  assert.ok(c.calls.every((x) => x.method === 'GET')); assert.match(c.output.join('\n'), /Dry run/)
  c = calendly(); assert.equal(await c.go(['delete', '--id', 'abcdef12']), 0); assert.equal(c.calls.length, 0)

  // Confirmed create: the documented request, user scope, both events.
  c = calendly()
  assert.equal(await c.go(['create', '--url', URL_OK, '--confirm']), 0)
  const post = c.calls.find((x) => x.method === 'POST')
  assert.equal(post.url, 'https://api.calendly.com/webhook_subscriptions')
  assert.deepEqual(JSON.parse(post.body), { url: URL_OK, events: ['invitee.created', 'invitee.canceled'], organization: 'https://api.calendly.com/organizations/O', user: 'https://api.calendly.com/users/U', scope: 'user', signing_key: env.CALENDLY_WEBHOOK_SIGNING_KEY })
  assert.equal(post.headers.Authorization, `Bearer ${env.CALENDLY_API_TOKEN}`)
  assert.ok(!c.output.join('\n').includes('fictional'), 'no secret is printed')

  assert.equal(c.probes.length, 2, 'the endpoint is verified before subscribing')

  // No subscription while the deployment is not ready.
  for (const report of [{ ...READY, database: 'not_ready' }, { ...READY, email: 'not_configured' }, { ...READY, worker: 'not_configured' }, {}]) {
    c = calendly({ report })
    assert.equal(await c.go(['create', '--url', URL_OK, '--confirm']), 1)
    assert.ok(c.calls.every((x) => x.method === 'GET'), JSON.stringify(report)); assert.match(c.output.join('\n'), /do not create the subscription yet/)
  }

  // An existing subscription is never duplicated.
  c = calendly({ existing: [{ uri: 'https://api.calendly.com/webhook_subscriptions/old12345', callback_url: URL_OK, state: 'disabled', events: ['invitee.created'] }] })
  assert.equal(await c.go(['create', '--url', URL_OK, '--confirm']), 1); assert.ok(c.calls.every((x) => x.method === 'GET')); assert.match(c.output.join('\n'), /state disabled/)

  c = calendly(); assert.equal(await c.go(['delete', '--id', 'abcdef12', '--confirm']), 0)
  assert.deepEqual([c.calls[0].method, c.calls[0].url], ['DELETE', 'https://api.calendly.com/webhook_subscriptions/abcdef12'])

  // Refusals happen before any request.
  for (const [argv, e] of [
    [['create', '--url', 'http://hbeedigitals.com/api/webhooks/calendly', '--confirm'], env],
    [['create', '--url', 'https://hbeedigitals.com/somewhere', '--confirm'], env],
    [['create', '--url', `${URL_OK}?x=1`, '--confirm'], env],
    [['create', '--confirm'], env],
    [['create', '--url', URL_OK, '--confirm'], { ...env, CALENDLY_WEBHOOK_SIGNING_KEY: 'short' }],
    [['check'], {}],
    [['delete', '--id', '../x', '--confirm'], env],
    [['purge'], env],
    [['create', '--force'], env],
  ]) {
    c = calendly(); await assert.rejects(c.go(argv, e), Error, argv.join(' ')); assert.equal(c.calls.length, 0, argv.join(' '))
  }

  // Permission or plan problems are reported with Calendly's own words, without secrets.
  c = calendly({ status: { POST: 403 } })
  await assert.rejects(c.go(['create', '--url', URL_OK, '--confirm']), (e) => /403 — Permission Denied/.test(e.message) && !e.message.includes('fictional'))

  // verify-endpoint: unsigned must be refused, a correctly signed ignored event accepted.
  const probe = (key) => {
    const seen = [], output = []
    const fetch = async (url, init) => {
      seen.push(init)
      return endpointAnswer(init, key)
    }
    return { seen, output, go: () => run(['verify-endpoint', '--url', URL_OK], { env, fetch, log: (l) => output.push(l) }) }
  }
  let p = probe(env.CALENDLY_WEBHOOK_SIGNING_KEY); assert.equal(await p.go(), 0); assert.equal(JSON.parse(p.seen[1].body).event, 'hbee.setup_check'); assert.ok(p.seen.every((x) => !x.headers.Authorization))
  p = probe('different'); assert.equal(await p.go(), 1); assert.match(p.output.join('\n'), /differs/)

  console.log('PASS: Calendly setup tool - dry run by default, endpoint and database readiness required before subscribing, documented create / list / delete requests, no duplicates, input refusals, no secret printed')
})().catch((error) => { console.error(error); process.exit(1) })
