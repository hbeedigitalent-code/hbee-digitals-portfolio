// Fictional Calendly deliveries and a throwaway local Postgres for the appointment tests. No network, no real data.
// The database engine (PGlite) is optional and not a project dependency: point PGLITE_PATH at an installed copy.
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const sql = (name) => fs.readFileSync(path.join(root, 'scripts', name), 'utf8')

const API = 'https://api.calendly.com'
const eventUri = (id) => `${API}/scheduled_events/${id}`
const inviteeUri = (id) => `${API}/scheduled_events/EV-${id}/invitees/IN-${id}`

/** A raw delivery shaped like Calendly's documented invitee payload. */
function delivery(event, id, { old, next, rescheduled = false, start = '2027-03-02T14:00:00.000000Z', end = '2027-03-02T14:30:00.000000Z', answers, tracking, cancellation, name = 'Sample Prospect', email = 'prospect@example.test', location } = {}) {
  return {
    event,
    created_at: '2027-03-01T10:00:00.000000Z',
    created_by: `${API}/users/EXAMPLE`,
    payload: {
      uri: inviteeUri(id),
      event: eventUri(`EV-${id}`),
      name,
      email,
      status: event === 'invitee.canceled' ? 'canceled' : 'active',
      timezone: 'America/New_York',
      rescheduled,
      old_invitee: old ? inviteeUri(old) : null,
      new_invitee: next ? inviteeUri(next) : null,
      cancel_url: `https://calendly.com/cancellations/${id}`,
      reschedule_url: `https://calendly.com/reschedulings/${id}`,
      text_reminder_number: '+15550000000',
      questions_and_answers: answers ?? [
        { question: 'Business name', answer: 'Example Goods Co', position: 0 },
        { question: 'Website URL', answer: 'https://shop.example.test', position: 1 },
        { question: 'What would you like to talk about?', answer: 'Checkout drop-off', position: 2 },
      ],
      tracking: tracking ?? { utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'december', utm_content: null, utm_term: null, salesforce_uuid: null },
      ...(event === 'invitee.canceled' ? { cancellation: cancellation ?? { canceled_by: 'Sample Prospect', reason: 'Schedule conflict', canceler_type: 'invitee', created_at: '2027-03-01T12:00:00.000000Z' } } : {}),
      scheduled_event: {
        uri: eventUri(`EV-${id}`),
        name: 'Hbee Digitals — Growth Discovery Call',
        status: event === 'invitee.canceled' ? 'canceled' : 'active',
        start_time: start,
        end_time: end,
        location: location ?? { type: 'google_conference', status: 'pushed', join_url: 'https://meet.google.com/abc-defg-hij' },
      },
    },
  }
}

function pgliteEntry() {
  const configured = process.env.PGLITE_PATH
  if (configured) return pathToFileURL(path.join(configured, 'dist', 'index.js')).href
  try {
    return pathToFileURL(require.resolve('@electric-sql/pglite')).href
  } catch {
    return null
  }
}

/** A local database with only the surrounding objects the migration expects (stand-ins, not production definitions). */
async function localDatabase() {
  const entry = pgliteEntry()
  if (!entry) return null
  const { PGlite } = await import(entry)
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('test.uid', true), ''))::uuid $$;
    create table public.admin_users (user_id uuid primary key, is_active boolean not null);
    create table public.clients (id uuid primary key default gen_random_uuid(), user_id uuid);
    insert into public.clients (id, user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), (gen_random_uuid(), null);
    create function public.current_client_id() returns uuid language sql stable security definer set search_path = public as $$
      select id from public.clients where user_id = auth.uid() $$;
    create table public.notifications (
      id uuid primary key default gen_random_uuid(), recipient_scope text, recipient_id uuid, type text, title text, message text, link text,
      entity_type text, entity_id uuid, idempotency_key text, user_id uuid, user_type text, read boolean, read_at timestamptz, created_at timestamptz default now(),
      updated_at timestamptz default now());
    create unique index notifications_key on public.notifications (idempotency_key) where idempotency_key is not null;
    -- Production has a trigger of this name. Its body here is the usual form, NOT a copy of the production function.
    create function public.update_updated_at_column() returns trigger language plpgsql as $$
    BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
    END;
    $$;
    create trigger update_notifications_updated_at before update on public.notifications
      for each row execute function public.update_updated_at_column();
    create table public.email_events (
      id uuid primary key default gen_random_uuid(), event_key text unique, template_slug text, recipient_email text, recipient_name text, payload jsonb,
      status text, attempts integer, max_attempts integer, next_attempt_at timestamptz default now(), claim_token uuid, last_error text);
    create function public.claim_email_event(p uuid) returns jsonb language sql as $$ select '{}'::jsonb $$;
    create function public.record_email_event_attempt(p uuid) returns boolean language sql as $$ select true $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    -- As on Supabase: browser roles hold table privileges and row level security decides what they see.
    grant select, insert, update, delete on public.notifications to anon, authenticated, service_role;
    grant select on public.admin_users to authenticated, service_role;
    alter table public.notifications enable row level security;
    create policy notifications_admin_read on public.notifications for select to authenticated
      using (recipient_scope = 'admin' and exists (select 1 from public.admin_users a where a.user_id = auth.uid() and a.is_active));
    create policy notifications_client_read on public.notifications for select to authenticated
      using (recipient_scope = 'client' and recipient_id = public.current_client_id());
  `)
  return db
}

/**
 * The subset of the Supabase query builder the appointment code uses, running real SQL on the local database.
 * Rows come back through to_jsonb, so dates and timestamps look the way the REST API returns them.
 * `state.failures['table:operation']` / `state.failures['rpc:name']` force an error code. `state.calls` records access.
 */
function supabaseOver(db, state = { failures: {}, calls: [] }) {
  const ident = (name) => {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`unexpected identifier: ${name}`)
    return `"${name}"`
  }
  const encode = (value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : value)
  const columns = (list) => (list.trim() === '*' ? '*' : list.split(',').map((c) => ident(c.trim())).join(', '))
  const failure = (key) => (state.failures[key] ? { data: null, count: null, error: { code: state.failures[key], message: 'forced' } } : null)
  const pgError = (error) => ({ data: null, count: null, error: { code: error.code, message: error.message } })

  function from(table) {
    const q = { op: 'select', cols: '*', where: [], order: [], params: [], limit: null, offset: null, single: null, count: null, head: false, values: null, returning: false }
    const bind = (value) => { q.params.push(encode(value)); return `$${q.params.length}` }
    const compare = (operator) => (column, value) => { q.where.push([`${ident(column)} ${operator} `, value]); return builder }
    const builder = {
      select(cols = '*', options = {}) { q.cols = cols; if (q.op !== 'select') q.returning = true; q.count = options.count ?? q.count; q.head = options.head === true; return builder },
      insert(values) { q.op = 'insert'; q.values = values; return builder },
      update(values) { q.op = 'update'; q.values = values; return builder },
      eq: compare('='), neq: compare('<>'), gte: compare('>='), gt: compare('>'), lte: compare('<='), lt: compare('<'),
      is(column, value) { if (value !== null) throw new Error('only is(null) is supported'); q.where.push([`${ident(column)} is null`]); return builder },
      or(expression) {
        const parts = [...expression.matchAll(/([a-z_]+)\.ilike\."([^"]*)"(?:,|$)/g)]
        if (parts.map((m) => m[0]).join('') !== expression) throw new Error(`unsupported or(): ${expression}`)
        q.where.push(['(', null, parts.map((m) => [ident(m[1]), m[2]])])
        return builder
      },
      order(column, options = {}) { q.order.push(`${ident(column)} ${options.ascending === false ? 'desc' : 'asc'}`); return builder },
      limit(n) { q.limit = n; return builder },
      range(a, b) { q.offset = a; q.limit = b - a + 1; return builder },
      single() { q.single = 'single'; return builder },
      maybeSingle() { q.single = 'maybe'; return builder },
      then(resolve, reject) { return run().then(resolve, reject) },
    }
    async function run() {
      state.calls.push(`${table}:${q.op}`)
      const forced = failure(`${table}:${q.op}`)
      // As the real client behaves: a count-only (HEAD) request against a missing table reports no error and no count.
      if (forced) return q.head && ['PGRST205', '42P01'].includes(forced.error.code) ? { data: null, count: null, error: null } : forced
      try {
        q.params = []
        let assignments = ''
        let insert = ''
        if (q.op === 'update') assignments = Object.entries(q.values).map(([k, v]) => `${ident(k)} = ${bind(v)}`).join(', ')
        if (q.op === 'insert') insert = `(${Object.keys(q.values).map(ident).join(', ')}) values (${Object.values(q.values).map(bind).join(', ')})`
        const conditions = q.where.map(([text, value, any]) => {
          if (any) return `(${any.map(([column, pattern]) => `${column} ilike ${bind(pattern)}`).join(' or ')})`
          return text.endsWith('is null') ? text : text + bind(value)
        })
        const where = conditions.length ? ` where ${conditions.join(' and ')}` : ''
        if (q.op === 'select') {
          let count = null
          if (q.count) count = (await db.query(`select count(*)::int as n from public.${ident(table)}${where}`, q.params)).rows[0].n
          if (q.head) return { data: null, count, error: null }
          const page = `${q.order.length ? ` order by ${q.order.join(', ')}` : ''}${q.limit !== null ? ` limit ${Number(q.limit)}` : ''}${q.offset !== null ? ` offset ${Number(q.offset)}` : ''}`
          const result = await db.query(`select to_jsonb(x) as row from (select ${columns(q.cols)} from public.${ident(table)}${where}${page}) x`, q.params)
          return shape(result.rows.map((r) => r.row), count)
        }
        const statement = q.op === 'insert' ? `insert into public.${ident(table)} ${insert}` : `update public.${ident(table)} set ${assignments}${where}`
        const result = await db.query(`with r as (${statement} returning *) select to_jsonb(x) as row from (select ${q.returning ? columns(q.cols) : '*'} from r) x`, q.params)
        return q.returning ? shape(result.rows.map((r) => r.row), null) : { data: null, error: null }
      } catch (error) {
        return pgError(error)
      }
    }
    function shape(rows, count) {
      if (!q.single) return { data: rows, count, error: null }
      if (rows.length > 1 || (q.single === 'single' && rows.length !== 1)) return { data: null, count, error: { code: 'PGRST116', message: 'not a single row' } }
      return { data: rows[0] ?? null, count, error: null }
    }
    return builder
  }

  async function rpc(name, args) {
    state.calls.push(`rpc:${name}`)
    const forced = failure(`rpc:${name}`)
    if (forced) return forced
    // A test may script the answer of a function this stand-in does not implement.
    if (api.rpcOverride && name in api.rpcOverride) return { data: api.rpcOverride[name], error: null }
    try {
      if (name === 'apply_calendly_event') {
        const result = await db.query('select public.apply_calendly_event($1, $2::jsonb, $3) as r', [args.p_event, JSON.stringify(args.p_invitee), args.p_signed_at])
        return { data: result.rows[0].r, error: null }
      }
      if (name === 'record_calendly_failure') {
        const result = await db.query('select public.record_calendly_failure($1, $2, $3, $4, $5, $6) as r', [args.p_hash, args.p_reason, args.p_event, args.p_invitee_uri, args.p_payload_base64, args.p_signed_at])
        return { data: result.rows[0].r, error: null }
      }
      if (name === 'purge_expired_appointments') {
        const result = await db.query('select public.purge_expired_appointments($1) as r', [args.p_limit])
        return { data: result.rows[0].r, error: null }
      }
      if (name === 'erase_appointment') {
        const result = await db.query('select public.erase_appointment($1) as r', [args.p_id])
        return { data: result.rows[0].r, error: null }
      }
      // Stand-ins for the production outbox functions (not under test here).
      if (name === 'claim_email_event') {
        const result = await db.query("update public.email_events set status = 'processing', claim_token = gen_random_uuid() where id = $1 and status = 'pending' returning claim_token", [args.p_event_id])
        return { data: result.rows[0] ? { claimed: true, claim_token: result.rows[0].claim_token } : { claimed: false }, error: null }
      }
      if (name === 'record_email_event_attempt') {
        const status = args.p_succeeded ? 'sent' : args.p_permanent ? 'dead' : 'pending'
        const result = await db.query(
          "update public.email_events set status = $3, attempts = attempts + 1, last_error = $4, next_attempt_at = now() + interval '5 minutes', claim_token = null where id = $1 and claim_token = $2 returning id",
          [args.p_event_id, args.p_claim_token, status, args.p_error],
        )
        return { data: result.rows.length === 1, error: null }
      }
      return { data: null, error: { code: 'PGRST202', message: 'unknown function' } }
    } catch (error) {
      return pgError(error)
    }
  }

  const api = { from, rpc, state }
  return api
}

/**
 * Loads application TypeScript in this process. `stubs` replaces imports by name; other `@/` and relative imports are
 * loaded from the source tree, and packages come from node_modules.
 */
function createLoader({ stubs = {}, env = {}, fetch: fetchStub, logs } = {}) {
  const ts = require('typescript')
  const cache = new Map()
  const record = (...parts) => logs?.push(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p) ?? String(p))).join(' '))
  const consoleStub = logs ? { log: record, info: record, warn: record, error: record, debug: record } : console
  const processStub = { env }
  const fetchImpl = fetchStub ?? (async () => { throw new Error('network access is not allowed in tests') })

  const locate = (base) => [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile())

  function load(file) {
    const full = path.isAbsolute(file) ? file : path.join(root, file)
    if (cache.has(full)) return cache.get(full).exports
    const output = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      fileName: full,
    }).outputText
    const module = { exports: {} }
    cache.set(full, module)
    const localRequire = (id) => {
      if (Object.prototype.hasOwnProperty.call(stubs, id)) return stubs[id]
      if (id.startsWith('@/') || id.startsWith('.')) {
        const target = locate(id.startsWith('@/') ? path.join(root, 'src', id.slice(2)) : path.resolve(path.dirname(full), id))
        if (!target) throw new Error(`cannot resolve ${id} from ${file}`)
        return load(target)
      }
      return require(id)
    }
    new Function('require', 'module', 'exports', 'process', 'console', 'fetch', output)(localRequire, module, module.exports, processStub, consoleStub, fetchImpl)
    return module.exports
  }
  return load
}

/** The signature header Calendly documents, for a fictional signing key. */
function sign(rawBody, key, timestamp = Math.floor(Date.now() / 1000)) {
  const digest = require('node:crypto').createHmac('sha256', key).update(`${timestamp}.`).update(rawBody).digest('hex')
  return `t=${timestamp},v1=${digest}`
}

module.exports = { root, sql, delivery, inviteeUri, eventUri, localDatabase, supabaseOver, createLoader, sign }
