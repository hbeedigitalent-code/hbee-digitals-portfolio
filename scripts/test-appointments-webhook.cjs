// Calendly webhook: signature, payload handling and the whole delivery pipeline (route -> database function ->
// admin notification -> email queue -> team email), with the REAL application modules. Fictional data only; no network.
//
// WHAT IT DOES NOT PROVE: that Calendly sends exactly these shapes or signs retries with a new timestamp, that Resend
// delivers, or anything about the production database. The pipeline part needs PGlite (PGLITE_PATH).
const assert = require('node:assert/strict')
const { sql, delivery, inviteeUri, localDatabase, supabaseOver, createLoader, sign } = require('./appointments-fixtures.cjs')

const KEY = 'fictional-signing-key-for-tests'
const ENV = {
  CALENDLY_WEBHOOK_SIGNING_KEY: KEY,
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.test',
  SUPABASE_SERVICE_ROLE_KEY: 'fictional-service-key',
  RESEND_API_KEY: 'fictional-resend-key',
  NEXT_PUBLIC_SITE_URL: 'https://hbeedigitals.com',
  ADMIN_NOTIFICATION_EMAIL: 'team@example.test',
}

let passed = 0
async function test(name, run) {
  try {
    await run()
    passed += 1
  } catch (error) {
    console.error(`FAIL: ${name}`)
    throw error
  }
}

function world(client) {
  const state = { sent: [], logs: [], broadcasts: [], env: { ...ENV }, resendError: null, broadcastError: false }
  class Resend {
    constructor() {
      this.emails = {
        send: async (message, options) => {
          if (state.resendError) return { data: null, error: { message: state.resendError } }
          state.sent.push({ ...message, options })
          return { data: { id: `email-${state.sent.length}` }, error: null }
        },
      }
    }
  }
  const fetch = async (url, init) => {
    if (state.broadcastError) throw new Error('offline')
    state.broadcasts.push({ url, init })
    return { ok: true, status: 202 }
  }
  state.load = createLoader({
    env: state.env,
    logs: state.logs,
    fetch,
    stubs: { '@supabase/supabase-js': { createClient: () => client }, resend: { Resend }, '@/lib/supabase-server': {} },
  })
  return state
}

;(async () => {
  /* ═══ Signature ═══ */
  const pure = world({})
  const { verifyCalendlySignature, parseCalendlyDelivery, maxAgeSeconds, DEFAULT_MAX_AGE_SECONDS } = pure.load('src/lib/appointments/calendly-webhook.ts')
  const raw = Buffer.from(JSON.stringify(delivery('invitee.created', 'SIG', { name: 'Zoë Prospect' })))
  const now = Date.parse('2027-03-01T10:00:00Z')
  const at = Math.floor(now / 1000)
  const check = (header, extra = {}) => verifyCalendlySignature({ header, rawBody: raw, signingKey: KEY, nowMs: now, maxAge: DEFAULT_MAX_AGE_SECONDS, ...extra })

  await test('signature: genuine, including non-ASCII bytes and a rotated second v1', () => {
    assert.equal(check(sign(raw, KEY, at)).ok, true)
    assert.equal(check(`${sign(raw, KEY, at)},v1=${'0'.repeat(64)}`).ok, true)
    assert.equal(check(sign(raw, KEY, at)).signedAt.getTime(), at * 1000)
  })
  await test('signature: wrong key, altered body, altered timestamp, missing and malformed headers are refused', () => {
    assert.equal(check(sign(raw, 'another-key', at)).reason, 'mismatch')
    assert.equal(check(sign(raw, KEY, at), { rawBody: Buffer.concat([raw, Buffer.from(' ')]) }).reason, 'mismatch')
    assert.equal(check(sign(raw, KEY, at).replace(`t=${at}`, `t=${at + 1}`)).reason, 'mismatch')
    assert.equal(check(null).reason, 'missing')
    assert.equal(check(sign(raw, KEY, at), { signingKey: '' }).reason, 'missing')
    for (const header of ['nonsense', `t=${at}`, `v1=${'a'.repeat(64)}`, `t=abc,v1=${'a'.repeat(64)}`, `t=${at},t=${at},v1=${'a'.repeat(64)}`, 'x'.repeat(1001)])
      assert.equal(check(header).reason, 'malformed', header.slice(0, 40))
    assert.equal(check(`t=${at},v1=zz`).reason, 'mismatch')
    assert.equal(check(`t=${at},v1=${'a'.repeat(63)}`).reason, 'mismatch')
  })
  await test('signature: expired and far-future timestamps are refused; the window covers the retry period', () => {
    assert.equal(check(sign(raw, KEY, at - 24 * 3600)).ok, true, 'a retry a day later still verifies')
    assert.equal(check(sign(raw, KEY, at - 26 * 3600)).reason, 'stale')
    assert.equal(check(sign(raw, KEY, at + 200)).ok, true)
    assert.equal(check(sign(raw, KEY, at + 301)).reason, 'future')
    assert.equal(check(sign(raw, KEY, at - 181), { maxAge: 180 }).reason, 'stale')
    assert.equal(maxAgeSeconds(undefined), DEFAULT_MAX_AGE_SECONDS)
    assert.equal(maxAgeSeconds('600'), 600)
    for (const bad of ['0', '10', '-600', 'abc', '999999999']) assert.equal(maxAgeSeconds(bad), DEFAULT_MAX_AGE_SECONDS, bad)
  })

  /* ═══ Payload ═══ */
  await test('payload: mapped to the stored fields; phone data is not kept', () => {
    const parsed = parseCalendlyDelivery(delivery('invitee.created', 'P', {
      answers: [
        { question: 'Phone number', answer: '+15551234567', position: 0 },
        { question: 'Company', answer: 'Example Goods Co', position: 1 },
        { question: 'Store URL', answer: 'shop.example.test', position: 2 },
      ],
    }))
    assert.equal(parsed.kind, 'invitee')
    const i = parsed.invitee
    assert.deepEqual([i.business_name, i.website_url, i.meeting_url, i.location_type], ['Example Goods Co', 'shop.example.test', 'https://meet.google.com/abc-defg-hij', 'google_conference'])
    assert.deepEqual(i.answers.map((a) => a.question), ['Company', 'Store URL'])
    assert.ok(!JSON.stringify(i).includes('+1555'))
    assert.deepEqual([i.utm_source, i.utm_campaign, i.starts_at], ['linkedin', 'december', '2027-03-02T14:00:00.000Z'])
    const phoneCall = parseCalendlyDelivery(delivery('invitee.created', 'Q', { location: { type: 'outbound_call', location: '+15550001111' } }))
    assert.deepEqual([phoneCall.invitee.location_text, phoneCall.invitee.meeting_url], [null, null])
    const pending = parseCalendlyDelivery(delivery('invitee.created', 'R', { location: { type: 'google_conference', status: 'processing' } }))
    assert.equal(pending.invitee.meeting_url, null, 'a link that is not ready yet is left empty')
  })
  await test('payload: unsafe links, control characters and oversized values are neutralised', () => {
    const body = delivery('invitee.created', 'U', {
      name: `A\u0000B\uD800${'n'.repeat(500)}`,
      answers: Array.from({ length: 30 }, (_, n) => ({ question: `Question ${n}`, answer: '"\n'.repeat(3000), position: n })),
      location: { type: 'custom', join_url: 'javascript:alert(1)', location: 'Room "4" <b>' },
    })
    body.payload.cancel_url = 'http://calendly.com/insecure'
    const i = parseCalendlyDelivery(body).invitee
    assert.ok(Array.from(i.name).length === 200 && !i.name.includes('\u0000') && i.name.startsWith('AB�'))
    assert.equal(i.meeting_url, null); assert.equal(i.cancel_url, null); assert.equal(i.location_text, 'Room "4" <b>')
    assert.ok(i.answers.length <= 10 && JSON.stringify(i.answers).length <= 22000 && i.answers.every((a) => a.answer.length <= 2000))
  })
  await test('payload: other event types are ignored, unreadable bookings are reported as invalid', () => {
    assert.equal(parseCalendlyDelivery({ event: 'invitee_no_show.created', payload: {} }).kind, 'unsupported')
    for (const body of [null, [], 'x', {}, { event: 'invitee.created' }, { event: 'invitee.created', payload: {} }])
      assert.equal(parseCalendlyDelivery(body).kind, 'invalid')
    const noTimes = delivery('invitee.created', 'V'); noTimes.payload.scheduled_event.end_time = noTimes.payload.scheduled_event.start_time
    assert.equal(parseCalendlyDelivery(noTimes).reason, 'times')
    const foreign = delivery('invitee.created', 'W'); foreign.payload.uri = 'https://evil.example.test/invitee'
    assert.equal(parseCalendlyDelivery(foreign).reason, 'identifiers')
  })

  /* ═══ Pipeline ═══ */
  const db = await localDatabase()
  if (!db) {
    console.log(`PASS (${passed} checks): signature and payload handling. PIPELINE SKIPPED: set PGLITE_PATH to run it against a local Postgres.`)
    return
  }
  await db.exec(sql('admin-appointments-01-forward.sql'))
  const client = supabaseOver(db)
  const app = world(client)
  const { POST } = app.load('src/app/api/webhooks/calendly/route.ts')
  const failures = client.state.failures

  const rows = async (query, params) => (await db.query(query, params)).rows
  const post = async (body, { header, raw: rawBody, headers = {} } = {}) => {
    const bytes = rawBody ?? Buffer.from(JSON.stringify(body))
    const signature = header === undefined ? sign(bytes, KEY) : header
    const response = await POST(new Request('https://hbeedigitals.com/api/webhooks/calendly', {
      method: 'POST', body: bytes, headers: { 'content-type': 'application/json', ...(signature ? { 'Calendly-Webhook-Signature': signature } : {}), ...headers },
    }))
    return { status: response.status, json: await response.json() }
  }
  const notices = () => rows('select type, title, message, link, entity_id, recipient_scope from public.notifications order by created_at, id')
  const queue = () => rows("select event_key, status, attempts, payload, recipient_email, template_slug from public.email_events order by event_key")
  const appointment = async (id) => (await rows('select * from public.appointments where calendly_invitee_uri = $1', [inviteeUri(id)]))[0]
  const reset = async () => {
    await db.exec('delete from public.appointment_webhook_events; delete from public.appointments; delete from public.notifications; delete from public.email_events; delete from public.appointment_delivery_failures')
    app.sent.length = 0; app.broadcasts.length = 0; app.logs.length = 0; app.resendError = null; app.broadcastError = false
    for (const key of Object.keys(failures)) delete failures[key]
    client.state.calls.length = 0
  }

  await test('route: unsigned, forged and expired deliveries touch nothing', async () => {
    await reset()
    const body = delivery('invitee.created', 'A')
    const bytes = Buffer.from(JSON.stringify(body))
    for (const header of [null, sign(bytes, 'wrong'), sign(bytes, KEY, Math.floor(Date.now() / 1000) - 27 * 3600)]) {
      const r = await post(body, { header })
      assert.equal(r.status, 401); assert.deepEqual(r.json, { error: 'Invalid signature' })
    }
    assert.deepEqual(client.state.calls, []); assert.equal(app.sent.length, 0)
  })
  await test('route: no signing key is "not configured"; oversized bodies are refused', async () => {
    await reset()
    delete app.env.CALENDLY_WEBHOOK_SIGNING_KEY
    assert.equal((await post(delivery('invitee.created', 'A'))).status, 503)
    app.env.CALENDLY_WEBHOOK_SIGNING_KEY = KEY
    assert.equal((await post(null, { raw: Buffer.alloc(300 * 1024, 32) })).status, 413)
    assert.deepEqual(client.state.calls, [])
  })
  await test('route: other event types are accepted and ignored', async () => {
    await reset()
    const r = await post({ event: 'routing_form_submission.created', payload: {} })
    assert.deepEqual([r.status, r.json.ignored], [200, true]); assert.deepEqual(client.state.calls, [])
  })
  const held = () => rows('select * from public.appointment_delivery_failures order by received_at')
  await test('unprocessable: a signed but unreadable delivery is stored once, flagged once and only then accepted', async () => {
    await reset()
    const bytes = Buffer.from('{not json')
    for (let n = 0; n < 3; n++) { const r = await post(null, { raw: bytes }); assert.deepEqual([r.status, r.json.held], [200, true]) }
    const all = await notices()
    assert.equal(all.length, 1); assert.deepEqual([all[0].type, all[0].link], ['appointment_delivery_failed', '/admin/appointments#delivery-failures'])
    const [f] = await held()
    assert.deepEqual([f.reason, f.attempts, Buffer.from(f.payload_base64, 'base64').equals(bytes), f.resolved_at], ['envelope', 3, true, null])
    assert.equal(all[0].entity_id, f.id)
    assert.equal((await rows('select count(*)::int as n from public.appointments'))[0].n, 0)
  })
  await test('unprocessable: if it cannot be stored or announced, Calendly is asked to deliver it again', async () => {
    const body = delivery('invitee.created', 'BAD'); body.payload.scheduled_event.start_time = 'soon'
    for (const [operation, code, status] of [['rpc:record_calendly_failure', 'XX000', 500], ['rpc:record_calendly_failure', 'PGRST202', 503], ['notifications:insert', 'XX000', 500]]) {
      await reset(); failures[operation] = code
      assert.equal((await post(body)).status, status, operation + code)
      delete failures[operation]
      assert.equal((await post(body)).status, 200)
      assert.deepEqual([(await held()).length, (await notices()).length], [1, 1], operation)
    }
    const [f] = await held()
    assert.deepEqual([f.reason, f.event, f.invitee_uri], ['times', 'invitee.created', inviteeUri('BAD')])
  })
  await test('unprocessable: data the database refuses is held too; a transient database error is not', async () => {
    await reset()
    failures['rpc:apply_calendly_event'] = '22021'
    assert.equal((await post(delivery('invitee.created', 'REF'))).status, 200)
    assert.deepEqual((await held()).map((f) => f.reason), ['database_rejected'])
    for (const code of ['23505', '40001', '57014']) {
      await reset(); failures['rpc:apply_calendly_event'] = code
      assert.equal((await post(delivery('invitee.created', 'REF'))).status, 500, code); assert.equal((await held()).length, 0, code)
    }
  })
  await test('setup check: reports readiness to a signed request only, and stores nothing', async () => {
    await reset()
    app.env.CRON_SECRET = 'fictional-cron-secret-value'
    const ready = await post({ event: 'hbee.setup_check', payload: {} })
    assert.deepEqual(ready.json, { ok: true, ignored: true, database: 'ready', email: 'configured', worker: 'configured' })
    failures['appointments:select'] = 'PGRST205'; delete app.env.CRON_SECRET
    const notReady = await post({ event: 'hbee.setup_check', payload: {} })
    assert.deepEqual([notReady.json.database, notReady.json.worker], ['not_ready', 'missing'.replace('missing', 'not_configured')])
    assert.deepEqual([(await notices()).length, (await held()).length], [0, 0])
    assert.equal((await post({ event: 'hbee.setup_check', payload: {} }, { header: null })).status, 401)
  })
  await test('attribution: only plain campaign labels are stored from a booking', async () => {
    await reset()
    await post(delivery('invitee.created', 'UTM', { tracking: { utm_source: 'linkedin', utm_medium: 'jo@example.test', utm_campaign: '+234 801 234 5678', utm_content: 'https://x.test/?token=1', utm_term: 'secret', salesforce_uuid: 'abc' } }))
    const a = await appointment('UTM')
    assert.deepEqual([a.utm_source, a.utm_medium, a.utm_campaign, a.utm_content], ['linkedin', null, null, null])
  })
  await test('replay: an old but genuine delivery inside the window changes nothing; its age is logged', async () => {
    await reset()
    const body = delivery('invitee.created', 'RP'), bytes = Buffer.from(JSON.stringify(body))
    assert.equal((await post(body, { header: sign(bytes, KEY, Math.floor(Date.now() / 1000) - 23 * 3600) })).status, 200)
    const before = [await notices(), app.sent.length]
    assert.equal((await post(body, { header: sign(bytes, KEY, Math.floor(Date.now() / 1000) - 82000) })).status, 200)
    assert.deepEqual([await notices(), app.sent.length], before)
    assert.match(app.logs.join('\n'), /duplicate=true signature_age_s=820\d\d/)
  })
  await test('worker: the email worker also applies retention, and reports a failure in its status', async () => {
    await reset()
    app.env.CRON_SECRET = 'fictional-cron-secret-value'
    const { POST: worker } = app.load('src/app/api/cron/email-events/route.ts')
    const run = async (secret = 'fictional-cron-secret-value') => { const r = await worker(new Request('https://hbeedigitals.com/api/cron/email-events', { method: 'POST', headers: { authorization: `Bearer ${secret}` } })); return { status: r.status, json: await r.json() } }
    await post(delivery('invitee.created', 'AGED', { start: '2020-01-01T10:00:00Z', end: '2020-01-01T10:30:00Z' }))
    assert.equal((await run('wrong-secret-wrong-secret')).status, 401)
    assert.equal((await rows('select count(*)::int as n from public.appointments'))[0].n, 1, 'nothing runs without the secret')
    failures['rpc:recover_stale_email_claims'] = 'XX000'; failures['rpc:claim_email_events'] = 'XX000'
    assert.equal((await run()).status, 500, 'an email claim failure is still reported')
    assert.equal((await rows('select count(*)::int as n from public.appointments'))[0].n, 0, 'retention ran first')
    delete failures['rpc:claim_email_events']
    client.rpcOverride = { claim_email_events: [] }
    failures['rpc:purge_expired_appointments'] = 'PGRST202'
    let r = await run(); assert.deepEqual([r.status, r.json.retention.status], [200, 'not_set_up'])
    failures['rpc:purge_expired_appointments'] = 'XX000'
    r = await run(); assert.deepEqual([r.status, r.json.ok, r.json.retention.status], [500, false, 'failed'])
    delete failures['rpc:purge_expired_appointments']
    r = await run(); assert.deepEqual([r.status, r.json.retention.status, r.json.retention.deleted], [200, 'done', 0])
    delete client.rpcOverride
  })

  await test('booking: one record, one notification, one team email, one empty live signal', async () => {
    await reset()
    assert.equal((await post(delivery('invitee.created', 'A'))).status, 200)
    const a = await appointment('A')
    assert.deepEqual([a.status, a.outcome, a.business_name], ['scheduled', 'pending', 'Example Goods Co'])
    const [n] = await notices()
    assert.deepEqual([n.type, n.title, n.recipient_scope, n.entity_id, n.link], ['appointment_booked', 'New consultation booked', 'admin', a.id, `/admin/appointments/${a.id}`])
    assert.match(n.message, /Sample Prospect \(Example Goods Co\) booked a discovery call for Tue, 2 Mar 2027, 15:00–15:30 GMT\+1\./)
    const q = await queue()
    assert.deepEqual(q.map((e) => [e.event_key, e.status, e.template_slug, e.recipient_email]), [[`appointment_booked:${a.id}`, 'sent', 'admin-appointment', 'team@example.test']])
    assert.deepEqual(q[0].payload, { change: 'booked', appointmentId: a.id }, 'the queue holds no personal data')
    assert.equal(app.sent.length, 1)
    const mail = app.sent[0]
    assert.equal(mail.subject, 'New discovery call booked — Hbee Digitals'); assert.equal(mail.to, 'team@example.test')
    for (const expected of ['Sample Prospect', 'Example Goods Co', 'prospect@example.test', '15:00–15:30', 'America/New_York', '09:00–09:30', 'https://meet.google.com/abc-defg-hij', `https://hbeedigitals.com/admin/appointments/${a.id}`])
      assert.ok(mail.text.includes(expected), `email text includes ${expected}`)
    assert.ok(mail.html.includes(`/admin/appointments/${a.id}`))
    assert.equal(mail.options.idempotencyKey, `admin-appointment:booked:${a.id}`)
    assert.equal(app.broadcasts.length, 1)
    assert.equal(app.broadcasts[0].url, 'https://project.supabase.test/realtime/v1/api/broadcast')
    assert.deepEqual(JSON.parse(app.broadcasts[0].init.body), { messages: [{ topic: 'admin:notifications', event: 'changed', payload: {}, private: true }] })
    assert.equal((await rows("select state from public.appointment_webhook_events"))[0].state, 'processed')
  })
  await test('booking: repeated deliveries change nothing and send nothing', async () => {
    const before = [await notices(), await queue(), app.sent.length, app.broadcasts.length]
    for (let n = 0; n < 3; n++) assert.equal((await post(delivery('invitee.created', 'A'))).status, 200)
    assert.deepEqual([await notices(), await queue(), app.sent.length, app.broadcasts.length], before)
    assert.equal((await rows('select count(*)::int as n from public.appointments'))[0].n, 1)
  })
  await test('cancellation: its own notification and email, once', async () => {
    const body = delivery('invitee.canceled', 'A')
    for (let n = 0; n < 2; n++) assert.equal((await post(body)).status, 200)
    const a = await appointment('A')
    assert.deepEqual([a.status, a.cancel_reason], ['canceled', 'Schedule conflict'])
    assert.deepEqual((await notices()).map((n) => n.title), ['New consultation booked', 'Consultation canceled'])
    assert.equal(app.sent.length, 2); assert.equal(app.sent[1].subject, 'Discovery call canceled — Hbee Digitals')
    assert.ok(app.sent[1].text.includes('Schedule conflict')); assert.ok(!app.sent[1].text.includes('meet.google.com'), 'no join link for a canceled call')
  })

  for (const order of ['cancellation first', 'replacement first']) {
    await test(`reschedule (${order}): exactly one "rescheduled" announcement`, async () => {
      await reset()
      await post(delivery('invitee.created', 'OLD'))
      const canceled = delivery('invitee.canceled', 'OLD', { rescheduled: true, next: 'NEW' })
      const created = delivery('invitee.created', 'NEW', { old: 'OLD', start: '2027-03-05T16:00:00Z', end: '2027-03-05T16:30:00Z' })
      for (const body of order === 'cancellation first' ? [canceled, created] : [created, canceled]) assert.equal((await post(body)).status, 200)
      assert.deepEqual([(await appointment('OLD')).status, (await appointment('NEW')).status], ['rescheduled', 'scheduled'])
      assert.deepEqual((await notices()).map((n) => n.title), ['New consultation booked', 'Consultation rescheduled'])
      assert.deepEqual(app.sent.map((m) => m.subject), ['New discovery call booked — Hbee Digitals', 'Discovery call rescheduled — Hbee Digitals'])
      assert.match(app.sent[1].text, /New date and time: Fri, 5 Mar 2027, 17:00–17:30/); assert.match(app.sent[1].text, /Previous time: Tue, 2 Mar 2027, 15:00–15:30/)
      assert.equal((await notices())[1].link, `/admin/appointments/${(await appointment('NEW')).id}`)
    })
  }
  await test('out of order: a booking delivered after its cancellation is never announced as new', async () => {
    await reset()
    await post(delivery('invitee.canceled', 'LATE'))
    await post(delivery('invitee.created', 'LATE'))
    assert.equal((await appointment('LATE')).status, 'canceled')
    assert.deepEqual((await notices()).map((n) => n.title), ['Consultation canceled'])
    assert.equal(app.sent.length, 1)
  })

  await test('failure: a notification that cannot be stored asks Calendly to retry, and the retry completes it', async () => {
    await reset()
    failures['notifications:insert'] = 'XX000'
    assert.equal((await post(delivery('invitee.created', 'N'))).status, 500)
    assert.equal(app.sent.length, 0); assert.equal((await rows('select state from public.appointment_webhook_events'))[0].state, 'received')
    delete failures['notifications:insert']
    assert.equal((await post(delivery('invitee.created', 'N'))).status, 200)
    assert.deepEqual([(await notices()).length, app.sent.length, (await queue()).length], [1, 1, 1])
  })
  await test('failure: a queue or bookkeeping error is retried without a second notification or email', async () => {
    for (const operation of ['email_events:insert', 'appointment_webhook_events:update']) {
      await reset()
      failures[operation] = 'XX000'
      assert.equal((await post(delivery('invitee.created', 'M'))).status, 500, operation)
      delete failures[operation]
      assert.equal((await post(delivery('invitee.created', 'M'))).status, 200, operation)
      assert.deepEqual([(await notices()).length, app.sent.length, (await queue()).length], [1, 1, 1], operation)
    }
  })
  await test('failure: a rejected email does not fail the delivery; it stays queued and is retried when overdue', async () => {
    await reset()
    app.resendError = 'domain not verified'
    assert.equal((await post(delivery('invitee.created', 'F'))).status, 200)
    let q = await queue()
    assert.deepEqual([q[0].status, q[0].attempts, app.sent.length], ['pending', 1, 0])
    assert.equal((await notices()).length, 1)
    app.resendError = null
    await post(delivery('invitee.created', 'G'))
    assert.equal(app.sent.length, 1, 'not yet due: backoff is respected')
    await db.exec("update public.email_events set next_attempt_at = now() - interval '1 minute' where status = 'pending'")
    await post(delivery('invitee.created', 'H'))
    q = await queue()
    assert.ok(q.every((e) => e.status === 'sent')); assert.equal(app.sent.length, 3)
  })
  await test('failure: an unavailable live signal never affects processing', async () => {
    await reset()
    app.broadcastError = true
    assert.equal((await post(delivery('invitee.created', 'S'))).status, 200)
    assert.deepEqual([(await notices()).length, app.sent.length], [1, 1])
  })
  await test('failure: before the migration is applied the endpoint answers "not set up"; other errors answer 500', async () => {
    await reset()
    failures['rpc:apply_calendly_event'] = 'PGRST202'
    assert.equal((await post(delivery('invitee.created', 'T'))).status, 503)
    failures['rpc:apply_calendly_event'] = '57014'
    assert.equal((await post(delivery('invitee.created', 'T'))).status, 500)
    assert.equal(app.sent.length, 0)
  })
  await test('logs: no name, address, answer, link, signature or key is ever written', async () => {
    await reset()
    app.resendError = 'rejected'
    await post(delivery('invitee.created', 'L'))
    await post(delivery('invitee.canceled', 'L'))
    await post(delivery('invitee.created', 'L'), { header: 't=1,v1=abc' })
    failures['rpc:apply_calendly_event'] = 'XX000'
    await post(delivery('invitee.created', 'L2'))
    const text = app.logs.join('\n')
    assert.ok(text.includes('[calendly]'))
    for (const secret of ['Sample Prospect', 'prospect@example.test', 'Example Goods', 'Checkout drop-off', 'meet.google.com', 'Schedule conflict', KEY, 'fictional-service-key', 'v1='])
      assert.ok(!text.includes(secret), `logs must not contain ${secret}`)
  })
  await test('registry: an incomplete queued payload is permanent; a vanished booking cannot be sent', async () => {
    await reset()
    const { senderFor, PERMANENT_REASONS } = app.load('src/lib/emails/registry.ts')
    for (const payload of [{}, { change: 'booked' }, { change: 'deleted', appointmentId: 'x' }]) {
      const result = await senderFor('admin-appointment')(payload)
      assert.equal(result.ok, false); assert.ok(PERMANENT_REASONS.has(result.reason))
    }
    const gone = await senderFor('admin-appointment')({ change: 'booked', appointmentId: '99999999-9999-4999-8999-999999999999' })
    assert.equal(gone.reason, 'payload_incomplete'); assert.equal(app.sent.length, 0)
  })
  await test('email: visitor-supplied markup is escaped, and a late send says the booking changed', async () => {
    const { renderAdminAppointmentNotification } = app.load('src/lib/emails/admin-appointment-notification.ts')
    const mail = renderAdminAppointmentNotification('booked', {
      id: '11111111-1111-4111-8111-111111111111', invitee_name: '<img src=x onerror=alert(1)>', invitee_email: 'a@example.test', business_name: null, website_url: null,
      starts_at: '2027-03-02T14:00:00Z', ends_at: '2027-03-02T14:30:00Z', invitee_timezone: 'Not/AZone', meeting_url: null, location_text: null, status: 'canceled', cancel_reason: null, canceled_by: null,
    })
    assert.ok(!mail.html.includes('<img src=x')); assert.ok(mail.html.includes('&lt;img src=x'))
    assert.match(mail.text, /This booking has since changed/); assert.match(mail.text, /Not provided yet/)
    assert.ok(Math.max(...mail.html.split('\n').map((line) => line.length)) < 998)
  })

  await db.close()
  console.log(`PASS (${passed} checks): Calendly webhook - signature and replay window, payload minimisation, booking / duplicate / cancel / reschedule / out-of-order, one notification and one team email per change, retries after failures, no personal data in logs (local Postgres)`)
})().catch((error) => { console.error(error); process.exit(1) })
