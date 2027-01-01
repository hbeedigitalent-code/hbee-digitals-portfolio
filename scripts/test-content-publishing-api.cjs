// Tests for the content publishing API (/api/admin/content/*) and its supporting modules.
//
// Offline. The REAL requireActiveAdmin() and the REAL 2FA-cookie signer/verifier run, as do the real route handlers and
// the real content-publishing modules. Only I/O is replaced: the session lookup, cookies, the rate limiter, the
// service-role database client (rpc / tables) and Storage. The fake database returns the same result codes the C1
// functions return; the real SQL is NOT executed here (it was validated separately in Phase 2.4).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8')
const stripComments = (s) => s.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')

const ADMIN = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ITEM = '33333333-3333-4333-8333-333333333333'
const TARGET = '44444444-4444-4444-8444-444444444444'
const SERVICE_KEY = 'svc-role-SECRET-9f3a7c'
const ORIGIN = 'https://x.test'
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')

/* ── image fixtures: real headers, padded so every one hashes differently ─────────────────────────── */
const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const pad = (seed, n = 64) => Array.from({ length: n }, (_, i) => (seed * 31 + i * 7) & 255)
const png = (w, h, seed = 1) => Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, ...be32(w), ...be32(h), 8, 2, 0, 0, 0, 0, 0, 0, 0, ...pad(seed)])
const jpeg = (w, h, seed = 1) => Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 255, 192, 0, 17, 8, (h >> 8) & 255, h & 255, (w >> 8) & 255, w & 255, 3, 1, 34, 0, 2, 17, 1, 3, 17, 1, 255, 218, 0, 8, ...pad(seed), 255, 217])
const webpX = (w, h, seed = 1) => Uint8Array.from([82, 73, 70, 70, 60, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10, 0, 0, 0, 0, 0, 0, 0, (w - 1) & 255, ((w - 1) >> 8) & 255, ((w - 1) >> 16) & 255, (h - 1) & 255, ((h - 1) >> 8) & 255, ((h - 1) >> 16) & 255, ...pad(seed)])
const webpL = (w, h, seed = 1) => { const bits = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14); return Uint8Array.from([82, 73, 70, 70, 40, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 20, 0, 0, 0, 0x2f, bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255, ...pad(seed)]) }
const webpLossy = (w, h, seed = 1) => Uint8Array.from([82, 73, 70, 70, 40, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 32, 20, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, (w >> 8) & 255, h & 255, (h >> 8) & 255, ...pad(seed)])
const claimOf = (bytes, mime) => ({ sha256: sha(bytes), bytes: bytes.length, mime })

/* ── shared mutable test state ────────────────────────────────────────────────────────────────────── */
const state = {}
const calls = { tables: [], rpc: [], storage: [], logs: [], rate: [] }
function reset() {
  Object.assign(state, {
    user: null, cookie: undefined, adminRow: null, adminErr: null, secret: 'unit-test-secret-not-a-real-one', serviceKey: SERVICE_KEY,
    approvers: new Set([ADMIN]), rpc: {}, rpcThrow: null, rate: { ok: true, degraded: false },
    settings: { publishing_paused: true, handoff_mode: 'at_due', public_media_bucket: 'blog-publishing', public_media_base_url: 'https://p.test/storage/v1/object/public/blog-publishing/', approver_user_ids: [ADMIN], rls_last_ok: true },
    settingsErr: null, env: { CONTENT_WORKER_ENABLED: 'true', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-test-key' }, tables: {}, items: [], itemsErr: null, objects: new Map(), storageErr: {},
  })
  for (const k of Object.keys(calls)) calls[k].length = 0
}

class NextRes extends Response { static json(value, init) { return Response.json(value, init) } }
const env = new Proxy({}, { get: (_, k) => ({ ...(state.env || {}), ADMIN_2FA_COOKIE_SECRET: state.secret || undefined, SUPABASE_SERVICE_ROLE_KEY: state.serviceKey || undefined, NODE_ENV: 'test', ...(state.env && state.env.NEXT_PUBLIC_SUPABASE_URL ? { NEXT_PUBLIC_SUPABASE_URL: state.env.NEXT_PUBLIC_SUPABASE_URL } : { NEXT_PUBLIC_SUPABASE_URL: 'http://db.invalid' }) })[k] })

function makeDb() {
  const match = (table, f) => (state.tables?.[table] ?? (table === 'content_items' ? state.items : [])).filter((r) => f.eq.every(([k, v]) => r[k] === v) && f.is.every(([k, v]) => (v === null ? r[k] == null : r[k] === v)) && f.more.every((t) => t(r)))
  return {
    from(table) {
      calls.tables.push(table)
      const f = { eq: [], is: [], more: [] }; let head = false
      const q = {
        select(_c, o) { if (o && o.head) head = true; return q },
        eq(k, v) { f.eq.push([k, v]); return q }, is(k, v) { f.is.push([k, v]); return q },
        in(k, v) { f.more.push((r) => v.includes(r[k])); return q }, neq(k, v) { f.more.push((r) => r[k] !== v); return q },
        lte(k, v) { f.more.push((r) => r[k] != null && r[k] <= v); return q }, gt(k, v) { f.more.push((r) => r[k] != null && r[k] > v); return q }, order() { return q }, limit() { return q },
        async maybeSingle() {
          if (table === 'admin_users') return { data: state.adminRow, error: state.adminErr }
          if (table === 'content_settings') return { data: state.settingsErr ? null : state.settings, error: state.settingsErr }
          const rows = match(table, f); return { data: rows[0] ?? null, error: state.itemsErr }
        },
        then(resolve) { const rows = match(table, f); resolve({ data: head ? null : rows, count: rows.length, error: state.itemsErr }) },
      }
      return q
    },
    async rpc(name, args) {
      calls.rpc.push({ name, args })
      if (state.rpcThrow) throw state.rpcThrow
      if (name === 'content_is_approver') return { data: state.approvers.has(args.p_actor), error: null }
      const h = state.rpc[name]
      if (h === undefined) return { data: { result: 'ok' }, error: null }
      return typeof h === 'function' ? h(args) : h
    },
    storage: {
      from(bucket) {
        const rec = (op, p) => calls.storage.push({ bucket, op, path: p })
        const key = (p) => `${bucket}/${p}`
        return {
          async download(p) {
            rec('download', p)
            const b = state.objects.get(key(p))
            return b ? { data: { arrayBuffer: async () => new Uint8Array(b).buffer }, error: null } : { data: null, error: { message: 'Object not found' } }
          },
          async upload(p, bytes, opts) {
            rec('upload', p)
            if (state.storageErr.upload) return { error: state.storageErr.upload }
            if (state.objects.has(key(p)) && !opts?.upsert) return { error: { statusCode: '409', message: 'The resource already exists' } }
            state.objects.set(key(p), Uint8Array.from(bytes)); return { error: null }
          },
          async remove(paths) { for (const p of paths) { rec('remove', p); state.objects.delete(key(p)) } return { error: null } },
          async createSignedUploadUrl(p) {
            rec('createSignedUploadUrl', p)
            if (state.storageErr.sign) return { data: null, error: state.storageErr.sign }
            return { data: { signedUrl: `https://stor.test/upload/sign/${bucket}/${p}?token=T`, token: 'T' }, error: null }
          },
        }
      },
    },
  }
}

const jsCache = new Map()
function makeLoader() {
  const cache = new Map()
  const db = makeDb()
  function load(relative) {
    let file = path.resolve(root, relative)
    if (!path.extname(file)) file += '.ts'
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }; cache.set(file, mod)
    const requireFn = (name) => {
      if (name === 'next/server') return { NextResponse: NextRes }
      if (name === 'next/headers') return { cookies: () => ({ get: (n) => (n === 'admin_2fa_verified' && state.cookie !== undefined ? { value: state.cookie } : undefined) }) }
      if (name === '@/lib/supabase-server') return { createServerSupabaseClient: () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }
      if (name === '@supabase/supabase-js') return { createClient: () => db }
      if (name === '@/lib/rate-limit') return { checkRateLimit: async (n, id) => { calls.rate.push([n, id]); return state.rate } }
      if (name.startsWith('@/')) return load('src/' + name.slice(2))
      if (name.startsWith('./') || name.startsWith('../')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
      return require(name)
    }
    if (!jsCache.has(file)) jsCache.set(file, ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText)
    const fakeConsole = { error: (...a) => calls.logs.push(a.join(' ')), log() {}, warn: (...a) => calls.logs.push(a.join(' ')) }
    new Function('require', 'module', 'exports', 'process', 'console', jsCache.get(file))(requireFn, mod, mod.exports, { env }, fakeConsole)
    return mod.exports
  }
  return { load, db }
}

const sign = (loader, userId) => loader.load('src/lib/admin-2fa-cookie.ts').signAdmin2FACookie(userId)
async function asAdmin(loader, userId = ADMIN) {
  state.user = { id: userId }; state.cookie = await sign(loader, userId); state.adminRow = { user_id: userId }
}

/* ── route table ──────────────────────────────────────────────────────────────────────────────────── */
const A = 'src/app/api/admin/content'
const ROUTES = {
  list: { file: `${A}/route.ts`, fn: 'GET', mut: false, url: '/api/admin/content' },
  reserve: { file: `${A}/route.ts`, fn: 'POST', mut: true, url: '/api/admin/content', body: {}, headers: { 'idempotency-key': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' } },
  status: { file: `${A}/status/route.ts`, fn: 'GET', mut: false, url: '/api/admin/content/status' },
  pause: { file: `${A}/pause/route.ts`, fn: 'POST', mut: true, url: '/api/admin/content/pause', body: {} },
  resume: { file: `${A}/resume/route.ts`, fn: 'POST', mut: true, url: '/api/admin/content/resume', body: { confirm: 'RESUME' } },
  check: { file: `${A}/safety-check/route.ts`, fn: 'POST', mut: true, url: '/api/admin/content/safety-check', body: {} },
  activity: { file: `${A}/activity/route.ts`, fn: 'GET', mut: false, url: '/api/admin/content/activity' },
  alerts: { file: `${A}/alerts/route.ts`, fn: 'POST', mut: true, url: '/api/admin/content/alerts', body: { alert_id: ITEM } },
  detail: { file: `${A}/[id]/route.ts`, fn: 'GET', mut: false, url: `/api/admin/content/${ITEM}`, params: { id: ITEM } },
  pkg: { file: `${A}/[id]/package/route.ts`, fn: 'PUT', mut: true, url: `/api/admin/content/${ITEM}/package`, params: { id: ITEM }, body: { package: { schema: 'hbee.content.package/1' }, expected_rev: 1 } },
  initiate: { file: `${A}/[id]/media/initiate/route.ts`, fn: 'POST', mut: true, url: `/api/admin/content/${ITEM}/media/initiate`, params: { id: ITEM }, body: claimOf(png(100, 80), 'image/png') },
  finalize: { file: `${A}/[id]/media/finalize/route.ts`, fn: 'POST', mut: true, url: `/api/admin/content/${ITEM}/media/finalize`, params: { id: ITEM }, body: claimOf(png(100, 80), 'image/png') },
  media: { file: `${A}/[id]/media/route.ts`, fn: 'GET', mut: false, url: `/api/admin/content/${ITEM}/media`, params: { id: ITEM } },
  approve: { file: `${A}/[id]/approve/route.ts`, fn: 'POST', mut: true, url: `/api/admin/content/${ITEM}/approve`, params: { id: ITEM }, body: { package_hash: 'a'.repeat(64), render_hash: 'b'.repeat(64), media_attest: [] } },
  schedule: { file: `${A}/[id]/schedule/route.ts`, fn: 'POST', mut: true, url: `/api/admin/content/${ITEM}/schedule`, params: { id: ITEM }, body: { local_date: '2030-01-15' } },
  action: { file: `${A}/[id]/action/route.ts`, fn: 'POST', mut: true, url: `/api/admin/content/${ITEM}/action`, params: { id: ITEM }, body: { action: 'pause' } },
}
const MUTATING = Object.entries(ROUTES).filter(([, r]) => r.mut)
const RESPONSES = []

function build(r, over = {}) {
  const headers = { origin: ORIGIN, ...(r.mut ? { 'content-type': 'application/json' } : {}), ...(r.headers || {}), ...(over.headers || {}) }
  for (const k of Object.keys(headers)) if (headers[k] === undefined) delete headers[k]
  const body = 'rawBody' in over ? over.rawBody : 'body' in over ? JSON.stringify(over.body) : r.body !== undefined ? JSON.stringify(r.body) : undefined
  return new Request(ORIGIN + (over.url || r.url), { method: r.fn, headers, body: r.mut ? body : undefined })
}
async function call(loader, r, over = {}) {
  const mod = loader.load(r.file)
  const res = await mod[r.fn](build(r, over), { params: 'params' in over ? over.params : r.params })
  const text = await res.clone().text()
  RESPONSES.push(text)
  let json = null; try { json = JSON.parse(text) } catch { /* not json */ }
  return { res, status: res.status, json, text }
}
const touched = () => calls.tables.filter((t) => t !== 'admin_users').length + calls.rpc.length + calls.storage.length
let checks = 0
const ok = (cond, msg) => { assert.ok(cond, msg); checks++ }
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++ }
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++ }

async function main() {
  /* ═══ A. media helpers ═══════════════════════════════════════════════════════════════════════════ */
  {
    const m = new (function () { return makeLoader() })().load('src/lib/content-publishing/media.ts')
    eq(m.MEDIA_MAX_BYTES, 10485760, 'limit is 10 MiB, equal to the bucket limit')
    eq(m.sniffMime(png(1, 1)), 'image/png', 'png'); eq(m.sniffMime(jpeg(1, 1)), 'image/jpeg', 'jpeg'); eq(m.sniffMime(webpX(1, 1)), 'image/webp', 'webp')
    eq(m.sniffMime(Uint8Array.from(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))), null, 'SVG refused')
    eq(m.sniffMime(Uint8Array.from(Buffer.from('GIF89a......'))), null, 'GIF refused')
    eq(m.sniffMime(Uint8Array.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0])), null, 'AVIF refused (not in the allowed set)')
    eq(m.sniffMime(Uint8Array.from(Buffer.from('<html><script>alert(1)</script>'))), null, 'HTML refused')
    eq(m.sniffMime(new Uint8Array(0)), null, 'empty')
    deep(m.readDimensions(png(1200, 630), 'image/png'), { width: 1200, height: 630 }, 'png dimensions')
    deep(m.readDimensions(jpeg(1600, 900), 'image/jpeg'), { width: 1600, height: 900 }, 'jpeg dimensions')
    deep(m.readDimensions(webpX(1920, 1080), 'image/webp'), { width: 1920, height: 1080 }, 'webp VP8X dimensions')
    deep(m.readDimensions(webpL(640, 480), 'image/webp'), { width: 640, height: 480 }, 'webp VP8L dimensions')
    deep(m.readDimensions(webpLossy(800, 600), 'image/webp'), { width: 800, height: 600 }, 'webp VP8 dimensions')
    eq(m.readDimensions(Uint8Array.from([255, 216, 255, 224, 0, 16]), 'image/jpeg'), null, 'truncated jpeg gives null, never a guess')
    eq(m.readDimensions(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]), 'image/png'), null, 'truncated png gives null')
    const good = png(100, 50, 5)
    ok(m.inspectImage(good, claimOf(good, 'image/png')).ok, 'a truthful claim passes')
    const code = (bytes, claim) => m.inspectImage(bytes, claim).code
    eq(code(new Uint8Array(0), { sha256: sha(good), bytes: 0, mime: 'image/png' }), 'empty', 'empty')
    eq(code(new Uint8Array(10485761), { sha256: 'a'.repeat(64), bytes: 10485761, mime: 'image/png' }), 'too_large', 'one byte over 10 MiB')
    eq(code(good, { ...claimOf(good, 'image/png'), mime: 'image/jpeg' }), 'type_mismatch', 'declared type differs from the real bytes')
    eq(code(good, { ...claimOf(good, 'image/png'), bytes: good.length + 1 }), 'size_mismatch', 'declared size differs')
    eq(code(good, { ...claimOf(good, 'image/png'), sha256: 'f'.repeat(64) }), 'hash_mismatch', 'declared hash differs')
    const huge = png(8001, 100, 9); eq(code(huge, claimOf(huge, 'image/png')), 'bad_dimensions', '8001 px is over the validator limit')
    const zero = png(0, 100, 9); eq(code(zero, claimOf(zero, 'image/png')), 'bad_dimensions', '0 px')
    const svg = Uint8Array.from(Buffer.from('<svg/>')); eq(code(svg, claimOf(svg, 'image/png')), 'unsupported_type', 'SVG disguised as png')
    const p = m.stagingPath(ITEM, 'ab'.repeat(32), 'image/jpeg'); eq(p, `${ITEM}/${'ab'.repeat(32)}.jpg`, 'staging path equals content_media_private_path')
    eq(m.publicPath(TARGET, 'ab'.repeat(32), 'image/webp', 'featured'), `content/${TARGET}/${'ab'.repeat(32)}.webp`, 'public path equals content_media_public_path')
    for (const role of ['featured', 'inline', 'og']) ok(m.publicPath(TARGET, 'ab'.repeat(32), 'image/png', role), `${role} is publishable`)
    eq(m.publicPath(TARGET, 'ab'.repeat(32), 'image/png', 'social'), null, 'social media never gets a public path')
    eq(m.publicPath(TARGET, 'ab'.repeat(32), 'image/png', 'anything-else'), null, 'unknown roles never get a public path')
    eq(m.STAGING_BUCKET, 'blog-staging', 'staging bucket name'); eq(m.PUBLIC_BUCKET, 'blog-publishing', 'public bucket name')
  }

  /* ═══ B. authentication / authorization on EVERY route ═══════════════════════════════════════════ */
  const DENIALS = [
    { name: 'no session', setup: async () => { state.user = null }, status: 401 },
    { name: 'signed in, no 2FA cookie', setup: async () => { state.user = { id: ADMIN }; state.adminRow = { user_id: ADMIN } }, status: 401 },
    { name: 'forged 2FA cookie', setup: async () => { state.user = { id: ADMIN }; state.cookie = 'forged.cookie'; state.adminRow = { user_id: ADMIN } }, status: 401 },
    { name: '2FA cookie signed for another user', setup: async (l) => { state.user = { id: ADMIN }; state.cookie = await sign(l, OTHER); state.adminRow = { user_id: ADMIN } }, status: 401 },
    { name: 'valid 2FA but not an active admin (client / other role)', setup: async (l) => { state.user = { id: OTHER }; state.cookie = await sign(l, OTHER); state.adminRow = null }, status: 403 },
    { name: 'valid 2FA, admin lookup errors', setup: async (l) => { state.user = { id: ADMIN }; state.cookie = await sign(l, ADMIN); state.adminErr = { code: 'XX000' } }, status: 403 },
    { name: 'service role unavailable', setup: async (l) => { state.user = { id: ADMIN }; state.cookie = await sign(l, ADMIN); state.serviceKey = '' }, status: 500 },
  ]
  for (const [rname, r] of Object.entries(ROUTES)) {
    for (const d of DENIALS) {
      reset(); const l = makeLoader(); await d.setup(l)
      const out = await call(l, r)
      eq(out.status, d.status, `${rname}: ${d.name} -> ${d.status}`)
      eq(touched(), 0, `${rname}: ${d.name}: no content table, rpc or storage was touched`)
      ok(!/content_|blog-|package|approver/i.test(out.text), `${rname}: ${d.name}: the denial reveals nothing about the system`)
    }
  }
  for (const [rname, r] of MUTATING) {
    for (const [label, headers] of [['no Origin header', { origin: undefined }], ['foreign Origin', { origin: 'https://evil.test' }], ['Sec-Fetch-Site cross-site', { 'sec-fetch-site': 'cross-site' }]]) {
      reset(); const l = makeLoader(); await asAdmin(l)
      const out = await call(l, r, { headers })
      eq(out.status, 403, `${rname}: ${label} is refused`)
      eq(out.json.error, 'cross_origin', `${rname}: ${label} reason`)
      eq(touched(), 0, `${rname}: ${label}: refused before any database or storage access`)
      eq(calls.tables.length, 0, `${rname}: ${label}: refused before even the admin lookup`)
    }
  }
  // An admin who is NOT listed as an approver: the database says 'forbidden' and the API maps it to 403.
  for (const [rname, r] of MUTATING) {
    reset(); const l = makeLoader(); await asAdmin(l)
    state.approvers = new Set(); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: [] }, created_by: ADMIN, package_rev: 1, slug: null }]
    for (const n of ['content_reserve', 'content_package_save', 'content_approve', 'content_schedule', 'content_item_action', 'content_pause', 'content_resume']) state.rpc[n] = { data: { result: 'forbidden' }, error: null }
    const out = await call(l, r)
    eq(out.status, 403, `${rname}: an admin who is not an approver is refused`)
    eq(calls.storage.filter((s) => s.op !== 'download').length, 0, `${rname}: nothing was written to Storage for a non-approver`)
  }

  /* ═══ C. actor integrity: identity comes from the session only ══════════════════════════════════ */
  for (const [rname, r] of MUTATING) {
    if (rname === 'reserve') continue
    reset(); const l = makeLoader(); await asAdmin(l)
    const out = await call(l, r, { body: { ...r.body, actor: OTHER, p_actor: OTHER, user_id: OTHER } })
    eq(out.status, 400, `${rname}: a body carrying an actor / user id is refused, not ignored`)
    eq(calls.rpc.filter((c) => c.name !== 'content_is_approver').length, 0, `${rname}: no database function ran`)
  }
  {
    reset(); const l = makeLoader(); await asAdmin(l)
    const out = await call(l, ROUTES.reserve, { body: { actor: OTHER } }); eq(out.status, 400, 'reserve refuses a body with an actor')
    reset(); const l2 = makeLoader(); await asAdmin(l2)
    state.rpc.content_reserve = { data: { result: 'ok', item_id: ITEM, target_post_id: TARGET }, error: null }
    await call(l2, ROUTES.reserve); deep(calls.rpc.find((c) => c.name === 'content_reserve').args, { p_actor: ADMIN }, 'reserve passes the SESSION user as the actor')
    for (const [rname, r] of Object.entries(ROUTES)) {
      if (!r.mut || ['reserve', 'initiate', 'finalize', 'check', 'alerts'].includes(rname)) continue // these two record no actor: they require the approver check instead
      reset(); const l3 = makeLoader(); await asAdmin(l3); state.items = [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1 }]
      await call(l3, r)
      const c = calls.rpc.find((x) => x.name.startsWith('content_') && x.name !== 'content_is_approver')
      eq(c.args.p_actor, ADMIN, `${rname}: the actor sent to the database is the verified session user`)
    }
  }

  /* ═══ D. input validation ═══════════════════════════════════════════════════════════════════════ */
  const bad = async (rname, over, status, error, why) => {
    reset(); const l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1 }]
    const out = await call(l, ROUTES[rname], over)
    eq(out.status, status, `${rname}: ${why} -> ${status}`); if (error) eq(out.json.error, error, `${rname}: ${why} error code`)
    eq(calls.rpc.filter((c) => c.name !== 'content_is_approver').length, 0, `${rname}: ${why}: no database function ran`)
    eq(calls.storage.length, 0, `${rname}: ${why}: no storage call`)
  }
  for (const [rname, r] of Object.entries(ROUTES)) {
    if (!r.params) continue
    for (const id of ['not-a-uuid', '1', "' OR 1=1 --", '../../etc/passwd', ITEM + 'x', '']) await bad(rname, { params: { id }, url: r.url.replace(ITEM, encodeURIComponent(id) || 'x') }, 404, 'not_found', `item id "${id.slice(0, 12)}"`)
    await bad(rname, { params: undefined }, 404, 'not_found', 'missing id')
  }
  for (const rname of ['pkg', 'initiate', 'finalize', 'approve', 'schedule', 'action', 'resume', 'check', 'alerts']) {
    await bad(rname, { headers: { 'content-type': 'text/plain' } }, 415, 'unsupported_media_type', 'wrong content type')
    await bad(rname, { headers: { 'content-type': undefined } }, 415, 'unsupported_media_type', 'missing content type')
    await bad(rname, { rawBody: '{not json' }, 400, 'bad_json', 'malformed JSON')
    await bad(rname, { rawBody: '[1,2]' }, 400, 'bad_json', 'array body')
    await bad(rname, { rawBody: 'null' }, 400, 'bad_json', 'null body')
    await bad(rname, { rawBody: '"x"' }, 400, 'bad_json', 'string body')
    await bad(rname, { body: { ...ROUTES[rname].body, extra_field: 1 } }, 400, 'unexpected_field', 'unknown field')
  }
  await bad('pkg', { rawBody: ' '.repeat(2_100_001) }, 413, 'too_large', 'package body over the cap')
  await bad('pkg', { headers: { 'content-length': '99999999' } }, 413, 'too_large', 'declared length over the cap')
  await bad('pkg', { body: { package: [], expected_rev: 1 } }, 400, 'bad_package', 'package is an array')
  await bad('pkg', { body: { package: 'x', expected_rev: 1 } }, 400, 'bad_package', 'package is a string')
  await bad('pkg', { body: { package: null, expected_rev: 1 } }, 400, 'bad_package', 'package is null')
  for (const rev of [0, -1, 1.5, '1', null, 3e9]) await bad('pkg', { body: { package: {}, expected_rev: rev } }, 400, 'bad_revision', `expected_rev ${JSON.stringify(rev)}`)
  await bad('pkg', { body: { package: {} } }, 400, 'bad_revision', 'expected_rev missing')
  await bad('pkg', { body: { package: {}, expected_rev: 1, ack_invalidation: 'yes' } }, 400, 'bad_ack', 'ack_invalidation not a boolean')
  for (const d of ['2030-02-30', '2030-13-01', '30-01-2030', '2030-1-5', '2030-01-15T06:00:00Z', '', null, 20300115]) await bad('schedule', { body: { local_date: d } }, 400, 'bad_date', `date ${JSON.stringify(d)}`)
  await bad('schedule', { body: {} }, 400, 'bad_date', 'date missing')
  for (const a of ['publish', 'publish_now', 'verify', 'resume_all', 'PAUSE', '', null, 7, 'pause; drop table']) await bad('action', { body: { action: a } }, 400, 'bad_action', `action ${JSON.stringify(a)}`)
  for (const h of ['A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), 'g'.repeat(64), '', null]) await bad('approve', { body: { ...ROUTES.approve.body, package_hash: h } }, 400, 'bad_hash', `package_hash ${JSON.stringify(h)}`)
  await bad('approve', { body: { ...ROUTES.approve.body, render_hash: 'zz' } }, 400, 'bad_hash', 'render_hash')
  await bad('approve', { body: { ...ROUTES.approve.body, media_attest: 'x' } }, 400, 'bad_attestation', 'attest not an array')
  await bad('approve', { body: { ...ROUTES.approve.body, media_attest: new Array(21).fill({ key: 'a', sha256: 'a'.repeat(64), bytes: 1 }) } }, 400, 'bad_attestation', 'more than 20 attest entries')
  await bad('approve', { body: { ...ROUTES.approve.body, media_attest: [{ key: 'a', sha256: 'nope', bytes: 1 }] } }, 400, 'bad_attestation', 'attest sha invalid')
  await bad('approve', { body: { ...ROUTES.approve.body, media_attest: [{ key: 'a', sha256: 'a'.repeat(64), bytes: 1.5 }] } }, 400, 'bad_attestation', 'attest bytes fractional')
  await bad('approve', { body: { ...ROUTES.approve.body, media_attest: [{ key: 'a', sha256: 'a'.repeat(64), bytes: 1, extra: 1 }] } }, 400, 'bad_attestation', 'attest unknown field')
  for (const rname of ['initiate', 'finalize']) {
    const g = claimOf(png(10, 10), 'image/png')
    await bad(rname, { body: { ...g, mime: 'image/svg+xml' } }, 400, 'bad_media_claim', 'svg mime')
    await bad(rname, { body: { ...g, mime: 'image/gif' } }, 400, 'bad_media_claim', 'gif mime')
    await bad(rname, { body: { ...g, mime: 'image/avif' } }, 400, 'bad_media_claim', 'avif mime')
    await bad(rname, { body: { ...g, mime: 'text/html' } }, 400, 'bad_media_claim', 'html mime')
    await bad(rname, { body: { ...g, bytes: 10485761 } }, 400, 'bad_media_claim', 'one byte over 10 MiB')
    await bad(rname, { body: { ...g, bytes: 0 } }, 400, 'bad_media_claim', 'zero bytes')
    await bad(rname, { body: { ...g, bytes: 1.5 } }, 400, 'bad_media_claim', 'fractional bytes')
    await bad(rname, { body: { ...g, bytes: '10' } }, 400, 'bad_media_claim', 'string bytes')
    await bad(rname, { body: { ...g, sha256: '../../etc/passwd' } }, 400, 'bad_media_claim', 'path in sha256')
    await bad(rname, { body: { ...g, sha256: g.sha256.toUpperCase() } }, 400, 'bad_media_claim', 'uppercase sha256')
    await bad(rname, { body: { ...g, sha256: 'a'.repeat(63) } }, 400, 'bad_media_claim', 'short sha256')
  }
  await bad('list', { url: '/api/admin/content?state=published' }, 400, 'bad_state', 'unknown state filter')
  for (const c of [undefined, '', 'resume', 'RESUME ', true, null]) await bad('resume', { body: { confirm: c } }, 400, 'confirmation_required', `resume confirmed with ${JSON.stringify(c)}`)
  for (const n of [-1, 1.5, '0', true]) await bad('resume', { body: { confirm: 'RESUME', accept_due: n } }, 400, 'bad_confirmation', `resume accept_due ${JSON.stringify(n)}`)
  for (const a of ['', 'x', null, 7]) await bad('alerts', { body: { alert_id: a } }, 400, 'bad_alert', `alert id ${JSON.stringify(a)}`)
  await bad('pause', { body: { force: true } }, 400, 'unexpected_field', 'pause with a field')
  await bad('reserve', { headers: { 'idempotency-key': undefined } }, 400, 'idempotency_key_required', 'missing idempotency key')
  await bad('reserve', { headers: { 'idempotency-key': 'not-a-uuid' } }, 400, 'idempotency_key_required', 'bad idempotency key')

  /* ═══ E. database result codes -> HTTP, and nothing unknown is ever a success ═══════════════════ */
  const MAP = [
    ['pkg', 'content_package_save', { result: 'saved', rev: 2, package_hash: 'a'.repeat(64), render_hash: null }, 200],
    ['pkg', 'content_package_save', { result: 'stale_revision', current_rev: 4 }, 409], ['pkg', 'content_package_save', { result: 'not_editable', state: 'verified' }, 409],
    ['pkg', 'content_package_save', { result: 'would_invalidate' }, 409], ['pkg', 'content_package_save', { result: 'slug_taken' }, 409],
    ['pkg', 'content_package_save', { result: 'not_found' }, 404], ['pkg', 'content_package_save', { result: 'forbidden' }, 403],
    ['pkg', 'content_package_save', { result: 'invalid', errors: ['article.slug is invalid'] }, 422],
    ['approve', 'content_approve', { result: 'approved', package_hash: 'a'.repeat(64), render_hash: 'b'.repeat(64) }, 200],
    ['approve', 'content_approve', { result: 'not_approvable', state: 'scheduled' }, 409], ['approve', 'content_approve', { result: 'stale_preview', package_hash: 'c'.repeat(64) }, 409],
    ['approve', 'content_approve', { result: 'settings_incomplete' }, 409], ['approve', 'content_approve', { result: 'media_attestation_mismatch' }, 422],
    ['approve', 'content_approve', { result: 'validity_expired' }, 422], ['approve', 'content_approve', { result: 'invalid', errors: [] }, 422],
    ['schedule', 'content_schedule', { result: 'scheduled', scheduled_for: '2030-01-15T05:00:00Z' }, 200],
    ['schedule', 'content_schedule', { result: 'slot_taken' }, 409], ['schedule', 'content_schedule', { result: 'not_schedulable', state: 'draft' }, 409],
    ['schedule', 'content_schedule', { result: 'in_the_past' }, 422], ['schedule', 'content_schedule', { result: 'outside_validity_window', valid_from: '2030-01-01', valid_until: '2030-01-10' }, 422],
    ['schedule', 'content_schedule', { result: 'date_required' }, 422],
    ['action', 'content_item_action', { result: 'ok' }, 200], ['action', 'content_item_action', { result: 'not_allowed', state: 'verified', action: 'pause' }, 409],
    ['action', 'content_item_action', { result: 'already_live', hint: 'edit through the Insights editor' }, 409], ['action', 'content_item_action', { result: 'needs_reschedule' }, 409],
    ['resume', 'content_resume', { result: 'ok' }, 200], ['resume', 'content_resume', { result: 'forbidden' }, 403], ['resume', 'content_resume', { result: 'selftest_failed' }, 409], ['resume', 'content_resume', { result: 'rls_not_ok' }, 409],
    ['resume', 'content_resume', { result: 'rls_recheck_required' }, 409], ['resume', 'content_resume', { result: 'banana' }, 500], ['resume', 'content_resume', null, 500],
    ['action', 'content_item_action', { result: 'banana' }, 500],
    ['pause', 'content_pause', { result: 'ok' }, 200], ['pause', 'content_pause', { result: 'forbidden' }, 403],
    // Unknown, missing, or malformed results must NEVER read as success.
    ['pkg', 'content_package_save', { result: 'banana' }, 500], ['pkg', 'content_package_save', {}, 500], ['schedule', 'content_schedule', { result: 'ok' }, 500],
    ['approve', 'content_approve', { result: 'saved' }, 500], ['pkg', 'content_package_save', null, 500], ['pause', 'content_pause', 'ok', 500],
  ]
  for (const [rname, fn, data, status] of MAP) {
    reset(); const l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1 }]
    state.rpc[fn] = { data, error: null }
    const out = await call(l, ROUTES[rname])
    eq(out.status, status, `${rname}: ${JSON.stringify(data)} -> ${status}`)
  }
  {
    reset(); const l = makeLoader(); await asAdmin(l)
    state.rpc.content_package_save = { data: { result: 'invalid', errors: Array.from({ length: 80 }, (_, i) => 'e'.repeat(500) + i), internal_secret: 'LEAK', sql: 'select 1' }, error: null }
    const out = await call(l, ROUTES.pkg)
    eq(out.json.errors.length, 50, 'validation messages are capped at 50'); ok(out.json.errors.every((e) => e.length <= 200), 'each message is capped at 200 characters')
    ok(!('internal_secret' in out.json) && !/LEAK|select 1/.test(out.text), 'unlisted database fields are never forwarded')
    state.rpc.content_package_save = { data: { result: 'stale_revision', current_rev: 7, package: { secret: 'BODY' } }, error: null }
    const o2 = await call(l, ROUTES.pkg); eq(o2.json.current_rev, 7, 'the current revision is returned so the editor can reload'); ok(!/BODY/.test(o2.text), 'a package body is never echoed in an error')
  }

  /* ═══ F. duplicate prevention and unsafe transitions ═════════════════════════════════════════════ */
  {
    reset(); const l = makeLoader(); await asAdmin(l)
    state.rpc.content_reserve = { data: { result: 'ok', item_id: ITEM, target_post_id: TARGET }, error: null }
    const first = await call(l, ROUTES.reserve); eq(first.status, 201, 'first reserve creates')
    const again = await call(l, ROUTES.reserve); eq(again.status, 201, 'a retry with the same key replays'); eq(again.res.headers.get('idempotent-replay'), 'true', 'replay is flagged')
    deep(again.json, first.json, 'the replay returns the original item'); eq(calls.rpc.filter((c) => c.name === 'content_reserve').length, 1, 'the database created exactly ONE draft')
    const other = await call(l, ROUTES.reserve, { headers: { 'idempotency-key': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' } }); eq(other.status, 201, 'a different key is a new request')
    eq(calls.rpc.filter((c) => c.name === 'content_reserve').length, 2, 'a different key creates a second draft')
    // In-flight duplicate
    reset(); const l2 = makeLoader(); await asAdmin(l2)
    let release; const gate = new Promise((r) => { release = r })
    state.rpc.content_reserve = () => gate.then(() => ({ data: { result: 'ok', item_id: ITEM, target_post_id: TARGET }, error: null }))
    const p1 = call(l2, ROUTES.reserve); await new Promise((r) => setTimeout(r, 30))
    const p2 = await call(l2, ROUTES.reserve); eq(p2.status, 409, 'a concurrent duplicate is refused'); eq(p2.json.error, 'request_in_progress', 'concurrent duplicate reason')
    release(); eq((await p1).status, 201, 'the original request still completes'); eq(calls.rpc.filter((c) => c.name === 'content_reserve').length, 1, 'one database call in total')
    // A refusal is not cached
    reset(); const l3 = makeLoader(); await asAdmin(l3)
    state.rpc.content_reserve = { data: { result: 'forbidden' }, error: null }
    eq((await call(l3, ROUTES.reserve)).status, 403, 'refused'); state.rpc.content_reserve = { data: { result: 'ok', item_id: ITEM, target_post_id: TARGET }, error: null }
    eq((await call(l3, ROUTES.reserve)).status, 201, 'a refusal does not poison the key: the same key can succeed once the cause is fixed')
    // Cap on never-saved drafts
    reset(); const l4 = makeLoader(); await asAdmin(l4)
    state.items = Array.from({ length: 10 }, (_, i) => ({ id: `id${i}`, created_by: ADMIN, publish_state: 'draft', package_rev: 1, slug: null }))
    const capped = await call(l4, ROUTES.reserve); eq(capped.status, 409, 'ten empty drafts block an eleventh'); eq(capped.json.error, 'too_many_empty_drafts', 'cap reason')
    eq(calls.rpc.filter((c) => c.name === 'content_reserve').length, 0, 'the cap is enforced before the database creates anything')
    state.items = state.items.slice(0, 9); eq((await call(l4, ROUTES.reserve)).status, 201, 'the same key works once an empty draft is cleared')
    state.items = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, created_by: OTHER, publish_state: 'draft', package_rev: 1, slug: null }))
    reset(); const l5 = makeLoader(); await asAdmin(l5); state.items = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, created_by: OTHER, publish_state: 'draft', package_rev: 1, slug: null }))
    eq((await call(l5, ROUTES.reserve)).status, 201, "another admin's empty drafts do not count against this admin")
    // key namespacing
    const idem = l5.load('src/lib/content-publishing/idempotency.ts'); ok(idem.idempotencyKey(ADMIN, 'k') !== idem.idempotencyKey(OTHER, 'k'), 'idempotency keys are namespaced per admin')
    // memory store TTL
    let t = 1000; const ms = idem.createMemoryStore(() => t); ok(await ms.begin('a'), 'begin'); ok(!(await ms.begin('a')), 'second begin refused'); t += 601_000; ok(await ms.begin('a'), 'a key expires after the TTL')
    ok(idem.createMemoryStore().degraded === true, 'the in-process fallback reports itself as degraded')
  }
  {
    // Duplicate and stale submissions are answered by the database's own guards and surfaced, never swallowed.
    reset(); const l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1 }]
    state.rpc.content_package_save = { data: { result: 'saved', rev: 2 }, error: null }
    eq((await call(l, ROUTES.pkg)).status, 200, 'first save'); state.rpc.content_package_save = { data: { result: 'stale_revision', current_rev: 2 }, error: null }
    eq((await call(l, ROUTES.pkg)).status, 409, 'replaying the same save (expected_rev 1) is a 409, not a second write')
    state.rpc.content_approve = { data: { result: 'approved', package_hash: 'a'.repeat(64), render_hash: 'b'.repeat(64) }, error: null }
    eq((await call(l, ROUTES.approve)).status, 200, 'first approval'); state.rpc.content_approve = { data: { result: 'not_approvable', state: 'awaiting_schedule' }, error: null }
    eq((await call(l, ROUTES.approve)).status, 409, 'a second approval is a 409')
    state.rpc.content_item_action = { data: { result: 'not_allowed', state: 'handed_off', action: 'archive' }, error: null }
    eq((await call(l, ROUTES.action, { body: { action: 'archive' } })).status, 409, 'an unsafe state transition is refused with 409')
  }

  /* ═══ G. media upload: staging only, verified, nothing public ═══════════════════════════════════ */
  const draft = () => [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1, slug: null }]
  {
    reset(); const l = makeLoader(); await asAdmin(l); state.items = draft()
    const img = png(1200, 630, 3); const claim = claimOf(img, 'image/png')
    const out = await call(l, ROUTES.initiate, { body: claim })
    eq(out.status, 200, 'initiate succeeds'); eq(out.json.bucket, 'blog-staging', 'upload goes to blog-staging'); eq(out.json.path, `${ITEM}/${claim.sha256}.png`, 'the path is item/sha.ext')
    ok(out.json.upload.signedUrl.includes('/blog-staging/'), 'signed URL targets blog-staging'); eq(out.json.maxBytes, 10485760, 'limit reported')
    deep(calls.storage.map((s) => [s.bucket, s.op]), [['blog-staging', 'createSignedUploadUrl']], 'the only storage call is a signed-upload URL on blog-staging')
    ok(!out.text.includes(SERVICE_KEY), 'no credential in the response')
    for (const state_ of ['handed_off', 'verified', 'archived', 'handoff_processing', 'verify_processing']) {
      reset(); const l2 = makeLoader(); await asAdmin(l2); state.items = [{ id: ITEM, publish_state: state_ }]
      const o = await call(l2, ROUTES.initiate); eq(o.status, 409, `initiate refused in state ${state_}`); eq(calls.storage.length, 0, `no URL created in state ${state_}`)
    }
    reset(); const l3 = makeLoader(); await asAdmin(l3); state.items = []
    eq((await call(l3, ROUTES.initiate)).status, 404, 'initiate for an unknown item is 404'); eq(calls.storage.length, 0, 'no URL for an unknown item')
    reset(); const l4 = makeLoader(); await asAdmin(l4); state.items = draft(); state.approvers = new Set()
    eq((await call(l4, ROUTES.initiate)).status, 403, 'a non-approver cannot obtain an upload URL'); eq(calls.storage.length, 0, 'no storage call for a non-approver')
    reset(); const l5 = makeLoader(); await asAdmin(l5); state.items = draft(); state.storageErr.sign = { message: 'boom internal detail' }
    const e5 = await call(l5, ROUTES.initiate); eq(e5.status, 502, 'storage failure is a 502'); ok(!/boom internal/.test(e5.text), 'storage error detail is not leaked')
  }
  for (const [label, bytes, mime, claimBytes] of [['png', png(1200, 630, 11), 'image/png'], ['jpeg', jpeg(1600, 900, 12), 'image/jpeg'], ['webp', webpX(1920, 1080, 13), 'image/webp']]) {
    reset(); const l = makeLoader(); await asAdmin(l); state.items = draft()
    const claim = claimOf(bytes, mime); state.objects.set(`blog-staging/${ITEM}/${claim.sha256}.${{ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mime]}`, bytes)
    const out = await call(l, ROUTES.finalize, { body: claim })
    eq(out.status, 200, `finalize accepts a genuine ${label}`); eq(out.json.width > 0 && out.json.height > 0, true, `${label}: dimensions come from the bytes`)
    eq(calls.storage.some((s) => s.op === 'remove'), false, `${label}: a valid file is never removed`); eq(calls.storage.every((s) => s.bucket === 'blog-staging'), true, `${label}: only blog-staging was used`)
  }
  {
    // Failure cases: every one discards the staged object, only from blog-staging, only at the generated path.
    const cases = [
      ['hash mismatch', png(10, 10, 21), (b) => ({ ...claimOf(b, 'image/png'), sha256: 'e'.repeat(64) }), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_hash_mismatch'],
      ['size mismatch', png(10, 10, 22), (b) => ({ ...claimOf(b, 'image/png'), bytes: b.length - 1 }), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_size_mismatch'],
      ['type disguise (svg declared png)', Uint8Array.from(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')), (b) => claimOf(b, 'image/png'), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_unsupported_type'],
      ['type mismatch (jpeg declared png)', jpeg(10, 10, 23), (b) => claimOf(b, 'image/png'), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_type_mismatch'],
      ['oversize dimensions', png(9000, 100, 24), (b) => claimOf(b, 'image/png'), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_bad_dimensions'],
      ['empty object', new Uint8Array(0), (b) => ({ sha256: sha(b), bytes: 1, mime: 'image/png' }), (b, c) => `${ITEM}/${c.sha256}.png`, 'media_empty'],
    ]
    for (const [label, bytes, mk, pth, code] of cases) {
      reset(); const l = makeLoader(); await asAdmin(l); state.items = draft()
      const claim = mk(bytes); state.objects.set(`blog-staging/${pth(bytes, claim)}`, bytes)
      const out = await call(l, ROUTES.finalize, { body: claim })
      eq(out.status, 422, `finalize rejects: ${label}`); eq(out.json.error, code, `${label}: reason`); eq(out.json.removed, true, `${label}: the bad object was discarded`)
      deep(calls.storage.filter((s) => s.op === 'remove').map((s) => [s.bucket, s.path]), [['blog-staging', pth(bytes, claim)]], `${label}: removal was limited to that one staging path`)
      eq(state.objects.size, 0, `${label}: nothing is left behind`)
    }
    reset(); const l = makeLoader(); await asAdmin(l); state.items = draft()
    const g = claimOf(png(10, 10, 30), 'image/png')
    const nf = await call(l, ROUTES.finalize, { body: g }); eq(nf.status, 404, 'finalize with nothing uploaded is 404'); eq(nf.json.error, 'not_uploaded', 'reason'); eq(calls.storage.some((s) => s.op === 'remove'), false, 'nothing to remove')
    // a legitimate file already stored is never touched by a later FAILED claim for another hash
    const keep = png(20, 20, 31); state.objects.set(`blog-staging/${ITEM}/${sha(keep)}.png`, keep)
    const lie = { ...claimOf(png(10, 10, 32), 'image/png') }; state.objects.set(`blog-staging/${ITEM}/${lie.sha256}.png`, Uint8Array.from([...png(10, 10, 32), 1]))
    await call(l, ROUTES.finalize, { body: lie }); ok(state.objects.has(`blog-staging/${ITEM}/${sha(keep)}.png`), 'a previously verified object is never removed by a different failed claim')
    eq(calls.storage.some((s) => s.bucket !== 'blog-staging'), false, 'no other bucket (public, blog-images) was ever addressed')
  }
  {
    // Approve pre-check: media must be re-proven in staging before the database is asked to approve.
    const a = png(1200, 630, 41), b = jpeg(800, 600, 42)
    const pkgMedia = [{ key: 'hero', role: 'featured', sha256: sha(a), bytes: a.length, mime: 'image/png', width: 1200, height: 630 }, { key: 'sq', role: 'social', sha256: sha(b), bytes: b.length, mime: 'image/jpeg', width: 800, height: 600 }]
    const stage = (l, items) => { for (const m of items) state.objects.set(`blog-staging/${ITEM}/${m.sha256}.${{ 'image/png': 'png', 'image/jpeg': 'jpg' }[m.mime]}`, m.key === 'hero' ? a : b) }
    const body = { package_hash: 'a'.repeat(64), render_hash: 'b'.repeat(64), media_attest: pkgMedia.map((m) => ({ key: m.key, sha256: m.sha256, bytes: m.bytes })) }
    reset(); let l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: pkgMedia } }]; stage(l, pkgMedia)
    state.rpc.content_approve = { data: { result: 'approved', package_hash: 'a'.repeat(64), render_hash: 'b'.repeat(64) }, error: null }
    let out = await call(l, ROUTES.approve, { body }); eq(out.status, 200, 'approval proceeds when every staged file verifies'); ok(calls.rpc.some((c) => c.name === 'content_approve'), 'the database approval ran')
    eq(calls.storage.every((s) => s.bucket === 'blog-staging' && s.op === 'download'), true, 'approval only READS blog-staging')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: pkgMedia } }]; stage(l, [pkgMedia[0]])
    out = await call(l, ROUTES.approve, { body }); eq(out.status, 409, 'a missing staged file blocks approval'); eq(out.json.error, 'media_unverified', 'reason'); eq(out.json.problems[0].code, 'not_uploaded', 'problem is named')
    eq(calls.rpc.some((c) => c.name === 'content_approve'), false, 'the database approval did NOT run')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: pkgMedia } }]; stage(l, pkgMedia)
    state.objects.set(`blog-staging/${ITEM}/${pkgMedia[0].sha256}.png`, Uint8Array.from([...a.slice(0, a.length - 1), 9]))
    out = await call(l, ROUTES.approve, { body }); eq(out.status, 409, 'a substituted file blocks approval'); eq(out.json.problems[0].code, 'hash_mismatch', 'hash mismatch detected'); eq(calls.rpc.some((c) => c.name === 'content_approve'), false, 'not approved')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: [{ ...pkgMedia[0], width: 999 }, pkgMedia[1]] } }]; stage(l, pkgMedia)
    out = await call(l, ROUTES.approve, { body }); eq(out.status, 409, 'package dimensions that differ from the real image block approval'); eq(out.json.problems[0].code, 'dimensions_mismatch', 'reason')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: { media: [{ key: 'x', mime: 'image/svg+xml', sha256: 'a'.repeat(64), bytes: 5 }] } }]
    out = await call(l, ROUTES.approve, { body }); eq(out.status, 409, 'a malformed media entry blocks approval'); eq(out.json.problems[0].code, 'bad_media_entry', 'reason')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'scheduled', package: { media: pkgMedia } }]
    state.rpc.content_approve = { data: { result: 'not_approvable', state: 'scheduled' }, error: null }
    out = await call(l, ROUTES.approve, { body }); eq(out.status, 409, 'an item that is not a draft is answered by the database'); eq(calls.storage.length, 0, 'no needless storage reads')
    reset(); l = makeLoader(); await asAdmin(l); state.items = []; eq((await call(l, ROUTES.approve, { body })).status, 404, 'approve for an unknown item is 404')
  }

  /* ═══ H. global pause switch and publishing safeguards ═══════════════════════════════════════════ */
  {
    reset(); let l = makeLoader(); await asAdmin(l)
    state.rpc.content_health = { data: { paused: true, mode: 'at_due' }, error: null }; state.rpc.content_buffer_status = { data: { level: 'empty', days_cover: 0 }, error: null }
    let out = await call(l, ROUTES.status); eq(out.status, 200, 'status'); eq(out.json.paused, true, 'reports paused'); eq(out.json.callerIsApprover, true, 'caller approver flag')
    state.settings.approver_user_ids = [ADMIN, OTHER]; out = await call(l, ROUTES.status); ok(!JSON.stringify(out.json).includes(OTHER), "another approver's id is never listed"); eq(out.json.callerUserId, ADMIN, "the caller's own id is shown so it can be copied into the approver list"); eq(JSON.stringify(out.json).split(ADMIN).length - 1, 1, "the caller's id appears exactly once, and only as callerUserId"); eq(out.json.prerequisites.publicMediaBucketConfigured, true, 'prerequisite flag')
    for (const weird of [null, undefined, 'false', 0, 1]) { reset(); l = makeLoader(); await asAdmin(l); state.settings.publishing_paused = weird; out = await call(l, ROUTES.status); eq(out.json.paused, true, `a pause value of ${String(weird)} is reported as paused (only an explicit false means running)`) }
    reset(); l = makeLoader(); await asAdmin(l); state.settings.publishing_paused = false; out = await call(l, ROUTES.status); eq(out.json.paused, false, 'only an explicit false is reported as running')
    reset(); l = makeLoader(); await asAdmin(l); state.settings.approver_user_ids = []; state.settings.public_media_bucket = null; state.settings.public_media_base_url = null
    out = await call(l, ROUTES.status); deep(out.json.prerequisites, { approversConfigured: false, publicMediaBucketConfigured: false, publicMediaBaseUrlConfigured: false, rlsGateOk: true }, 'missing prerequisites are reported, not hidden')
    reset(); l = makeLoader(); await asAdmin(l); state.settingsErr = { code: '42501' }; out = await call(l, ROUTES.status); eq(out.status, 500, 'a settings read failure is a 500, never "all good"')
    reset(); l = makeLoader(); await asAdmin(l); state.rpc.content_pause = { data: { result: 'ok' }, error: null }; out = await call(l, ROUTES.pause); eq(out.status, 200, 'pause engages')
    deep(calls.rpc.filter((c) => c.name !== 'content_is_approver').map((c) => c.name), ['content_pause'], 'pause calls only content_pause')
    ok(!fs.existsSync(path.join(root, A, '[id]', 'publish')) && !fs.existsSync(path.join(root, A, 'publish')), 'there is NO publish-now route: only the worker publishes')
    // Resume: every way it must refuse, and that a refusal never reaches the database function.
    const resumed = () => calls.rpc.some((c) => c.name === 'content_resume')
    for (const env of [{}, { CONTENT_WORKER_ENABLED: 'false' }, { CONTENT_WORKER_ENABLED: 'TRUE' }, { CONTENT_WORKER_ENABLED: 'true', VERCEL: '1', VERCEL_ENV: 'preview' }, { CONTENT_WORKER_ENABLED: 'true', VERCEL: '1' }]) { reset(); l = makeLoader(); await asAdmin(l); state.env = env; out = await call(l, ROUTES.resume); eq(out.json.error, 'worker_not_enabled', 'resume is refused with ' + JSON.stringify(env)); ok(!resumed(), 'and the switch is not touched') }
    const due = { id: ITEM, publish_state: 'scheduled', is_paused: false, scheduled_for: '2020-01-01T05:00:00Z' }
    reset(); l = makeLoader(); await asAdmin(l); state.items = [due]; out = await call(l, ROUTES.resume); eq(out.status, 409, 'overdue articles block a plain resume'); eq(out.json.due, 1, 'with their number'); ok(!resumed(), 'untouched')
    out = await call(l, ROUTES.resume, { body: { confirm: 'RESUME', accept_due: 2 } }); eq(out.status, 409, 'the accepted number must match exactly'); ok(!resumed(), 'untouched'); out = await call(l, ROUTES.resume, { body: { confirm: 'RESUME', accept_due: 1 } }); eq(out.status, 200, 'accepted'); deep(calls.rpc.find((c) => c.name === 'content_resume').args, { p_actor: ADMIN }, 'as the session user')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ ...due, is_paused: true }, { ...due, publish_state: 'draft' }, { ...due, scheduled_for: '2999-01-01T05:00:00Z' }]; eq((await call(l, ROUTES.resume)).status, 200, 'held, unapproved and future articles do not count as overdue')
    reset(); l = makeLoader(); await asAdmin(l); state.itemsErr = { code: 'X' }; eq((await call(l, ROUTES.resume)).status, 500, 'an unreadable queue is an error'); ok(!resumed(), 'not a resume')
    // Alerts: the two safety alerts cannot be dismissed
    for (const [key, status] of [['rls_gate', 409], ['selftest', 409], ['slug_conflict:x', 200]]) { reset(); l = makeLoader(); await asAdmin(l); state.tables = { content_alerts: [{ id: ITEM, dedupe_key: key, state: 'open' }] }; out = await call(l, ROUTES.alerts); eq(out.status, status, 'dismiss ' + key); eq(calls.rpc.some((c) => c.name === 'content_alert_resolve'), status === 200, key + ': resolved only when allowed') }
    reset(); l = makeLoader(); await asAdmin(l); eq((await call(l, ROUTES.alerts)).status, 404, 'an unknown alert is 404')
    // The safety check never reports success it did not get
    for (const [posts, answer, status] of [[[], { ok: true, paused: true }, 200], [[], { ok: true, paused: true, code: null }, 200], [[], { result: 'ok' }, 409], [[], null, 409], [[{ id: 1, status: 'draft' }], { ok: false, code: 'rls_canary_leak', paused: true }, 409]]) { reset(); l = makeLoader(); await asAdmin(l); state.tables = { blog_posts: posts }; state.rpc.content_record_rls_status = { data: answer, error: null }; out = await call(l, ROUTES.check); eq(out.status, status, 'safety check ' + JSON.stringify(answer)); eq(calls.rpc.find((c) => c.name === 'content_record_rls_status').args.p_canary_leak, posts.length > 0, 'the database is told exactly what an anonymous visitor could see') }
    reset(); l = makeLoader(); await asAdmin(l); state.rpc.content_item_action = { data: { result: 'ok' }, error: null }
    await call(l, ROUTES.action, { body: { action: 'resume' } }); deep(calls.rpc.find((c) => c.name === 'content_item_action').args, { p_item: ITEM, p_actor: ADMIN, p_action: 'resume' }, "an item-level 'resume' is the per-item hold, not the global switch")
    eq(calls.tables.includes('content_settings'), false, 'no route reads or writes settings through an item action')
  }
  {
    // Static safeguards over every route and module (comments stripped).
    const files = []
    const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name)) }
    walk(A)
    ok(files.length === 15, `exactly 15 route files exist (${files.length}); a new route must be reviewed and added here`)
    const guardSrc = stripComments(read('src/lib/content-publishing/guard.ts'))
    const allowed = [...guardSrc.match(/ALLOWED_RPC = \[([\s\S]*?)\] as const/)[1].matchAll(/'(content_[a-z_]+)'/g)].map((m) => m[1]).sort()
    deep(allowed, ['content_alert_resolve', 'content_record_rls_status', 'content_resume', 'content_approve', 'content_buffer_status', 'content_health', 'content_is_approver', 'content_item_action', 'content_package_hash', 'content_package_save', 'content_pause', 'content_render_hash', 'content_render_post', 'content_reserve', 'content_schedule'].sort(), 'the database allowlist is exactly the reviewed set')
    for (const forbidden of ['content_claim', 'content_handoff_apply', 'content_set_handoff_mode', 'content_emergency_pause', 'content_buffer_apply', 'content_record_attempt', 'content_record_verification', 'content_recover_stale', 'content_tick_begin', 'content_publication_input', 'content_alert_upsert', 'content_log']) ok(!allowed.includes(forbidden), `${forbidden} is not callable from the API`)
    for (const f of files) {
      const src = stripComments(read(f))
      ok(!/\.storage\b|PUBLIC_BUCKET|promoteMediaToPublic/.test(src), `${f}: has no direct Storage access, no public-bucket constant and no worker copy function`)
      ok(!/blog-publishing/.test(src) || f.endsWith('status' + path.sep + 'route.ts'), `${f}: names the public bucket only where it compares configuration (status)`)
      ok(!/blog-images/.test(src), `${f}: never mentions the existing blog-images bucket`)
      ok(!/\.from\(\s*['"]blog_posts['"]/.test(src), `${f}: never touches blog_posts`)
      ok(!/\.(insert|update|upsert|delete)\(/.test(src), `${f}: performs no direct table write (all writes go through audited database functions)`)
      ok(!/content_claim|content_handoff|runContentTick|publishing_paused\s*[:=]/.test(src.replace(/'publishing_paused[^']*'/g, '')), `${f}: cannot publish or bypass the pause switch`)
      ok(!/content_resume/.test(src) || f === path.join(A, 'resume', 'route.ts'), `${f}: only the resume route can switch publishing on`)
      ok(!/supabaseAdmin|SUPABASE_SERVICE_ROLE_KEY|process\.env/.test(src), `${f}: does not read or build credentials itself`)
      ok(!/NEXT_PUBLIC_[A-Z_]*(SERVICE|SECRET)/.test(src), `${f}: no public-env credential`)
      ok(!/['"]use client['"]/.test(src), `${f}: server-only`)
    }
    const routeOnly = files.filter((f) => f.endsWith('route.ts'))
    eq(routeOnly.length, 15, 'route files on disk: 15')
    const handlerCount = routeOnly.reduce((n, f) => n + (read(f).match(/export async function (GET|POST|PUT|DELETE|PATCH)\b/g) || []).length, 0)
    eq(handlerCount, 16, 'HTTP handlers on disk: 16 (15 files; the collection route serves both GET and POST)')
    eq(handlerCount, Object.keys(ROUTES).length, 'every handler on disk has exactly one entry in the ROUTES table, so every handler is exercised by the authorization matrix')
    const verbs = routeOnly.flatMap((f) => (read(f).match(/export async function (GET|POST|PUT)\b/g) || []).map((m) => m.split(' ').pop() + ' ' + f.replace(/\\/g, '/').replace('src/app', '').replace('/route.ts', '')))
    eq(new Set(verbs).size, 16, 'no verb+path is declared twice')
    for (const f of routeOnly) ok(/guardContentRequest\(request,/.test(read(f)), `${f}: every handler starts with the shared gate`)
    for (const f of routeOnly) { const m = read(f).match(/export async function (GET|POST|PUT|DELETE|PATCH)/g) || []; ok(m.every((x) => /GET|POST|PUT/.test(x)), `${f}: only GET/POST/PUT are exported (no DELETE or PATCH)`) }
    for (const f of routeOnly) { const src = read(f); const handlers = [...src.matchAll(/export async function (GET|POST|PUT)[\s\S]*?(?=export async function|$)/g)]; for (const h of handlers) { const mut = h[1] !== 'GET'; ok(mut ? /mutating: true/.test(h[0]) : /mutating: false/.test(h[0]), `${f} ${h[1]}: mutating flag matches the verb (mutations get the same-origin check)`) } }
    ok(/RATE_LIMITS|contentWrite/.test(read('src/lib/rate-limit.ts')) && /contentMedia/.test(read('src/lib/rate-limit.ts')), 'content rate limits are defined')
    const mod = stripComments(read('src/lib/content-publishing/storage.ts'))
    ok((mod.match(/\.remove\(/g) || []).length === 1 && /STAGING_BUCKET\)\.remove/.test(mod), 'the only deletion in the storage module is from blog-staging')
    ok(/upsert: false/.test(mod) && !/upsert: true/.test(mod), 'no upload may overwrite an existing object')
  }
  {
    // The rate limiter is consulted per user id on mutations.
    reset(); const l = makeLoader(); await asAdmin(l); state.items = draft(); state.rpc.content_package_save = { data: { result: 'saved' }, error: null }
    await call(l, ROUTES.pkg); deep(calls.rate, [['contentWrite', ADMIN]], 'writes are rate limited per admin id')
    reset(); const l2 = makeLoader(); await asAdmin(l2); state.rate = { ok: false, retryAfterSeconds: 42, degraded: false }
    const lim = await call(l2, ROUTES.pkg); eq(lim.status, 429, 'rate limited'); eq(lim.res.headers.get('retry-after'), '42', 'Retry-After'); eq(touched(), 0, 'nothing ran when rate limited')
    for (const n of ['initiate', 'finalize']) { reset(); const l3 = makeLoader(); await asAdmin(l3); state.items = draft(); await call(l3, ROUTES[n]); eq(calls.rate[0][0], 'contentMedia', `${n} uses the media limiter`) }
  }

  /* ═══ I. worker library: promoteMediaToPublic ═══════════════════════════════════════════════════ */
  {
    const img = png(1200, 630, 51); const cl = claimOf(img, 'image/png'); const TOKEN = '55555555-5555-4555-8555-555555555555'
    const pub = `content/${TARGET}/${cl.sha256}.png`; const priv = `${ITEM}/${cl.sha256}.png`
    const input = { ok: true, bucket_public: 'blog-publishing', media: [{ key: 'hero', role: 'featured', sha256: cl.sha256, bytes: cl.bytes, mime: 'image/png', width: 1200, height: 630, private_path: priv, public_path: pub }] }
    const setup = (over = {}) => { reset(); state.settings = { publishing_paused: false, handoff_mode: 'at_due', public_media_bucket: 'blog-publishing', ...over }; state.rpc.content_publication_input = { data: input, error: null }; state.objects.set(`blog-staging/${priv}`, img); const l = makeLoader(); return l.load('src/lib/content-publishing/storage.ts').promoteMediaToPublic.bind(null, l.db) }
    let run = setup(); let r = await run(ITEM, TOKEN)
    eq(r.ok, true, 'promotes when running, claimed and intact'); eq(r.promoted, 1, 'one object copied'); deep(r.paths, [pub], 'to the content-addressed public path')
    deep(Array.from(state.objects.get(`blog-publishing/${pub}`)), Array.from(img), 'the public bytes equal the verified source bytes'); ok(state.objects.has(`blog-staging/${priv}`), 'the staging original is retained')
    eq(calls.storage.filter((s) => s.op === 'upload').every((s) => s.bucket === 'blog-publishing' && s.path === pub), true, 'the only write is the one public path'); eq(calls.storage.some((s) => s.op === 'remove'), false, 'nothing is deleted')
    run = setup(); await run(ITEM, TOKEN); r = await run(ITEM, TOKEN); eq(r.ok, true, 'a repeat run succeeds'); eq(r.alreadyPresent, 1, 'the existing identical object is verified, not overwritten'); eq(r.promoted, 0, 'nothing re-uploaded')
    run = setup(); state.objects.set(`blog-publishing/${pub}`, Uint8Array.from([1, 2, 3])); r = await run(ITEM, TOKEN); eq(r.ok, false, 'a different object at the public path is refused'); eq(r.code, 'public_object_differs', 'reason'); deep(Array.from(state.objects.get(`blog-publishing/${pub}`)), [1, 2, 3], 'and is NOT overwritten')
    for (const [label, over, code] of [['paused', { publishing_paused: true }, 'publishing_paused'], ['pause value null', { publishing_paused: null }, 'publishing_paused'], ['pause value missing', { publishing_paused: undefined }, 'publishing_paused'], ['pause value "false" string', { publishing_paused: 'false' }, 'publishing_paused'], ['wrong mode', { handoff_mode: 'lead' }, 'mode_not_supported'], ['public bucket unset', { public_media_bucket: null }, 'public_bucket_not_configured'], ['public bucket is blog-images', { public_media_bucket: 'blog-images' }, 'public_bucket_not_configured']]) {
      run = setup(over); r = await run(ITEM, TOKEN); eq(r.ok, false, `refuses when ${label}`); eq(r.code, code, `${label}: reason`); eq(calls.storage.length, 0, `${label}: no storage access at all`); eq(calls.rpc.length, 0, `${label}: the database was not even asked`)
    }
    reset(); state.settingsErr = { code: 'x' }; { const l = makeLoader(); r = await l.load('src/lib/content-publishing/storage.ts').promoteMediaToPublic(l.db, ITEM, TOKEN); eq(r.code, 'settings_unavailable', 'unreadable settings fail closed') }
    for (const code of ['not_claimed', 'not_approved', 'package_hash_mismatch', 'render_hash_mismatch', 'package_invalid']) {
      run = setup(); state.rpc.content_publication_input = { data: { ok: false, code }, error: null }; r = await run(ITEM, TOKEN); eq(r.code, code, `${code} from the database is honoured`); eq(calls.storage.filter((s) => s.op !== 'download').length, 0, `${code}: nothing written`)
    }
    run = setup(); state.rpc.content_publication_input = { data: null, error: { code: 'XX' } }; r = await run(ITEM, TOKEN); eq(r.code, 'input_unavailable', 'an input error fails closed')
    run = setup(); state.objects.delete(`blog-staging/${priv}`); r = await run(ITEM, TOKEN); eq(r.code, 'source_missing', 'a missing staged source blocks the copy')
    run = setup(); state.objects.set(`blog-staging/${priv}`, Uint8Array.from([...img.slice(0, img.length - 1), 7])); r = await run(ITEM, TOKEN); eq(r.code, 'source_hash_mismatch', 'a tampered staged source blocks the copy'); eq(calls.storage.some((s) => s.op === 'upload'), false, 'nothing was written')
    run = setup(); state.rpc.content_publication_input = { data: { ...input, media: [{ ...input.media[0], width: 5 }] }, error: null }; r = await run(ITEM, TOKEN); eq(r.code, 'source_bad_dimensions', 'wrong declared dimensions block the copy')
    run = setup(); state.rpc.content_publication_input = { data: { ...input, media: [{ ...input.media[0], private_path: `${OTHER}/${cl.sha256}.png` }] }, error: null }; r = await run(ITEM, TOKEN); eq(r.code, 'unexpected_source_path', 'a source path outside this item is refused')
    run = setup(); state.rpc.content_publication_input = { data: { ...input, media: [{ ...input.media[0], public_path: '../blog-images/x.png' }] }, error: null }; r = await run(ITEM, TOKEN); eq(r.code, 'unexpected_target_path', 'a public path outside content/<uuid>/<sha>.<ext> is refused'); eq(calls.storage.some((s) => s.op === 'upload'), false, 'nothing written')
    // all-or-nothing verification: a bad second image leaves NO public file
    const img2 = jpeg(800, 600, 52); const c2 = claimOf(img2, 'image/jpeg'); const pub2 = `content/${TARGET}/${c2.sha256}.jpg`; const priv2 = `${ITEM}/${c2.sha256}.jpg`
    run = setup(); state.rpc.content_publication_input = { data: { ...input, media: [input.media[0], { key: 'b', role: 'inline', sha256: c2.sha256, bytes: c2.bytes, mime: 'image/jpeg', width: 800, height: 600, private_path: priv2, public_path: pub2 }] }, error: null }
    state.objects.set(`blog-staging/${priv2}`, Uint8Array.from([...img2.slice(0, 20), 1, 2, 3])); r = await run(ITEM, TOKEN)
    eq(r.ok, false, 'one bad source fails the whole item'); eq(calls.storage.some((s) => s.op === 'upload'), false, 'no public object was written for the good image either')
    // pause committed between verification and the first write is honoured
    { reset(); state.settings = { publishing_paused: false, handoff_mode: 'at_due', public_media_bucket: 'blog-publishing' }; state.rpc.content_publication_input = () => { state.settings.publishing_paused = true; return { data: input, error: null } }; state.objects.set(`blog-staging/${priv}`, img)
      const l = makeLoader(); r = await l.load('src/lib/content-publishing/storage.ts').promoteMediaToPublic(l.db, ITEM, TOKEN); eq(r.code, 'publishing_paused', 'a pause committed mid-run stops the copy'); eq(calls.storage.some((s) => s.op === 'upload'), false, 'nothing written after the pause') }
    run = setup(); state.storageErr.upload = { statusCode: '500', message: 'internal boom' }; r = await run(ITEM, TOKEN); eq(r.ok, false, 'an upload failure is a failure'); eq(r.code, 'upload_failed', 'reason is generic')
    ok(!(await run(ITEM, TOKEN)).paths, 'no success payload on failure')
    // Social media is never returned by the database, so never copied
    run = setup(); state.rpc.content_publication_input = { data: { ...input, media: [] }, error: null }; r = await run(ITEM, TOKEN); eq(r.ok, true, 'an item with no publishable media is fine'); eq(r.promoted, 0, 'nothing copied')
  }

  /* ═══ J. safe errors and no credential exposure ══════════════════════════════════════════════════ */
  for (const [rname, r] of Object.entries(ROUTES)) {
    for (const mode of ['rpc-error', 'rpc-throw', 'table-error']) {
      reset(); const l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, publish_state: 'draft', package: {}, package_rev: 1 }]
      if (mode === 'rpc-error') for (const n of ['content_reserve', 'content_package_save', 'content_approve', 'content_schedule', 'content_item_action', 'content_pause', 'content_health', 'content_buffer_status']) state.rpc[n] = { data: null, error: { code: '57014', message: 'secret internal detail SELECT * FROM content_items', details: 'x' } }
      if (mode === 'rpc-throw') state.rpcThrow = Object.assign(new Error(`connection to ${SERVICE_KEY} failed`), { code: 'ECONN' })
      if (mode === 'table-error') state.itemsErr = { code: '42P01', message: 'relation "content_items" does not exist' }
      const out = await call(l, r)
      if (mode === 'rpc-error' && ['detail', 'list', 'initiate', 'finalize'].includes(rname)) continue
      if (rname === 'status' && mode === 'table-error') continue
      ok(out.status === 500 || out.status === 404 || out.status === 200 || out.status === 403 || out.status === 502 || out.status === 409, `${rname}/${mode}: handled (${out.status})`)
      ok(!/secret internal|SELECT \*|content_items|does not exist|ECONN/.test(out.text), `${rname}/${mode}: internal error text is not returned`)
    }
  }
  {
    reset(); const l = makeLoader(); await asAdmin(l); state.rpcThrow = new Error('db down'); const out = await call(l, ROUTES.pkg)
    eq(out.status, 500, 'a thrown database error is a 500'); deep(Object.keys(out.json).sort(), ['error', 'message'], 'a generic body only')
    ok(calls.logs.some((x) => /package save failed/.test(x)), 'the failure is logged server-side with context but no payload')
    ok(!calls.logs.some((x) => x.includes(SERVICE_KEY)), 'the logs do not contain the service key')
  }
  for (const body of RESPONSES) ok(!body.includes(SERVICE_KEY) && !/eyJ[A-Za-z0-9_-]{20,}/.test(body), 'no response body contains the service-role key or a JWT')
  for (const [rname, r] of Object.entries(ROUTES)) { reset(); const l = makeLoader(); await asAdmin(l); state.items = draft(); const out = await call(l, r); eq(out.res.headers.get('cache-control'), 'private, no-store', `${rname}: responses are never cacheable`) }
  {
    const clientBundle = ['src/lib/content-publishing/guard.ts', 'src/lib/content-publishing/storage.ts']
    for (const f of clientBundle) ok(!/NEXT_PUBLIC/.test(read(f)), `${f}: no NEXT_PUBLIC credential`)
    let anyClientImport = false
    const scan = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.next'].includes(e.name)) scan(p) } else if (/\.(tsx?|jsx?)$/.test(e.name) && !p.includes('app' + path.sep + 'api') && !p.includes('content-publishing')) { if (/content-publishing\//.test(fs.readFileSync(path.join(root, p), 'utf8'))) anyClientImport = true } } }
    scan('src'); ok(!anyClientImport, 'no page or component imports the server-only content-publishing modules')
  }


  /* ═══ K. owner dashboard: read-only, authorized, shows missing configuration ═════════════════════ */
  {
    // K1. the media status route: verified files get a signed READ url; problems are named; nothing is written
    const a = png(1200, 630, 61), b = jpeg(800, 600, 62)
    const pkg = { article: { content_html: '<h2>Hi</h2><script>alert(1)</script><img src="{{media:hero}}" alt="x"><img src="{{media:gone}}" alt="y"><p onclick="x()">t</p>' },
      media: [{ key: 'hero', role: 'featured', sha256: sha(a), bytes: a.length, mime: 'image/png', width: 1200, height: 630, alt: 'A' },
              { key: 'sq', role: 'social', sha256: sha(b), bytes: b.length, mime: 'image/jpeg', width: 800, height: 600, alt: 'B' },
              { key: 'gone', role: 'inline', sha256: 'c'.repeat(64), bytes: 10, mime: 'image/png', width: 1, height: 1, alt: 'C' }] }
    reset(); let l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, target_post_id: TARGET, publish_state: 'draft', package: pkg }]
    state.objects.set('blog-staging/' + ITEM + '/' + sha(a) + '.png', a); state.objects.set('blog-staging/' + ITEM + '/' + sha(b) + '.jpg', b)
    const signed = []
    const realFrom = l.db.storage.from
    l.db.storage.from = (bucket) => { const o = realFrom(bucket); o.createSignedUrl = async (p, ttl) => { signed.push([bucket, p, ttl]); return { data: { signedUrl: 'https://stor.test/sign/' + bucket + '/' + p + '?t=1' }, error: null } }; return o }
    let out = await call(l, ROUTES.media)
    eq(out.status, 200, 'media status loads'); const byKey = Object.fromEntries(out.json.media.map((m) => [m.key, m]))
    eq(byKey.hero.status, 'ok', 'a genuine staged file is VERIFIED'); ok(byKey.hero.previewUrl.includes('/blog-staging/'), 'its preview is a signed staging url')
    eq(byKey.gone.status, 'not_uploaded', 'a missing file is named'); eq(byKey.gone.previewUrl, null, 'no preview for a missing file')
    eq(byKey.hero.plannedPublicPath, 'content/' + TARGET + '/' + sha(a) + '.png', 'the planned public path is shown'); eq(byKey.sq.plannedPublicPath, null, 'social media is shown as never published')
    deep(signed.map((x) => [x[0], x[2]]), [['blog-staging', 300], ['blog-staging', 300]], 'signed urls are for blog-staging only and last 5 minutes')
    ok(!calls.storage.some((x) => !['download'].includes(x.op)) , 'only downloads were recorded by the fake besides signing: nothing written or removed')
    ok(out.json.previewHtml.includes('<h2>Hi</h2>') && !/<script|onclick|alert/.test(out.json.previewHtml), 'the preview is sanitized (script and handlers removed)')
    ok(out.json.previewHtml.includes('https://stor.test/sign/blog-staging/'), 'verified media tokens become signed staging urls'); ok(!out.json.previewHtml.includes('{{media:'), 'no raw media token survives'); ok(out.json.previewHtml.includes('#media-unavailable') || !out.json.previewHtml.includes('gone'), 'an unavailable image is not silently resolved')
    state.objects.set('blog-staging/' + ITEM + '/' + sha(a) + '.png', Uint8Array.from([...a.slice(0, a.length - 1), 9]))
    out = await call(l, ROUTES.media); eq(out.json.media.find((m) => m.key === 'hero').status, 'hash_mismatch', 'a tampered file is flagged'); eq(out.json.media.find((m) => m.key === 'hero').previewUrl, null, 'and gets no preview')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, target_post_id: TARGET, publish_state: 'draft', package: {} }]; out = await call(l, ROUTES.media)
    eq(out.status, 200, 'an empty package has no media'); deep(out.json.media, [], 'empty list'); eq(out.json.previewHtml, '', 'and no preview')
    reset(); l = makeLoader(); await asAdmin(l); state.items = []; eq((await call(l, ROUTES.media)).status, 404, 'unknown item is 404')
    reset(); l = makeLoader(); await asAdmin(l); state.items = [{ id: ITEM, target_post_id: TARGET, publish_state: 'draft', package: pkg }]; await call(l, ROUTES.media); eq(calls.rate[0][0], 'contentMedia', 'media status is rate limited')
    eq(calls.rpc.length, 0, 'media status calls no database function'); ok(calls.storage.every((x) => x.bucket === 'blog-staging'), 'only blog-staging is read')

    // K2. status: missing configuration, Upstash, project URL, secrets
    const run = async (settings, env, approver = true) => { reset(); const l2 = makeLoader(); await asAdmin(l2); Object.assign(state.settings, settings); state.env = env || {}; if (!approver) state.approvers = new Set(); state.rpc.content_health = { data: { paused: true }, error: null }; state.rpc.content_buffer_status = { data: { level: 'empty' }, error: null }; return call(l2, ROUTES.status) }
    const REF = 'abcdefghij0123456789'
    let r = await run({ approver_user_ids: [], public_media_bucket: null, public_media_base_url: null, hash_selftest_expected: null, rls_last_ok: false }, {}, false)
    const st = (out2, id) => out2.json.checklist.find((c) => c.id === id).state
    eq(st(r, 'approvers'), 'missing', 'empty approver list is MISSING'); eq(st(r, 'caller'), 'missing', 'not an approver is MISSING'); eq(st(r, 'bucket'), 'missing', 'unset bucket is MISSING'); eq(st(r, 'base_url'), 'missing', 'unset base url is MISSING'); eq(st(r, 'selftest'), 'missing', 'missing self-test is MISSING'); eq(st(r, 'rls'), 'info', 'unrecorded RLS gate is INFO'); eq(st(r, 'paused'), 'ok', 'paused is the expected state')
    eq(r.json.idempotency.store, 'memory', 'without Upstash the store is memory'); eq(r.json.idempotency.crossInstance, false, 'and not cross-instance'); eq(st(r, 'idempotency'), 'warn', 'which is flagged'); eq(r.json.idempotency.rateLimiter, 'disabled', 'rate limiter disabled without Upstash')
    r = await run({}, { UPSTASH_REDIS_REST_URL: 'https://redis.example', UPSTASH_REDIS_REST_TOKEN: 'tok-SECRET-123' })
    eq(r.json.idempotency.store, 'upstash', 'with both Upstash variables the store is upstash'); eq(r.json.idempotency.crossInstance, true, 'cross-instance'); eq(st(r, 'idempotency'), 'ok', 'ok'); ok(!r.text.includes('tok-SECRET-123') && !r.text.includes('redis.example'), 'the Upstash URL and token are never returned')
    r = await run({}, { UPSTASH_REDIS_REST_URL: 'https://redis.example' }); eq(r.json.idempotency.store, 'memory', 'a URL without a token is NOT active'); r = await run({}, { UPSTASH_REDIS_REST_TOKEN: 'x' }); eq(r.json.idempotency.store, 'memory', 'a token without a URL is NOT active')
    r = await run({ public_media_bucket: 'blog-images' }); eq(st(r, 'bucket'), 'missing', 'the wrong bucket is not accepted'); ok(/blog-images/.test(r.json.checklist.find((c) => c.id === 'bucket').detail), 'and is named')
    const good = 'https://' + REF + '.supabase.co/storage/v1/object/public/blog-publishing/'
    r = await run({ public_media_bucket: 'blog-publishing', public_media_base_url: good }, { NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + '.supabase.co' })
    eq(r.json.expectedPublicMediaBaseUrl, good, 'the expected URL is derived from the public project URL'); eq(st(r, 'base_url_match'), 'ok', 'a matching URL is OK'); eq(st(r, 'bucket'), 'ok', 'bucket ok'); eq(st(r, 'base_url'), 'ok', 'url ok')
    r = await run({ public_media_bucket: 'blog-publishing', public_media_base_url: 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co/storage/v1/object/public/blog-publishing/' }, { NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + '.supabase.co' }); eq(st(r, 'base_url_match'), 'warn', 'a URL for a different project is flagged')
    r = await run({ public_media_base_url: good }, { NEXT_PUBLIC_SUPABASE_URL: 'https://custom.example.com' }); eq(st(r, 'base_url_match'), 'info', 'a non-standard project URL cannot be cross-checked, and says so'); eq(r.json.expectedPublicMediaBaseUrl, null, 'no expected url')
    r = await run({ publishing_paused: false }); eq(st(r, 'paused'), 'warn', 'RUNNING is flagged'); eq(r.json.paused, false, 'reported as running'); r = await run({ handoff_mode: 'lead' }); eq(st(r, 'mode'), 'warn', 'unexpected mode flagged')
    ok(!r.text.includes(SERVICE_KEY), 'no service-role key in the status')

    // K3. the screens: no credentials, one narrow way out, and every risky control guarded
    const C = 'src/components/admin/content', UI = C + '/ContentUi.tsx', STAGE = C + '/stage-image.ts', CONTROLS = C + '/PublishingControls.tsx'
    const dash = ['src/app/admin/content/page.tsx', 'src/app/admin/content/[id]/page.tsx', 'src/app/admin/content/[id]/edit/page.tsx', UI, STAGE, CONTROLS, C + '/ActivityPanel.tsx', C + '/ItemActions.tsx', 'src/lib/admin/content-package.ts']
    deep(fs.readdirSync(path.join(root, C)).sort(), dash.filter((f) => f.startsWith(C)).map((f) => path.basename(f)).sort(), 'every screen component is reviewed here')
    for (const f of dash) {
      const raw = read(f), src = stripComments(raw)
      if (f.endsWith('.tsx')) ok(/['"]use client['"]/.test(raw), f + ': client component')
      ok(!/<form\b|onSubmit|type=["']submit["']/.test(src), f + ': no form, so nothing is sent by pressing Enter')
      ok(!/lib\/content-publishing|lib\/supabase|createClient|service[_-]?role|SERVICE_ROLE|process\.env|localStorage|sessionStorage|document\.cookie/i.test(src.replace(/NEXT_PUBLIC_SUPABASE_URL/g, '')), f + ': no server module, database client, credential or stored secret')
      ok(!/dangerouslySetInnerHTML|innerHTML|eval\(/.test(src), f + ': no raw HTML injection')
      ok(!/\bfetch\(/.test(src) || [UI, STAGE].includes(f), f + ': requests go through the shared helper')
      ok(!/api\/cron|blog_posts|blog-publishing/.test(src), f + ': the screens cannot reach the worker or the live posts')
      ok(!/\/resume'/.test(src) || f === CONTROLS, f + ': only the publishing switch calls resume')
    }
    ok(/if \(!url\.startsWith\('\/api\/admin\/content'\)\) throw/.test(read(UI)), 'the shared helper refuses any other address')
    eq((stripComments(read(STAGE)).match(/\bfetch\(/g) || []).length, 2, 'image staging makes two direct requests: the signed upload and the library copy')
    ok(/typed !== 'RESUME'/.test(read(CONTROLS)) && /!status\.workerEnabled/.test(read(CONTROLS)) && /!status\.prerequisites\.rlsGateOk/.test(read(CONTROLS)), 'resume needs the typed word, an enabled worker and a passed safety check')
    ok(/!read \|\| !preview\?\.available \|\| !mediaReady/.test(read(C + '/ItemActions.tsx')), 'approval needs the owner to confirm reading, a prepared version and verified images')
    ok(/sandbox=""/.test(read(UI)) && /default-src 'none'/.test(read(UI)) && !/allow-scripts|allow-same-origin/.test(read(UI)), 'the article preview frame has an empty sandbox and a restrictive CSP')
    // access: the page sits under /admin, which middleware guards with session + admin + 2FA; every datum comes from guarded APIs
    const mw = read('src/middleware.ts'); ok(/matcher/.test(mw) && /\/admin\/:path\*/.test(mw), 'middleware covers /admin/:path*'); ok(/admin_users/.test(mw) && /verifyAdmin2FACookie/.test(mw), 'middleware checks active admin and the 2FA cookie')
    ok(fs.existsSync(path.join(root, 'src/app/admin/content/page.tsx')) && !fs.existsSync(path.join(root, 'src/app/(site)/admin')), 'the dashboard lives only under /admin')
    ok(/admin\/content'/.test(read('src/components/admin/shell/admin-nav.ts')), 'the finished screens are in the sidebar')
    // The endpoints the dashboard calls refuse an unauthenticated visitor
    for (const rname of ['list', 'status', 'detail', 'media']) { reset(); const l3 = makeLoader(); state.user = null; const o = await call(l3, ROUTES[rname]); eq(o.status, 401, 'dashboard endpoint ' + rname + ' refuses an unauthenticated visitor'); eq(touched(), 0, rname + ': nothing was read') }
    for (const rname of ['list', 'status', 'detail', 'media']) { reset(); const l3 = makeLoader(); state.user = { id: OTHER }; state.cookie = await sign(l3, OTHER); state.adminRow = null; const o = await call(l3, ROUTES[rname]); eq(o.status, 403, 'dashboard endpoint ' + rname + ' refuses a signed-in non-admin') }
    // A read-only verb never mutates: the five dashboard endpoints make no write-capable database call
    for (const rname of ['list', 'status', 'detail', 'media']) { reset(); const l3 = makeLoader(); await asAdmin(l3); state.items = [{ id: ITEM, target_post_id: TARGET, publish_state: 'draft', package: { article: { title: 't' } }, package_rev: 1 }]; await call(l3, ROUTES[rname]); ok(calls.rpc.every((c) => ['content_is_approver', 'content_health', 'content_buffer_status', 'content_package_hash', 'content_render_post', 'content_render_hash'].includes(c.name)), rname + ': only read-only database functions were called'); ok(!calls.storage.some((x) => ['upload', 'remove'].includes(x.op)), rname + ': no storage write') }
    // GET endpoints reject the mutating verbs at the framework level: only the handlers that exist are exported
    for (const rname of ['status', 'detail', 'media']) { const mod = makeLoader().load(ROUTES[rname].file); deep(Object.keys(mod).filter((k) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(k)), rname === 'status' || rname === 'detail' || rname === 'media' ? ['GET'] : [], rname + ': exports GET only') }
    deep(Object.keys(makeLoader().load(ROUTES.list.file)).filter((k) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(k)).sort(), ['GET', 'POST'], 'the collection route exports GET and POST only (POST = reserve an empty draft)')
    // the pure helpers
    const cs = makeLoader().load('src/lib/content-publishing/config-status.ts')
    eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + '.supabase.co/' }), good, 'trailing slash tolerated'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'http://' + REF + '.supabase.co' }), null, 'http is refused'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://evil.com/' + REF + '.supabase.co' }), null, 'a look-alike host is refused'); eq(cs.expectedPublicBaseUrl({}), null, 'unset'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'x' + 'https://' + REF + '.supabase.co' }), null, 'a prefix before the scheme is refused'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + '.supabase.co.evil.com' }), null, 'a suffix after the host is refused'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + 'Xsupabase.co' }), null, 'the dot in the host is literal'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF.toUpperCase() + '.supabase.co' }), null, 'uppercase refs are refused'); eq(cs.expectedPublicBaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'https://' + REF + '.supabase.co/rest/v1' }), null, 'a path is refused')
  }

  console.log(`content publishing API: ${checks} checks passed`)
}

main().catch((e) => { console.error(e); process.exit(1) })
