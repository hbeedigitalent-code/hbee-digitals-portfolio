// A LOCAL stand-in for Supabase (REST, RPC, Storage, auth user lookup) on top of a throwaway PostgreSQL, so the real site
// code and the real @supabase/supabase-js client can be tested end to end. TEST ONLY. It binds to 127.0.0.1 and its
// database connection is refused unless it is local. Roles are real: each request runs as anon, authenticated or service_role.
const http = require('node:http')
const crypto = require('node:crypto')

const KEYS = { anon: 'local-anon-key', service: 'local-service-key' }
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error('bad identifier'), { code: 'PGRST100' }); return `"${s}"` }
const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
const BUCKETS = { 'blog-staging': { public: false }, 'blog-publishing': { public: true } }
const MIMES = ['image/jpeg', 'image/png', 'image/webp']

async function createStub({ pg, connection, users = new Map() }) {
  if (!['127.0.0.1', 'localhost'].includes(connection.host)) throw new Error('refusing a non-local database')
  const pool = new pg.Pool({ ...connection, max: 6 })
  const objects = new Map(), tokens = new Map(), calls = []
  /** Test hooks: throw or answer before the real handler. */
  const faults = { rpcBefore: null, rpcAfter: null, storage: null, rest: null }
  const signatures = new Map()

  async function as(role, fn) {
    const c = await pool.connect()
    try { await c.query(`SET ROLE ${role}`); return await fn(c) } finally { await c.query('RESET ROLE').catch(() => {}); c.release() }
  }
  const signature = async (name) => {
    if (!signatures.has(name)) {
      const r = await pool.query(`SELECT p.proretset, p.prorettype::regtype::text AS ret, p.proargnames AS names, p.proargmodes::text[] AS modes,
        ARRAY(SELECT format_type(t, NULL) FROM unnest(p.proargtypes) WITH ORDINALITY u(t, o) ORDER BY o) AS types
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = $1`, [name])
      if (!r.rows[0]) throw Object.assign(new Error('function not found'), { code: 'PGRST202' })
      signatures.set(name, r.rows[0])
    }
    return signatures.get(name)
  }
  async function rpc(role, name, args) {
    const s = await signature(name), parts = [], values = []
    for (const [k, v] of Object.entries(args)) {
      const at = (s.names ?? []).indexOf(k)
      if (at < 0 || at >= s.types.length) throw Object.assign(new Error('no such argument'), { code: 'PGRST202' })
      values.push(v === null ? null : s.types[at] === 'jsonb' ? JSON.stringify(v) : v)
      parts.push(`${ident(k)} => $${values.length}::${s.types[at]}`)
    }
    const call = `public.${ident(name)}(${parts.join(', ')})`
    return as(role, async (c) => {
      if (s.ret === 'void') { await c.query(`SELECT ${call}`, values); return undefined }
      if (s.proretset) return (await c.query(`SELECT coalesce(json_agg(t), '[]') AS v FROM ${call} t`, values)).rows[0].v
      return (await c.query(`SELECT to_json(${call}) AS v`, values)).rows[0].v
    })
  }
  async function select(role, table, params) {
    const where = [], values = []
    let cols = '*', order = '', limit = ''
    for (const [k, v] of params) {
      if (k === 'select') cols = v === '*' ? '*' : v.split(',').map((x) => ident(x.trim())).join(', ')
      else if (k === 'order') order = ' ORDER BY ' + v.split(',').map((o) => { const [n, d] = o.split('.'); return `${ident(n)} ${d === 'desc' ? 'DESC' : 'ASC'}` }).join(', ')
      else if (k === 'limit') limit = ` LIMIT ${Number(v)}`
      else if (k === 'offset') continue
      else {
        const [, not, op, raw] = /^(not\.)?([a-z]+)\.([\s\S]*)$/.exec(v)
        let sql
        if (op === 'is') sql = `${ident(k)} IS ${raw === 'null' ? 'NULL' : raw === 'true' ? 'TRUE' : 'FALSE'}`
        else if (op === 'in') { const list = raw.slice(1, -1).split(',').filter(Boolean).map((x) => x.replace(/^"|"$/g, '')); sql = list.length ? `${ident(k)} IN (${list.map((x) => { values.push(x); return `$${values.length}` }).join(', ')})` : 'FALSE' }
        else if (OPS[op]) { values.push(raw); sql = `${ident(k)} ${OPS[op]} $${values.length}` }
        else throw Object.assign(new Error(`operator ${op} is not supported by the stub`), { code: 'PGRST100' })
        where.push(not ? `NOT (${sql})` : sql)
      }
    }
    const from = `FROM public.${ident(table)}${where.length ? ' WHERE ' + where.join(' AND ') : ''}`
    return as(role, async (c) => ({
      rows: (await c.query(`SELECT coalesce(json_agg(t), '[]') AS v FROM (SELECT ${cols} ${from}${order}${limit}) t`, values)).rows[0].v,
      count: Number((await c.query(`SELECT count(*) AS n ${from}`, values)).rows[0].n),
    }))
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://stub'), chunks = []
    for await (const c of req) chunks.push(c)
    const body = Buffer.concat(chunks)
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
    const send = (status, value, headers = {}) => { const raw = Buffer.isBuffer(value) ? value : value === undefined ? '' : JSON.stringify(value); res.writeHead(status, { 'content-type': Buffer.isBuffer(value) ? 'application/octet-stream' : 'application/json', ...cors, ...headers }); res.end(req.method === 'HEAD' ? undefined : raw) }
    if (req.method === 'OPTIONS') return send(204, undefined)
    const bearer = (req.headers.authorization || '').replace(/^Bearer /, '')
    const role = bearer === KEYS.service ? 'service_role' : users.has(bearer) ? 'authenticated' : 'anon'
    const path = decodeURIComponent(url.pathname)
    try {
      if (path === '/auth/v1/user') return users.has(bearer) ? send(200, users.get(bearer)) : send(401, { code: 401, msg: 'invalid token' })

      const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path)
      if (fn) {
        const args = body.length ? JSON.parse(body) : {}
        calls.push({ kind: 'rpc', name: fn[1], role, args })
        if (faults.rpcBefore) await faults.rpcBefore(fn[1], args)
        const value = await rpc(role, fn[1], args)
        if (faults.rpcAfter) await faults.rpcAfter(fn[1], args, value)
        return value === undefined ? send(204, undefined) : send(200, value)
      }
      const tbl = /^\/rest\/v1\/([a-z0-9_]+)$/.exec(path)
      if (tbl) {
        calls.push({ kind: 'table', name: tbl[1], role, method: req.method })
        if (!['GET', 'HEAD'].includes(req.method)) return send(405, { code: 'STUB', message: 'the stub allows no direct table writes' })
        if (faults.rest) await faults.rest(tbl[1], role)
        const r = await select(role, tbl[1], url.searchParams)
        const headers = { 'content-range': `${r.rows.length ? `0-${r.rows.length - 1}` : '*'}/${r.count}` }
        if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) return r.rows.length === 1 ? send(200, r.rows[0], headers) : send(406, { code: 'PGRST116', message: 'not a single row' })
        return send(200, r.rows, headers)
      }

      const st = /^\/storage\/v1\/object(.*)$/.exec(path)
      if (st) {
        const store = (key, type) => {
          const bucket = key.split('/')[0]
          if (!BUCKETS[bucket]) return send(400, { statusCode: '404', message: 'Bucket not found' })
          if (!MIMES.includes(type)) return send(400, { statusCode: '415', message: 'mime type not supported' })
          if (body.length > 10485760) return send(400, { statusCode: '413', message: 'too large' })
          if (objects.has(key)) return send(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' })
          objects.set(key, { bytes: body, type }); return send(200, { Key: key, path: key })
        }
        const give = (key) => { const o = objects.get(key); return o ? send(200, o.bytes, { 'content-type': o.type, 'content-length': String(o.bytes.length) }) : send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }) }
        let m
        calls.push({ kind: 'storage', method: req.method, path: st[1], role })
        if (faults.storage) await faults.storage(req.method, st[1])
        if ((m = /^\/public\/(.+)$/.exec(st[1]))) return BUCKETS[m[1].split('/')[0]]?.public ? give(m[1]) : send(400, { statusCode: '404', message: 'Bucket not found' })
        if ((m = /^\/upload\/sign\/(.+)$/.exec(st[1]))) {
          if (req.method === 'POST') { if (role !== 'service_role') return send(403, { statusCode: '403', message: 'denied' }); if (objects.has(m[1])) return send(400, { statusCode: '409', message: 'The resource already exists' }); const t = crypto.randomUUID(); tokens.set(t, 'up:' + m[1]); return send(200, { url: `/object/upload/sign/${m[1]}?token=${t}`, token: t }) }
          return tokens.get(url.searchParams.get('token')) === 'up:' + m[1] ? store(m[1], req.headers['content-type']) : send(400, { statusCode: '403', message: 'bad token' })
        }
        if ((m = /^\/sign\/(.+)$/.exec(st[1]))) {
          if (req.method === 'POST') { if (role !== 'service_role') return send(403, { statusCode: '403', message: 'denied' }); const t = crypto.randomUUID(); tokens.set(t, 'get:' + m[1]); return send(200, { signedURL: `/object/sign/${m[1]}?token=${t}` }) }
          return tokens.get(url.searchParams.get('token')) === 'get:' + m[1] ? give(m[1]) : send(400, { statusCode: '403', message: 'bad token' })
        }
        if (role !== 'service_role') return send(400, { statusCode: '403', message: 'new row violates row-level security policy' })
        if (req.method === 'DELETE') { const bucket = st[1].slice(1); for (const p of JSON.parse(body).prefixes) objects.delete(`${bucket}/${p}`); return send(200, []) }
        const key = st[1].replace(/^\/(authenticated\/)?/, '')
        return req.method === 'GET' ? give(key) : store(key, req.headers['content-type'])
      }
      return send(404, { message: 'the stub has no such endpoint', path })
    } catch (e) {
      if (e.drop) return req.socket.destroy()
      return send(400, { code: e.code ?? 'XX000', message: e.message })
    }
  })
  await new Promise((r) => server.listen(Number(process.env.STUB_PORT || 0), '127.0.0.1', r))
  return {
    url: `http://127.0.0.1:${server.address().port}`, pool, objects, calls, faults, users,
    close: async () => { server.closeAllConnections?.(); await new Promise((r) => server.close(r)); await pool.end() },
  }
}

/** Creates a fresh scratch database holding the blog_posts look-alike and the approved content schema. */
async function freshDatabase({ pg, connection, sqlDir, name }) {
  const fs = require('node:fs'), path = require('node:path')
  if (!/^hbee_scratch_[a-z0-9_]+$/.test(name)) throw new Error('scratch databases only')
  const admin = new pg.Client({ ...connection, database: 'postgres' }); await admin.connect()
  await admin.query(`DROP DATABASE IF EXISTS ${name}`); await admin.query(`CREATE DATABASE ${name}`); await admin.end()
  const c = new pg.Client({ ...connection, database: name }); await c.connect()
  await c.query(fs.readFileSync(path.join(sqlDir, 'setup-pg.sql'), 'utf8'))
  await c.query(fs.readFileSync(path.join(sqlDir, 'c1-forward-v24.sql'), 'utf8'))
  // The scratch admin policy text differs from production's, so its fingerprint is recorded for this copy only.
  await c.query(`UPDATE public.content_settings SET expected_admin_policy_md5 = (SELECT md5(coalesce(qual,'')||'|'||coalesce(with_check,'')||'|'||array_to_string(roles,','))
    FROM pg_policies WHERE schemaname='public' AND tablename='blog_posts' AND policyname='blog_posts_admin_all')`)
  await c.end()
}

module.exports = { createStub, freshDatabase, KEYS }
