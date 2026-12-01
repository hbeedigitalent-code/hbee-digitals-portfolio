// Admin appointment routes and live updates: the REAL admin gate and route handlers over a local database, and the
// REAL live-update controller with a scripted channel and clock. Fictional data only; no network.
//
// WHAT IT DOES NOT PROVE: the production RLS / Realtime configuration, the 2FA cookie cryptography (stubbed here and
// covered by scripts/test-admin-api-authz.cjs), or how the screens look. The route part needs PGlite (PGLITE_PATH).
const assert = require('node:assert/strict')
const { sql, delivery, inviteeUri, localDatabase, supabaseOver, createLoader } = require('./appointments-fixtures.cjs')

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

const ADMIN = '11111111-1111-4111-8111-111111111111'
const OUTSIDER = '33333333-3333-4333-8333-333333333333'
const ENV = { NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'fictional-service-key' }

/** A clock and timers that only move when the test says so. */
function fakeEnvironment({ createClient }) {
  let time = 0
  let visible = true
  let nextId = 1
  const timers = new Map()
  const watchers = new Set()
  const add = (handler, ms, repeat) => { const id = nextId++; timers.set(id, { handler, ms, repeat, due: time + ms }); return id }
  return {
    env: {
      createClient,
      isVisible: () => visible,
      onVisibilityChange: (h) => { watchers.add(h); return () => watchers.delete(h) },
      setInterval: (h, ms) => add(h, ms, true),
      setTimeout: (h, ms) => add(h, ms, false),
      clearInterval: (id) => timers.delete(id),
      clearTimeout: (id) => timers.delete(id),
      now: () => time,
    },
    advance(ms) {
      const end = time + ms
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.due <= end).sort((a, b) => a[1].due - b[1].due)[0]
        if (!due) break
        const [id, t] = due
        time = t.due
        if (t.repeat) t.due += t.ms
        else timers.delete(id)
        t.handler()
      }
      time = end
    },
    setVisible(value) { visible = value; watchers.forEach((h) => h()) },
    timers,
    watchers,
  }
}

function fakeRealtime() {
  const r = { created: [], removed: 0, authorized: 0, signal: null, status: null }
  r.client = {
    realtime: { setAuth: async () => { r.authorized += 1 } },
    channel(topic, options) {
      r.created.push({ topic, options })
      const channel = {
        on(type, filter, handler) { r.filter = { type, filter }; r.signal = handler; return channel },
        subscribe(handler) { r.status = handler; return channel },
      }
      return channel
    },
    removeChannel: async () => { r.removed += 1 },
  }
  return r
}
const settle = () => new Promise((resolve) => setImmediate(resolve))

;(async () => {
  /* ═══ Live updates ═══ */
  const load = createLoader({ env: ENV })
  const { createAdminUpdates, POLL_MS, LIVE_SAFETY_MS } = load('src/lib/notifications/admin-updates.ts')

  await test('live: one private channel for all screens; the signal refreshes every listener once', async () => {
    const rt = fakeRealtime(), clock = fakeEnvironment({ createClient: () => rt.client })
    const updates = createAdminUpdates(clock.env)
    let a = 0, b = 0
    const offA = updates.subscribe(() => a++), offB = updates.subscribe(() => b++)
    await settle()
    assert.deepEqual(rt.created, [{ topic: 'admin:notifications', options: { config: { private: true } } }])
    assert.equal(rt.authorized, 1); assert.deepEqual(rt.filter, { type: 'broadcast', filter: { event: 'changed' } })
    rt.status('SUBSCRIBED'); clock.advance(1000); assert.deepEqual([a, b], [1, 1], 'catch-up on connect')
    rt.signal(); rt.signal(); rt.signal(); clock.advance(1000); assert.deepEqual([a, b], [2, 2], 'a burst refreshes once')
    assert.equal(updates.isLive(), true)
    offA(); assert.equal(rt.removed, 0); offB()
    assert.equal(rt.removed, 1); assert.equal(clock.timers.size, 0); assert.equal(clock.watchers.size, 0)
  })
  await test('live: while connected there is no minute polling, only a five-minute safety refresh', async () => {
    const rt = fakeRealtime(), clock = fakeEnvironment({ createClient: () => rt.client })
    let n = 0
    createAdminUpdates(clock.env).subscribe(() => n++)
    await settle(); rt.status('SUBSCRIBED'); clock.advance(1000); n = 0
    clock.advance(LIVE_SAFETY_MS - 2000); assert.equal(n, 0)
    clock.advance(POLL_MS * 2); assert.equal(n, 1)
  })
  await test('fallback: not connected means a refresh each minute, only while the tab is visible', async () => {
    const rt = fakeRealtime(), clock = fakeEnvironment({ createClient: () => rt.client })
    let n = 0
    createAdminUpdates(clock.env).subscribe(() => n++)
    await settle()
    clock.advance(POLL_MS * 3); assert.equal(n, 3)
    clock.setVisible(false); clock.advance(POLL_MS * 5); assert.equal(n, 3, 'hidden tabs do not poll')
    clock.setVisible(true); clock.advance(1000); assert.equal(n, 4, 'returning to the tab refreshes')
  })
  await test('fallback: a refused channel is dropped after repeated errors and polling continues', async () => {
    const rt = fakeRealtime(), clock = fakeEnvironment({ createClient: () => rt.client })
    const updates = createAdminUpdates(clock.env)
    let n = 0
    updates.subscribe(() => n++)
    await settle()
    rt.status('CHANNEL_ERROR'); rt.status('TIMED_OUT'); assert.equal(rt.removed, 0)
    rt.status('CHANNEL_ERROR'); assert.equal(rt.removed, 1)
    clock.advance(POLL_MS); assert.equal(n, 1); assert.equal(updates.isLive(), false)
  })
  await test('fallback: a missing or failing realtime client never breaks the screen', async () => {
    for (const createClient of [() => { throw new Error('no environment') }, () => ({ realtime: { setAuth: async () => { throw new Error('no session') } } })]) {
      const clock = fakeEnvironment({ createClient })
      let n = 0
      createAdminUpdates(clock.env).subscribe(() => { n++; throw new Error('screen error') })
      await settle(); clock.advance(POLL_MS * 2); assert.equal(n, 2)
    }
  })
  await test('live: leaving before authorization finishes opens no channel', async () => {
    const rt = fakeRealtime(), clock = fakeEnvironment({ createClient: () => rt.client })
    createAdminUpdates(clock.env).subscribe(() => {})()
    await settle(); assert.equal(rt.created.length, 0)
  })

  /* ═══ Signal sender ═══ */
  await test('signal: server credentials, private topic, empty payload; failure and missing configuration are silent', async () => {
    const calls = []
    const sender = (env, fetch) => createLoader({ env, fetch })('src/lib/notifications/realtime-signal.ts').signalAdminNotification
    assert.equal(await sender(ENV, async (url, init) => { calls.push({ url, init }); return { ok: true } })(), true)
    assert.equal(calls[0].init.headers.apikey, 'fictional-service-key')
    assert.deepEqual(JSON.parse(calls[0].init.body).messages[0], { topic: 'admin:notifications', event: 'changed', payload: {}, private: true })
    assert.equal(await sender(ENV, async () => { throw new Error('offline') })(), false)
    assert.equal(await sender(ENV, async () => ({ ok: false }))(), false)
    assert.equal(await sender({}, async () => { throw new Error('must not be called') })(), false)
  })

  /* ═══ Validation ═══ */
  const model = load('src/lib/appointments/model.ts')
  await test('model: search text cannot carry filter syntax; unsafe links and bad input are refused', () => {
    assert.equal(model.sanitizeSearch('a),status.eq.canceled,("b"%*\\'), 'a status.eq.canceled b')
    assert.equal(model.sanitizeSearch('Zoë O\'Brien  jo@example.test'), 'Zoë O Brien jo@example.test')
    assert.equal(model.sanitizeSearch('x'.repeat(200)).length, 80)
    for (const bad of ['javascript:alert(1)', 'http://example.test', 'https://exa mple.test', 'https://x.test/"onload', '', null]) assert.equal(model.safeHttpsUrl(bad), null, String(bad))
    for (const body of [null, [], {}, { expected_internal_updated_at: null }, { status: 'canceled', expected_internal_updated_at: null }, { outcome: 'won', expected_internal_updated_at: null },
      { internal_notes: 'x'.repeat(5001), expected_internal_updated_at: null }, { follow_up_on: '2027-02-30', expected_internal_updated_at: null }, { follow_up_on: 'tomorrow', expected_internal_updated_at: null },
      { outcome: 'completed' }, { outcome: 'completed', expected_internal_updated_at: 'yesterday' }])
      assert.equal(model.parseInternalUpdate(body).ok, false, JSON.stringify(body)?.slice(0, 60))
    assert.deepEqual(model.parseInternalUpdate({ follow_up_on: '', expected_internal_updated_at: null }), { ok: true, update: { follow_up_on: null }, expected: null })
  })

  /* ═══ Routes ═══ */
  const db = await localDatabase()
  if (!db) {
    console.log(`PASS (${passed} checks): live updates, signal and validation. ROUTES SKIPPED: set PGLITE_PATH to run them against a local Postgres.`)
    return
  }
  await db.exec(sql('admin-appointments-01-forward.sql'))
  await db.query('insert into public.admin_users values ($1, true)', [ADMIN])
  const client = supabaseOver(db)
  const session = { user: { id: ADMIN }, twoFactor: true }
  const app = createLoader({
    env: ENV,
    logs: [],
    stubs: {
      '@supabase/supabase-js': { createClient: () => client },
      '@/lib/supabase-server': { createServerSupabaseClient: () => ({ auth: { getUser: async () => ({ data: { user: session.user } }) } }) },
      '@/lib/admin-2fa-cookie': { ADMIN_2FA_COOKIE_NAME: 'x', verifyAdmin2FACookie: async () => session.twoFactor },
      'next/headers': { cookies: () => ({ get: () => ({ value: 'cookie' }) }) },
    },
  })
  const listRoute = app('src/app/api/admin/appointments/route.ts')
  const itemRoute = app('src/app/api/admin/appointments/[id]/route.ts')
  const list = async (query = '') => { const r = await listRoute.GET(new Request(`https://hbeedigitals.com/api/admin/appointments${query}`)); return { status: r.status, headers: r.headers, json: await r.json() } }
  const get = async (id) => { const r = await itemRoute.GET(new Request('https://hbeedigitals.com'), { params: { id } }); return { status: r.status, json: await r.json() } }
  const patch = async (id, body) => { const r = await itemRoute.PATCH(new Request('https://hbeedigitals.com', { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }), { params: { id } }); return { status: r.status, json: await r.json() } }

  const parse = createLoader({ env: ENV })('src/lib/appointments/calendly-webhook.ts').parseCalendlyDelivery
  const apply = async (event, id, options) => {
    const { invitee } = parse(delivery(event, id, options))
    const r = await client.rpc('apply_calendly_event', { p_event: event, p_invitee: invitee, p_signed_at: new Date().toISOString() })
    assert.equal(r.error, null, r.error?.message)
    return r.data.appointment_id
  }
  const hours = (n) => new Date(Date.now() + n * 3600_000).toISOString()
  const slot = (n) => ({ start: hours(n), end: hours(n + 0.5) })
  const ids = {}
  ids.soon = await apply('invitee.created', 'SOON', { ...slot(24), name: 'Ada Example', email: 'ada@example.test' })
  ids.later = await apply('invitee.created', 'LATER', { ...slot(48), name: 'Bola Sample', email: 'bola@sample.test', answers: [{ question: 'Business name', answer: 'Northwind Test', position: 0 }] })
  ids.past = await apply('invitee.created', 'PAST', { ...slot(-72), name: 'Chidi Past' })
  await apply('invitee.created', 'GONE', slot(72)); ids.canceled = await apply('invitee.canceled', 'GONE', slot(72))
  ids.old = await apply('invitee.created', 'OLD', slot(96)); ids.moved = await apply('invitee.created', 'MOVED', { old: 'OLD', ...slot(120) })

  await test('access: signed out, no 2FA, non-admin and failed lookups are refused before any appointment is read', async () => {
    const cases = [
      [() => { session.user = null }, 401], [() => { session.twoFactor = false }, 401], [() => { session.user = { id: OUTSIDER } }, 403],
      [() => { client.state.failures['admin_users:select'] = 'XX000' }, 403],
    ]
    for (const [arrange, status] of cases) {
      session.user = { id: ADMIN }; session.twoFactor = true; delete client.state.failures['admin_users:select']
      arrange(); client.state.calls.length = 0
      for (const response of [await list(), await list('?summary=1'), await get(ids.soon), await patch(ids.soon, { outcome: 'completed', expected_internal_updated_at: null })]) {
        assert.equal(response.status, status)
        assert.ok(!JSON.stringify(response.json).includes('@'), 'no data in a refusal')
      }
      assert.ok(client.state.calls.every((c) => c.startsWith('admin_users')), client.state.calls.join())
    }
    session.user = { id: ADMIN }; session.twoFactor = true; delete client.state.failures['admin_users:select']
    assert.equal((await db.query("select count(*)::int as n from public.appointments where outcome <> 'pending'")).rows[0].n, 0)
  })
  await test('list: tabs, counts, ordering, private cache headers and explicit columns', async () => {
    let r = await list()
    assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(r.json.appointments.map((a) => a.id), [ids.soon, ids.later, ids.moved])
    assert.deepEqual(r.json.counts, { upcoming: 3, past: 1, canceled: 1, rescheduled: 1 })
    assert.deepEqual(r.json.summary, { upcoming: 3, awaitingOutcome: 1, followUpDue: 0, retentionOverdue: 0, failedDeliveries: 0 })
    assert.ok(!('calendly_invitee_uri' in r.json.appointments[0]) && !('internal_notes' in r.json.appointments[0]))
    for (const [view, expected] of [['past', ids.past], ['canceled', ids.canceled], ['rescheduled', ids.old]])
      assert.deepEqual((await list(`?view=${view}`)).json.appointments.map((a) => a.id), [expected], view)
    r = await list('?summary=1'); assert.deepEqual(Object.keys(r.json), ['summary'])
  })
  await test('list: search by name, email or business; injected filter syntax is only text', async () => {
    for (const [q, expected] of [['ada', [ids.soon]], ['SAMPLE.TEST', [ids.later]], ['northwind', [ids.later]], ['nobody', []]])
      assert.deepEqual((await list(`?q=${encodeURIComponent(q)}`)).json.appointments.map((a) => a.id), expected, q)
    const r = await list(`?q=${encodeURIComponent('zz",status.neq."x')}`)
    assert.equal(r.status, 200); assert.deepEqual(r.json.appointments, [])
  })
  await test('list: unsupported input is refused; a page past the end is empty', async () => {
    for (const q of ['?view=all', '?outcome=won', '?page=0', '?page=abc', '?page=1e9']) assert.equal((await list(q)).status, 400, q)
    const r = await list('?page=9'); assert.deepEqual([r.status, r.json.appointments.length, r.json.total], [200, 0, 3])
  })
  await test('update: outcome, notes and follow-up are saved with who and when', async () => {
    const r = await patch(ids.past, { outcome: 'follow_up', internal_notes: 'Wants a checkout review.', follow_up_on: '2026-01-05', expected_internal_updated_at: null })
    assert.equal(r.status, 200, JSON.stringify(r.json))
    assert.deepEqual([r.json.appointment.outcome, r.json.appointment.internal_notes, r.json.appointment.follow_up_on, r.json.appointment.status], ['follow_up', 'Wants a checkout review.', '2026-01-05', 'scheduled'])
    assert.ok(!('internal_updated_by' in r.json.appointment))
    assert.equal((await db.query('select internal_updated_by from public.appointments where id = $1', [ids.past])).rows[0].internal_updated_by, ADMIN)
    let l = await list('?follow_up=due'); assert.deepEqual(l.json.appointments.map((a) => a.id), [ids.past]); assert.equal(l.json.summary.followUpDue, 1); assert.equal(l.json.summary.awaitingOutcome, 0)
    l = await list('?view=past&outcome=follow_up'); assert.equal(l.json.total, 1)
    l = await list('?view=past&outcome=completed'); assert.equal(l.json.total, 0)
  })
  await test('update: a stale version is a conflict; the current version saves', async () => {
    const stale = await patch(ids.past, { internal_notes: 'overwrite', expected_internal_updated_at: null })
    assert.deepEqual([stale.status, stale.json.code], [409, 'conflict'])
    const version = (await get(ids.past)).json.appointment.internal_updated_at
    // A Calendly change in between does not count as someone else editing the notes.
    await apply('invitee.canceled', 'PAST', slot(-72))
    const fresh = await patch(ids.past, { outcome: 'completed', follow_up_on: null, expected_internal_updated_at: version })
    assert.equal(fresh.status, 200, JSON.stringify(fresh.json))
    assert.deepEqual([fresh.json.appointment.status, fresh.json.appointment.internal_notes, fresh.json.appointment.follow_up_on], ['canceled', 'Wants a checkout review.', null])
  })
  await test('update: Calendly fields cannot be edited; bad ids and bodies are refused', async () => {
    for (const body of [{ status: 'scheduled' }, { starts_at: hours(1) }, { invitee_email: 'x@example.test' }, { outcome: 'completed', internal_updated_by: OUTSIDER }]) {
      assert.equal((await patch(ids.soon, { ...body, expected_internal_updated_at: null })).status, 400, JSON.stringify(body))
    }
    assert.equal((await patch(ids.soon, '{bad')).status, 400)
    assert.equal((await patch('not-an-id', {})).status, 404)
    assert.equal((await patch('99999999-9999-4999-8999-999999999999', { outcome: 'completed', expected_internal_updated_at: null })).status, 404)
    assert.equal((await get('99999999-9999-4999-8999-999999999999')).status, 404)
  })
  await test('detail: reschedule links in both directions, provider URIs not exposed', async () => {
    const old = (await get(ids.old)).json, moved = (await get(ids.moved)).json
    assert.deepEqual([old.next.id, old.previous, moved.previous.id, moved.next], [ids.moved, null, ids.old, null])
    assert.ok(!JSON.stringify(moved).includes('api.calendly.com') && !JSON.stringify(moved).includes(inviteeUri('MOVED')))
  })
  const failureList = app('src/app/api/admin/appointments/delivery-failures/route.ts')
  const failureItem = app('src/app/api/admin/appointments/delivery-failures/[id]/route.ts')
  const failuresOpen = async () => { const r = await failureList.GET(); return { status: r.status, json: await r.json() } }
  const act = async (id, body) => { const r = await failureItem.POST(new Request('https://hbeedigitals.com', { method: 'POST', body: JSON.stringify(body) }), { params: { id } }); return { status: r.status, json: await r.json() } }
  const remove = async (id, body = { confirm: 'delete' }) => { const r = await itemRoute.DELETE(new Request('https://hbeedigitals.com', { method: 'DELETE', body: JSON.stringify(body) }), { params: { id } }); return { status: r.status, json: await r.json() } }
  const store = async (raw, reason = 'database_rejected') => (await db.query('select public.record_calendly_failure($1, $2, $3, null, $4, now()) as r', [require('node:crypto').createHash('sha256').update(raw).digest('hex'), reason, 'invitee.created', Buffer.from(raw).toString('base64')])).rows[0].r.id

  await test('access: the new recovery and deletion routes are admin only', async () => {
    const id = await store('{"gate":1}')
    for (const [arrange, status] of [[() => { session.user = null }, 401], [() => { session.twoFactor = false }, 401], [() => { session.user = { id: OUTSIDER } }, 403]]) {
      session.user = { id: ADMIN }; session.twoFactor = true; arrange(); client.state.calls.length = 0
      for (const r of [await failuresOpen(), await act(id, { action: 'retry' }), await act(id, { action: 'handled', note: 'done by hand' }), await remove(ids.past)]) assert.equal(r.status, status)
      assert.ok(client.state.calls.every((c) => c.startsWith('admin_users')), client.state.calls.join())
    }
    session.user = { id: ADMIN }; session.twoFactor = true
    await db.query('delete from public.appointment_delivery_failures')
  })
  await test('recovery: a held update is listed without its content, processed again, and its content removed', async () => {
    const raw = JSON.stringify(delivery('invitee.created', 'HELD', { ...slot(200), name: 'Held Person', email: 'held@example.test' }))
    const id = await store(raw)
    assert.equal((await list('?summary=1')).json.summary.failedDeliveries, 1)
    const open = (await failuresOpen()).json.failures
    assert.deepEqual([open.length, open[0].invitee_name, open[0].invitee_email, open[0].can_retry], [1, 'Held Person', 'held@example.test', true])
    assert.ok(!JSON.stringify(open).includes('payload') && !JSON.stringify(open).includes('Checkout'), 'stored content is not returned')
    client.state.failures['rpc:apply_calendly_event'] = '22021'
    assert.equal((await act(id, { action: 'retry' })).status, 422); assert.equal((await failuresOpen()).json.failures.length, 1)
    delete client.state.failures['rpc:apply_calendly_event']
    assert.deepEqual((await act(id, { action: 'retry' })).json, { ok: true })
    assert.equal((await db.query("select count(*)::int as n from public.appointments where invitee_name = 'Held Person'")).rows[0].n, 1)
    const row = (await db.query('select resolution, payload_base64, resolved_by from public.appointment_delivery_failures where id = $1', [id])).rows[0]
    assert.deepEqual(row, { resolution: 'processed', payload_base64: null, resolved_by: ADMIN })
    assert.equal((await act(id, { action: 'retry' })).status, 409); assert.equal((await failuresOpen()).json.failures.length, 0)
  })
  await test('recovery: unreadable or expired content can only be marked handled, with a note', async () => {
    const id = await store('{not json', 'envelope')
    assert.equal((await act(id, { action: 'retry' })).json.code, 'unreadable')
    await db.query('update public.appointment_delivery_failures set payload_base64 = null where id = $1', [id])
    assert.equal((await act(id, { action: 'retry' })).status, 410)
    for (const body of [{ action: 'handled' }, { action: 'handled', note: 'ok' }, { action: 'drop' }, null]) assert.equal((await act(id, body)).status, 400, JSON.stringify(body))
    assert.equal((await act(id, { action: 'handled', note: 'Added to the calendar by hand' })).status, 200)
    assert.equal((await act(id, { action: 'handled', note: 'Added to the calendar by hand' })).status, 409)
    assert.equal((await act('99999999-9999-4999-8999-999999999999', { action: 'retry' })).status, 404)
  })
  await test('retention: a hold needs a written reason and a review date within a year', async () => {
    const version = (await get(ids.old)).json.appointment.internal_updated_at
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
    for (const [reason, until] of [['short', day(30)], ['Became a client; contract records', day(0)], ['Became a client; contract records', day(500)], ['Became a client; contract records', null], [null, day(30)], ['Became a client; contract records', 'next year']])
      assert.equal((await patch(ids.old, { retention_hold_reason: reason, retention_hold_until: until, expected_internal_updated_at: version })).status, 400, `${reason} ${until}`)
    const saved = await patch(ids.old, { retention_hold_reason: 'Became a client; contract records', retention_hold_until: day(300), expected_internal_updated_at: version })
    assert.equal(saved.status, 200, JSON.stringify(saved.json))
    assert.deepEqual([saved.json.appointment.retention_hold_until, Boolean(saved.json.appointment.retention_hold_set_at)], [day(300), true])
    const cleared = await patch(ids.old, { retention_hold_reason: null, retention_hold_until: null, expected_internal_updated_at: saved.json.appointment.internal_updated_at })
    assert.deepEqual([cleared.status, cleared.json.appointment.retention_hold_reason, cleared.json.appointment.retention_hold_set_at], [200, null, null])
  })
  await test('retention: overdue records are surfaced when cleanup has not run; holds are not counted', async () => {
    await db.query("update public.appointments set starts_at = now() - interval '14 months', ends_at = now() - interval '14 months' + interval '30 minutes' where id = $1", [ids.old])
    assert.equal((await list('?summary=1')).json.summary.retentionOverdue, 1)
    await db.query("update public.appointments set retention_hold_reason = 'Open dispute about scope', retention_hold_until = current_date + 10 where id = $1", [ids.old])
    assert.equal((await list('?summary=1')).json.summary.retentionOverdue, 0)
    await db.query("update public.appointments set retention_hold_until = current_date - 10 where id = $1", [ids.old])
    assert.equal((await list('?summary=1')).json.summary.retentionOverdue, 1)
  })
  await test('deletion on request: confirmation required, upcoming calls refused, record and notifications removed', async () => {
    assert.equal((await remove(ids.old, {})).status, 400); assert.equal((await remove(ids.soon)).json.code, 'upcoming')
    assert.deepEqual((await remove(ids.old)).json, { ok: true }); assert.equal((await get(ids.old)).status, 404); assert.equal((await remove(ids.old)).status, 404)
  })

  await test('setup: a database without the migration says so instead of showing an empty list or zeros', async () => {
    client.state.failures['appointments:select'] = 'PGRST205'
    for (const r of [await list(), await list('?summary=1'), await get(ids.soon)]) assert.deepEqual([r.status, r.json.code], [503, 'not_set_up'])
    client.state.failures['appointments:select'] = '57014'
    assert.equal((await list()).status, 500)
    delete client.state.failures['appointments:select']
  })

  await db.close()
  console.log(`PASS (${passed} checks): live updates and polling fallback, signal sender, validation, admin gate on every appointment route, list / search / filters, follow-up updates with conflict detection (local Postgres)`)
})().catch((error) => { console.error(error); process.exit(1) })
