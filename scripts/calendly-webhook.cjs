#!/usr/bin/env node
// Owner tool for the Calendly webhook subscription. Run on your own computer; nothing in the application calls it.
//
//   node scripts/calendly-webhook.cjs verify-endpoint --url <https .../api/webhooks/calendly>
//   node scripts/calendly-webhook.cjs check
//   node scripts/calendly-webhook.cjs create --url <https .../api/webhooks/calendly> [--confirm]
//   node scripts/calendly-webhook.cjs delete --id <subscription id> [--confirm]
//
// Environment (set in your terminal for this session only; never commit them, never paste them into a chat):
//   CALENDLY_API_TOKEN              personal access token (check, create, delete)
//   CALENDLY_WEBHOOK_SIGNING_KEY    the same value configured in Vercel (create, verify-endpoint)
//
// create and delete change nothing without --confirm. create --confirm first repeats verify-endpoint and refuses to
// subscribe unless the deployment accepts the key and reports its database, email and worker as ready. Neither secret
// is ever printed.
const { createHmac } = require('node:crypto')

const API = 'https://api.calendly.com'
const EVENTS = ['invitee.created', 'invitee.canceled']
const PATH = '/api/webhooks/calendly'
const MIN_KEY_LENGTH = 32

class Stop extends Error {}

function parseArgs(argv) {
  const [command, ...rest] = argv
  const options = { confirm: false }
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--confirm') options.confirm = true
    else if (rest[i] === '--url' || rest[i] === '--id') {
      const value = rest[i + 1]
      if (!value || value.startsWith('--')) throw new Stop(`${rest[i]} needs a value.`)
      options[rest[i].slice(2)] = value
      i += 1
    } else throw new Stop(`Unknown option: ${rest[i]}`)
  }
  return { command, options }
}

function endpoint(value) {
  let url
  try {
    url = new URL(value || '')
  } catch {
    throw new Stop(`Give the full endpoint address with --url, ending in ${PATH}`)
  }
  if (url.protocol !== 'https:' || url.pathname !== PATH || url.search || url.hash || url.username || url.password) {
    throw new Stop(`The address must be https and end exactly in ${PATH}`)
  }
  return url.toString()
}

function secret(env, name, hint) {
  const value = env[name]?.trim()
  if (!value) throw new Stop(`${name} is not set in this terminal. ${hint}`)
  return value
}

/** Is the deployment ready to take bookings? Sends an event the application ignores: nothing is stored or notified. */
async function verifyEndpoint(url, key, { fetch, log }) {
  const body = JSON.stringify({ event: 'hbee.setup_check', payload: {} })
  const send = (headers) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body, redirect: 'manual' })
  const unsigned = await send({})
  const t = Math.floor(Date.now() / 1000)
  const v1 = createHmac('sha256', key).update(`${t}.${body}`).digest('hex')
  const signed = await send({ 'Calendly-Webhook-Signature': `t=${t},v1=${v1}` })
  log(`Unsigned request: ${unsigned.status} (expected 401)`)
  log(`Signed test request: ${signed.status} (expected 200)`)

  if (unsigned.status === 401 && signed.status === 200) {
    const report = (await signed.json().catch(() => null)) ?? {}
    log(`Database: ${report.database ?? 'unknown'} | Email: ${report.email ?? 'unknown'} | Email worker secret: ${report.worker ?? 'unknown'}`)
    if (report.database === 'ready' && report.email === 'configured' && report.worker === 'configured') {
      log('PASS: the endpoint is live, the signing key matches and the deployment is ready. No booking data was created.')
      return true
    }
    if (report.database !== 'ready') log('The appointment tables are not available. Apply the SQL scripts to the production database first.')
    if (report.email !== 'configured') log('RESEND_API_KEY or NEXT_PUBLIC_SITE_URL is missing in this deployment.')
    if (report.worker !== 'configured') log('CRON_SECRET is missing or shorter than 16 characters: retries and record retention would not run.')
  } else if (unsigned.status === 503) log('The deployment has no CALENDLY_WEBHOOK_SIGNING_KEY. Add it in Vercel and redeploy.')
  else if (signed.status === 401) log('The signing key in Vercel differs from the one in this terminal.')
  else if ([301, 302, 307, 308].includes(unsigned.status)) log('The address redirects. Use the final address (check www / non-www).')
  else if (unsigned.status === 404) log('This deployment does not include the webhook yet.')
  else if (unsigned.status === 403 || (unsigned.status === 401 && signed.status === 403)) log('The deployment is protected (for example Vercel login). Calendly cannot reach it.')
  log('FAIL: do not create the subscription yet.')
  return false
}

async function run(argv, { env = process.env, fetch = globalThis.fetch, log = console.log } = {}) {
  const { command, options } = parseArgs(argv)

  if (command === 'verify-endpoint') {
    const url = endpoint(options.url)
    const key = secret(env, 'CALENDLY_WEBHOOK_SIGNING_KEY', 'Use the same value as in Vercel.')
    return (await verifyEndpoint(url, key, { fetch, log })) ? 0 : 1
  }

  if (command !== 'check' && command !== 'create' && command !== 'delete') {
    throw new Stop('Commands: verify-endpoint, check, create, delete.')
  }
  const token = secret(env, 'CALENDLY_API_TOKEN', 'Create a personal access token in Calendly.')

  const call = async (method, path, body) => {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = response.status === 204 ? null : await response.json().catch(() => null)
    if (!response.ok) {
      const detail = [json?.title, json?.message].filter((v) => typeof v === 'string').join(': ')
      throw new Stop(`Calendly answered ${response.status}${detail ? ` — ${detail}` : ''}`)
    }
    return json
  }

  if (command === 'delete') {
    if (!/^[A-Za-z0-9-]{8,64}$/.test(options.id || '')) throw new Stop('Give the subscription id with --id (see "check").')
    if (!options.confirm) {
      log(`Dry run: would delete webhook subscription ${options.id}. Add --confirm to do it.`)
      return 0
    }
    await call('DELETE', `/webhook_subscriptions/${options.id}`)
    log(`Deleted webhook subscription ${options.id}.`)
    return 0
  }

  const url = command === 'create' ? endpoint(options.url) : null
  const key = command === 'create' ? secret(env, 'CALENDLY_WEBHOOK_SIGNING_KEY', 'Use the same value as in Vercel.') : null
  if (key && key.length < MIN_KEY_LENGTH) throw new Stop(`CALENDLY_WEBHOOK_SIGNING_KEY must be at least ${MIN_KEY_LENGTH} characters.`)

  const me = (await call('GET', '/users/me'))?.resource
  if (!me?.uri || !me?.current_organization) throw new Stop('Calendly did not return the account details.')
  const query = new URLSearchParams({ organization: me.current_organization, user: me.uri, scope: 'user' })
  const existing = (await call('GET', `/webhook_subscriptions?${query}`))?.collection ?? []

  log(`Token accepted. ${existing.length} webhook subscription(s) for this user:`)
  for (const item of existing) {
    log(`  id ${String(item.uri).split('/').pop()}  state ${item.state}  events ${(item.events || []).join(', ')}  ->  ${item.callback_url}`)
  }
  if (command === 'check') return 0

  if (existing.some((item) => item.callback_url === url)) {
    log('A subscription for this address already exists. Delete it first if you need to replace it (for example after it was disabled).')
    return 1
  }
  if (!options.confirm) {
    log(`Dry run: would subscribe ${url} to ${EVENTS.join(', ')} (scope: this user). Add --confirm to create it.`)
    return 0
  }
  if (!(await verifyEndpoint(url, key, { fetch, log }))) return 1
  const created = await call('POST', '/webhook_subscriptions', {
    url,
    events: EVENTS,
    organization: me.current_organization,
    user: me.uri,
    scope: 'user',
    signing_key: key,
  })
  const resource = created?.resource
  log(`Created webhook subscription ${String(resource?.uri || '').split('/').pop()} (state ${resource?.state ?? 'unknown'}).`)
  return 0
}

module.exports = { run }

if (require.main === module) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(error instanceof Stop ? error.message : `Request failed (${error?.name || 'error'}).`)
      process.exit(1)
    })
}
