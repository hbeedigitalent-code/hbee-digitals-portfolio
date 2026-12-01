// Consultation appointment migration: static guarantees always; real behavior against a local Postgres (PGlite) when
// available. WHAT IT DOES NOT PROVE: anything about the production database, its existing objects, or concurrency
// between two connections (the advisory locks are checked statically).
const assert = require('node:assert/strict')
const { sql, localDatabase, inviteeUri } = require('./appointments-fixtures.cjs')

const forward = sql('admin-appointments-01-forward.sql')
const code = (s) => s.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n')

/* ═══ Static ═══ */
const f = code(forward)
assert.match(forward, /DRAFT -- NOT EXECUTED/)
assert.match(f, /^\s*begin;/m); assert.match(f, /commit;\s*$/)
for (const table of ['appointments', 'appointment_webhook_events', 'appointment_delivery_failures']) {
  assert.match(f, new RegExp(`alter table public\\.${table} enable row level security;`))
  assert.match(f, new RegExp(`revoke all on public\\.${table} from public, anon, authenticated;`))
}
assert.ok(!/create policy/i.test(f), 'no policy on either table: server only')
assert.ok(!/grant[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i.test(f), 'nothing granted to browser roles')
assert.ok(!/security definer/i.test(f), 'no privilege-raising function')
assert.match(f, /pg_advisory_xact_lock\(hashtextextended\(v_lock, 0\)\)/); assert.match(f, /order by u loop/, 'locks are taken in a stable order')
assert.ok(!/payload\s+jsonb/i.test(f), 'processed deliveries store no payload')
assert.ok(!/\b(drop table|truncate)\b/i.test(f), 'the forward migration drops nothing')
// Outside the retention and erasure functions, the only delete is the gate removing its own probe row.
const outsideFunctions = f.replace(/create or replace function[\s\S]*?\$fn\$;/g, '')
assert.deepEqual(outsideFunctions.match(/delete from[^;]*;/gi), ['delete from public.notifications where id = v_probe;'])
for (const name of ['admin-appointments-00-preflight-readonly.sql', 'admin-appointments-03-verify-readonly.sql'])
  assert.ok(!/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\s+(into|from|table|policy|function|on|index|role)\b/i.test(code(sql(name)).replace(/'[^']*'/g, "''")), `${name} is read only`)
const realtime = code(sql('admin-appointments-04-realtime-forward.sql'))
assert.match(realtime, /for select to authenticated/); assert.ok(!/for (insert|all|update|delete)/i.test(realtime), 'browsers can only receive')
assert.match(realtime, /realtime\.topic\(\)\) = 'admin:notifications'/); assert.match(realtime, /a\.is_active/)

;(async () => {
  const db = await localDatabase()
  if (!db) {
    console.log('PASS (static only): appointment SQL guarantees. BEHAVIOR SKIPPED: set PGLITE_PATH to run it against a local Postgres.')
    return
  }
  const rows = async (query, params) => (await db.query(query, params)).rows
  const failures = (result) => result.filter((r) => r.result !== 'PASS')

  /* The access gate: if any browser role could read an Admin notification, nothing is installed. */
  const preflight = () => rows(sql('admin-appointments-00-preflight-readonly.sql'))
  const nothingInstalled = async (label) => {
    const left = (await rows("select to_regclass('public.appointments') as t, (select count(*)::int from public.notifications) as n"))[0]
    assert.deepEqual([left.t, left.n], [null, 0], label)
  }
  const leaks = [
    ['a signed-out visitor', "create policy leak on public.notifications for select to anon using (true)", /the anon role can read Admin notifications/, true],
    ['any signed-in user', "create policy leak on public.notifications for select to authenticated using (true)", /the authenticated role can read Admin notifications/, true],
    // Mentions ownership, so a text search accepts it: only the behavioural check finds that portal clients match.
    ['every portal client', "create policy leak on public.notifications for select to authenticated using (public.current_client_id() is not null)", /the authenticated role can read Admin notifications/, false],
  ]
  for (const [label, policy, message, textFinds] of leaks) {
    await db.exec(policy)
    if (textFinds) assert.ok(failures(await preflight()).some((r) => /read policy on notifications/.test(r.check_name)), `preflight flags ${label}`)
    await assert.rejects(db.exec(forward), message, label)
    await db.exec('rollback').catch(() => {})
    await db.exec('reset role; drop policy leak on public.notifications')
    await nothingInstalled(label)
  }
  await db.exec('alter table public.notifications disable row level security')
  await assert.rejects(db.exec(forward), /can read Admin notifications/, 'row level security off'); await db.exec('rollback').catch(() => {})
  await db.exec('reset role; alter table public.notifications enable row level security'); await nothingInstalled('rls off')

  assert.deepEqual(failures(await preflight()), [], 'preflight passes on a compatible database')

  /* The one accepted trigger: verified from its definition, and the same rule in both scripts */
  const rule = (text) => text.slice(text.indexOf('select 1 from pg_trigger t'), text.indexOf("end ?;?$'))") + 12).replace(/^\s+/gm, '')
  assert.ok(rule(forward).length > 400); assert.equal(rule(sql('admin-appointments-00-preflight-readonly.sql')), rule(forward), 'preflight and migration apply one rule')
  const triggerRow = async () => (await preflight()).find((r) => /updated_at maintenance/.test(r.check_name))
  assert.equal((await triggerRow()).result, 'PASS'); assert.match((await triggerRow()).detail, /update_notifications_updated_at BEFORE UPDATE ON public\.notifications.*NEW\.updated_at = NOW\(\); RETURN NEW;/)
  const original = (await rows("select pg_get_functiondef('public.update_updated_at_column()'::regprocedure) as d"))[0].d
  const useBody = (body) => db.exec(`create or replace function public.update_updated_at_column() returns trigger language plpgsql as $body$${body}$body$`)
  const useTrigger = (definition) => db.exec(`drop trigger if exists update_notifications_updated_at on public.notifications; ${definition}`)
  const standard = 'create trigger update_notifications_updated_at before update on public.notifications for each row execute function public.update_updated_at_column()'
  for (const body of [
    'begin new.updated_at := current_timestamp; return new; end',
    "BEGIN\n  -- keep the timestamp fresh\n  NEW.updated_at = timezone('utc'::text, now());\n  RETURN NEW;\nEND;",
    "begin /* maintenance */ new.updated_at = (now() at time zone 'utc'); return new; end;",
    'BEGIN NEW.updated_at = clock_timestamp(); RETURN NEW; END;',
  ]) { await useBody(body); assert.equal((await triggerRow()).result, 'PASS', body) }

  const refused = async (label) => {
    assert.equal((await triggerRow()).result, 'FAIL', label)
    await assert.rejects(db.exec(forward), /trigger that is not verified updated_at maintenance/, label)
    await db.exec('rollback').catch(() => {}); await nothingInstalled(label)
  }
  for (const body of [
    "begin new.updated_at = now(); perform pg_notify('x', new.message); return new; end",
    'begin new.updated_at = now(); delete from public.clients; return new; end',
    "begin new.updated_at = now(); /* note */ delete from public.clients; /* end */ return new; end",
    'begin new.read = true; new.updated_at = now(); return new; end',
    "begin new.updated_at = now() + interval '1 day'; return new; end",
    'begin new.updated_at = public.audit(); return new; end',
    'begin if true then new.updated_at = now(); end if; return new; end',
    'begin return new; end',
  ]) { await useBody(body); await refused(body) }
  await db.exec(original)
  for (const definition of [
    standard.replace('before update', 'before insert or update'),
    standard.replace('before update', 'before delete or update'),
    standard.replace('before update', 'after update'),
    standard.replace('for each row', 'for each statement'),
    standard.replace('trigger update_notifications_updated_at', 'trigger notifications_touch'),
    `${standard}; create trigger a_second_trigger after insert on public.notifications for each row execute function public.update_updated_at_column()`,
  ]) { await useTrigger(definition); await refused(definition); await db.exec('drop trigger if exists notifications_touch on public.notifications; drop trigger if exists a_second_trigger on public.notifications') }
  await useTrigger(standard); assert.equal((await triggerRow()).result, 'PASS')
  const triggerState = async () => rows("select pg_get_triggerdef(oid) as d, tgenabled from pg_trigger where tgrelid = 'public.notifications'::regclass and not tgisinternal")
  const triggerBefore = await triggerState()
  await db.exec(forward); await db.exec(forward)
  const verify = await rows(code(sql('admin-appointments-03-verify-readonly.sql')))
  assert.equal(verify.length, 7); assert.deepEqual(failures(verify), [])
  assert.deepEqual(await triggerState(), triggerBefore, 'the existing trigger is left exactly as it was')
  await db.query("insert into public.notifications (recipient_scope, type, updated_at) values ('admin', 'trigger-check', '2000-01-01')")
  await db.query("update public.notifications set read = true where type = 'trigger-check'")
  assert.ok((await rows("select updated_at > '2020-01-01' as moved from public.notifications where type = 'trigger-check'"))[0].moved, 'and still works')
  await db.query("delete from public.notifications where type = 'trigger-check'")
  assert.equal((await rows('select count(*)::int as n from public.notifications'))[0].n, 0, 'the probe row is gone')

  /* The function, run as the server role, with the normalized shape the application sends. */
  const row = (id, extra = {}) => ({
    invitee_uri: inviteeUri(id), event_uri: `https://api.calendly.com/scheduled_events/EV-${id}`, name: 'Sample Prospect', email: 'prospect@example.test',
    timezone: 'America/New_York', starts_at: '2027-03-02T14:00:00Z', ends_at: '2027-03-02T14:30:00Z', rescheduled: false, answers: [], ...extra,
  })
  const apply = async (event, invitee) => (await rows('select public.apply_calendly_event($1, $2::jsonb, now()) as r', [event, JSON.stringify(invitee)]))[0].r
  const one = async (id) => (await rows('select * from public.appointments where calendly_invitee_uri = $1', [inviteeUri(id)]))[0]
  const count = async () => Number((await rows('select count(*)::int as n from public.appointments'))[0].n)
  const done = (id, event) => db.query("update public.appointment_webhook_events set state = 'processed' where dedupe_key = $1", [`${event}:${inviteeUri(id)}`])
  await db.exec('set role service_role')

  // Booking, then the same delivery again (before and after the side effects finished).
  let r = await apply('invitee.created', row('A'))
  assert.equal(r.change, 'booked'); assert.equal(r.duplicate, false); assert.equal(r.state, 'received')
  r = await apply('invitee.created', row('A')); assert.deepEqual([r.duplicate, r.state, r.change], [true, 'received', 'booked'], 'unfinished work is reported so it can be completed')
  await done('A', 'invitee.created')
  r = await apply('invitee.created', row('A')); assert.deepEqual([r.duplicate, r.state], [true, 'processed'])
  assert.equal(await count(), 1)
  assert.deepEqual([(await one('A')).status, (await one('A')).outcome], ['scheduled', 'pending'])

  // Internal fields survive Calendly changes.
  await db.query("update public.appointments set internal_notes = 'call went long', outcome = 'follow_up', follow_up_on = '2027-03-09' where calendly_invitee_uri = $1", [inviteeUri('A')])
  r = await apply('invitee.canceled', row('A', { canceled_by: 'Sample Prospect', cancel_reason: 'Conflict', canceler_type: 'invitee' }))
  assert.equal(r.change, 'canceled')
  let a = await one('A')
  assert.deepEqual([a.status, a.cancel_reason, a.internal_notes, a.outcome], ['canceled', 'Conflict', 'call went long', 'follow_up']); assert.ok(a.canceled_at)
  r = await apply('invitee.canceled', row('A')); assert.equal(r.duplicate, true)

  // Reschedule, cancellation delivered first.
  await apply('invitee.created', row('B'))
  r = await apply('invitee.canceled', row('B', { rescheduled: true, new_invitee_uri: inviteeUri('C') }))
  assert.equal(r.change, 'none', 'the old half of a reschedule announces nothing'); assert.equal((await one('B')).status, 'rescheduled')
  r = await apply('invitee.created', row('C', { old_invitee_uri: inviteeUri('B') }))
  assert.equal(r.change, 'rescheduled')
  assert.equal((await one('C')).rescheduled_from_invitee_uri, inviteeUri('B')); assert.equal((await one('B')).rescheduled_to_invitee_uri, inviteeUri('C'))
  assert.equal((await one('C')).status, 'scheduled')

  // Reschedule, replacement delivered first.
  await apply('invitee.created', row('D'))
  r = await apply('invitee.created', row('E', { old_invitee_uri: inviteeUri('D') }))
  assert.equal(r.change, 'rescheduled'); assert.equal((await one('D')).status, 'rescheduled')
  r = await apply('invitee.canceled', row('D', { rescheduled: true, new_invitee_uri: inviteeUri('E') }))
  assert.equal(r.change, 'none'); assert.equal((await one('D')).status, 'rescheduled'); assert.equal((await one('E')).status, 'scheduled')

  // Replacement without old_invitee, after its cancellation partner named it.
  await apply('invitee.created', row('F'))
  await apply('invitee.canceled', row('F', { rescheduled: true, new_invitee_uri: inviteeUri('G') }))
  r = await apply('invitee.created', row('G'))
  assert.equal(r.change, 'rescheduled'); assert.equal((await one('G')).rescheduled_from_invitee_uri, inviteeUri('F'))

  // Cancellation before the booking ever arrived: recorded as canceled, and never revived.
  r = await apply('invitee.canceled', row('H', { cancel_reason: 'Early' }))
  assert.equal(r.change, 'canceled'); assert.equal((await one('H')).status, 'canceled')
  r = await apply('invitee.created', row('H'))
  assert.equal(r.change, 'none'); assert.equal((await one('H')).status, 'canceled'); assert.equal((await rows('select count(*)::int as n from public.appointments where calendly_invitee_uri = $1', [inviteeUri('H')]))[0].n, 1)

  // Chain I -> J -> K delivered far out of order: only K stays scheduled, and J never announces itself.
  await apply('invitee.created', row('K', { old_invitee_uri: inviteeUri('J') }))
  r = await apply('invitee.created', row('J', { old_invitee_uri: inviteeUri('I') }))
  assert.equal(r.change, 'none'); assert.equal((await one('J')).status, 'rescheduled')
  r = await apply('invitee.created', row('I'))
  assert.equal(r.change, 'none'); assert.equal((await one('I')).status, 'rescheduled'); assert.equal((await one('K')).status, 'scheduled')

  // Cancel the replacement afterwards: an ordinary cancellation.
  r = await apply('invitee.canceled', row('C')); assert.equal(r.change, 'canceled')

  // Rejections.
  await assert.rejects(apply('invitee.no_show', row('Z')), /unsupported event/)
  await assert.rejects(apply('invitee.created', row('Z', { ends_at: '2027-03-02T13:00:00Z' })), /appointments_time_order/)
  await assert.rejects(apply('invitee.created', row('Z', { meeting_url: 'javascript:alert(1)' })), /violates check constraint/)
  assert.equal(await one('Z'), undefined, 'a rejected delivery leaves no row')
  assert.equal((await rows("select count(*)::int as n from public.appointment_webhook_events where dedupe_key like '%IN-Z'"))[0].n, 0, 'and no processed marker')

  /* Failed deliveries: one row per body, repeats counted */
  const hash = 'a'.repeat(64)
  const record = async () => (await rows('select public.record_calendly_failure($1, $2, $3, $4, $5, now()) as r', [hash, 'times', 'invitee.created', inviteeUri('F1'), 'e30=']))[0].r
  const first = await record(), second = await record()
  assert.deepEqual([first.id, first.resolved, second.id], [second.id, false, first.id])
  assert.equal((await rows('select attempts from public.appointment_delivery_failures'))[0].attempts, 2)
  await assert.rejects(db.query("update public.appointment_delivery_failures set resolved_at = now()"), /appointment_failures_resolved_complete/)

  /* Retention: 12 months after the call, unless a documented hold is in force */
  await db.exec('delete from public.appointments; delete from public.appointment_webhook_events; delete from public.appointment_delivery_failures')
  const ago = (months, days = 0) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - months); d.setUTCDate(d.getUTCDate() - days); return d }
  const old = async (id, months, days) => {
    const start = ago(months, days), end = new Date(start.getTime() + 1800000)
    const made = await apply('invitee.created', row(id, { starts_at: start.toISOString(), ends_at: end.toISOString() }))
    await db.query("insert into public.notifications (recipient_scope, type, title, message, entity_type, entity_id, idempotency_key) values ('admin', 'appointment_booked', 't', 'Sample Prospect', 'appointment', $1, $2)", [made.appointment_id, id])
    return made.appointment_id
  }
  const expired = await old('OLD1', 13), almost = await old('NEW1', 11, 20), held = await old('HELD', 14), lapsed = await old('LAPSED', 14)
  const recent = await old('NOW1', 0, 1)
  await db.query("update public.appointments set retention_hold_reason = 'Became a client; contract records', retention_hold_until = current_date + 30 where id = $1", [held])
  await db.query("update public.appointments set retention_hold_reason = 'Dispute that has since closed', retention_hold_until = current_date - 1 where id = $1", [lapsed])
  await db.query("insert into public.notifications (recipient_scope, type, title, message, entity_type, entity_id, idempotency_key) values ('admin', 'x', 't', 'unrelated', 'project', $1, 'other')", [expired])
  await assert.rejects(db.query("update public.appointments set retention_hold_reason = 'Became a client; contract records' where id = $1", [recent]), /appointments_hold_complete/, 'a hold needs a review date')
  await assert.rejects(db.query("update public.appointments set retention_hold_reason = 'because', retention_hold_until = current_date + 30 where id = $1", [recent]), /violates check constraint/, 'a hold needs a real reason')
  await db.query("insert into public.appointment_delivery_failures (delivery_hash, reason, payload_base64, received_at) values ($1, 'times', 'e30=', now() - interval '31 days'), ($2, 'times', 'e30=', now()), ($3, 'times', null, now() - interval '13 months')", ['b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64)])
  const purge = async () => (await rows('select public.purge_expired_appointments(500) as r'))[0].r
  const result = await purge()
  assert.deepEqual([result.deleted, result.notifications_deleted, result.failure_contents_cleared], [2, 2, 1])
  assert.deepEqual((await rows('select id from public.appointments order by id')).map((r) => r.id).sort(), [almost, held, recent].sort())
  assert.equal((await rows("select count(*)::int as n from public.appointment_webhook_events where dedupe_key like '%IN-OLD1' or dedupe_key like '%IN-LAPSED'"))[0].n, 0)
  assert.equal((await rows("select count(*)::int as n from public.notifications where entity_type = 'project'"))[0].n, 1, 'other notifications are untouched')
  assert.deepEqual((await rows('select payload_base64 from public.appointment_delivery_failures order by delivery_hash')).map((r) => r.payload_base64), [null, 'e30='])
  assert.equal((await purge()).deleted, 0, 'repeating changes nothing')

  /* Deletion on request */
  const upcomingStart = new Date(Date.now() + 86400000)
  const upcoming = (await apply('invitee.created', row('UP', { starts_at: upcomingStart.toISOString(), ends_at: new Date(upcomingStart.getTime() + 1800000).toISOString() }))).appointment_id
  const erase = async (id) => (await rows('select public.erase_appointment($1) as r', [id]))[0].r
  assert.equal(await erase(upcoming), 'upcoming'); assert.equal(await erase('99999999-9999-4999-8999-999999999999'), 'not_found')
  assert.equal(await erase(recent), 'deleted')
  assert.equal((await rows('select count(*)::int as n from public.notifications where entity_id = $1', [recent]))[0].n, 0)
  const replay = await apply('invitee.created', row('NOW1'))
  assert.deepEqual([replay.duplicate, replay.appointment_id], [true, null], 'a late redelivery does not recreate a deleted record')
  assert.equal(await one('NOW1'), undefined)
  await db.exec("update public.appointment_webhook_events set received_at = now() - interval '31 days' where appointment_id is null"); await purge()
  assert.equal((await rows("select count(*)::int as n from public.appointment_webhook_events where appointment_id is null"))[0].n, 0, 'markers go after 30 days')

  // Browser roles get nothing.
  await db.exec('reset role')
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(db.query('select * from public.appointments'), /permission denied/, role)
    await assert.rejects(db.query("update public.appointments set outcome = 'completed'"), /permission denied/, role)
    await assert.rejects(db.query('select * from public.appointment_webhook_events'), /permission denied/, role)
    await assert.rejects(db.query('select * from public.appointment_delivery_failures'), /permission denied/, role)
    for (const call of ["public.record_calendly_failure('x', 'y', null, null, null, now())", 'public.purge_expired_appointments(1)', "public.erase_appointment('99999999-9999-4999-8999-999999999999')"])
      await assert.rejects(db.query(`select ${call}`), /permission denied/, `${role} ${call}`)
    await assert.rejects(apply('invitee.created', row('Y')), /permission denied/, role)
    await db.exec('reset role')
  }

  /* Realtime receive policy */
  await db.exec(`
    create schema realtime;
    create table realtime.messages (extension text);
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic', true) $$;
    grant usage on schema realtime to authenticated, anon;
    grant select, insert on realtime.messages to authenticated, anon;
    insert into realtime.messages (extension) values ('broadcast');
    insert into public.admin_users values ('11111111-1111-4111-8111-111111111111', true), ('22222222-2222-4222-8222-222222222222', false);
  `)
  await db.exec(sql('admin-appointments-04-realtime-forward.sql'))
  const visible = async (role, uid, topic) => {
    await db.exec(`select set_config('test.uid', '${uid}', false); select set_config('test.topic', '${topic}', false); set role ${role}`)
    const n = (await rows('select count(*)::int as n from realtime.messages'))[0].n
    await db.exec('reset role')
    return n
  }
  assert.equal(await visible('authenticated', '11111111-1111-4111-8111-111111111111', 'admin:notifications'), 1, 'active admin receives')
  assert.equal(await visible('authenticated', '22222222-2222-4222-8222-222222222222', 'admin:notifications'), 0, 'inactive admin does not')
  assert.equal(await visible('authenticated', '33333333-3333-4333-8333-333333333333', 'admin:notifications'), 0, 'a client does not')
  assert.equal(await visible('authenticated', '11111111-1111-4111-8111-111111111111', 'other'), 0, 'no other topic')
  assert.equal(await visible('anon', '', 'admin:notifications'), 0, 'anonymous receives nothing')
  await db.exec("set role authenticated"); await assert.rejects(db.query("insert into realtime.messages (extension) values ('broadcast')"), /row-level security/, 'no browser can send'); await db.exec('reset role')
  await db.exec(sql('admin-appointments-05-realtime-rollback.sql'))
  assert.equal(await visible('authenticated', '11111111-1111-4111-8111-111111111111', 'admin:notifications'), 0)

  /* Rollback guard */
  await assert.rejects(db.exec(sql('admin-appointments-02-rollback.sql')), /appointment row\(s\) exist/)
  await db.exec('rollback').catch(() => {})
  assert.ok((await count()) > 0, 'refused rollback changed nothing')
  assert.ok((await rows("select to_regclass('public.appointment_delivery_failures') as t"))[0].t)
  await db.exec("set hbee.confirm_drop_appointments = 'yes'")
  await db.exec(sql('admin-appointments-02-rollback.sql'))
  const gone = (await rows("select to_regclass('public.appointments') as t, to_regclass('public.appointment_webhook_events') as e, to_regclass('public.appointment_delivery_failures') as d, to_regprocedure('public.erase_appointment(uuid)') as f"))[0]
  assert.deepEqual(Object.values(gone), [null, null, null, null])
  assert.deepEqual(await triggerState(), triggerBefore, 'rollback leaves it too')

  await db.close()
  console.log('PASS: appointment SQL - notification access gate, preflight, idempotent migration, verify, booking / duplicate / cancel / reschedule (both orders) / out-of-order, internal fields preserved, failed-delivery records, 12-month retention with holds, deletion on request, server-only access, receive-only admin signal, guarded rollback (local Postgres)')
})().catch((error) => { console.error(error); process.exit(1) })
