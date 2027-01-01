// Shared loader for the content publishing end-to-end tests: runs the REAL TypeScript route handlers and modules against
// the local Supabase stand-in. Only the edges are replaced: Next's request context, the session cookie lookup, the cache
// refresh, the clock-free rate limiter and the email provider.
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { KEYS } = require('./supabase-stub.cjs')
const root = path.resolve(__dirname, '..', '..')
const REF = 'scratchscratch000000'
const MEDIA_BASE = `https://${REF}.supabase.co/storage/v1/object/public/blog-publishing/`

class NextRes extends Response { static json(v, init) { return Response.json(v, init) } }

function createSite(stub, { admin, env: extraEnv = {} }) {
  const state = { user: { id: admin }, cookie: undefined, sent: [], emailError: null, refreshed: [] }
  const env = { NODE_ENV: 'test', NEXT_PUBLIC_SUPABASE_URL: stub.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: KEYS.anon, SUPABASE_SERVICE_ROLE_KEY: KEYS.service,
    ADMIN_2FA_COOKIE_SECRET: 'local-test-secret-that-is-long-enough', CRON_SECRET: 'local-cron-secret-0123456789', NEXT_PUBLIC_SITE_URL: 'https://hbeedigitals.com',
    RESEND_API_KEY: 'local-not-a-key', CONTENT_WORKER_ENABLED: 'true', ...extraEnv }
  const cache = new Map()
  function load(rel) {
    let file = path.resolve(root, rel)
    if (!path.extname(file)) file = ['.ts', '.tsx', '/index.ts'].map((x) => file + x).find((x) => fs.existsSync(x))
    if (cache.has(file)) return cache.get(file).exports
    const mod = { exports: {} }; cache.set(file, mod)
    const req = (name) => {
      if (name === 'next/server') return { NextResponse: NextRes }
      if (name === 'next/cache') return { revalidatePath: (p) => state.refreshed.push(p) }
      if (name === 'next/headers') return { cookies: () => ({ get: (n) => (n === 'admin_2fa_verified' && state.cookie ? { value: state.cookie } : undefined) }) }
      if (name === 'react') return { cache: (f) => f }
      if (name === 'resend') return { Resend: class { emails = { send: async (m, o) => { if (state.emailError) return { data: null, error: { message: state.emailError } }; state.sent.push({ ...m, key: o?.idempotencyKey }); return { data: { id: 'x' }, error: null } } } } }
      if (name === '@/lib/supabase-server') return { createServerSupabaseClient: () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }
      if (name === '@/lib/rate-limit') return { checkRateLimit: async () => ({ ok: true, degraded: false }) }
      if (name === '@/lib/emails/email-log') return { recordEmailLog: async () => {} }
      if (name.startsWith('@/')) return load('src/' + name.slice(2))
      if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
      return require(name)
    }
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText
    new Function('require', 'module', 'exports', 'process', 'console', js)(req, mod, mod.exports, { env }, { log() {}, warn() {}, error() {} })
    return mod.exports
  }

  /** The public site, including its page cache: a page stays as first served until it is refreshed. */
  const pages = new Map()
  const site = { down: null, broken: null }
  async function visit(url, init = {}) {
    if (url.startsWith(MEDIA_BASE)) return fetch(url.replace(`https://${REF}.supabase.co`, stub.url), { method: init.method })
    const slug = url.replace('https://hbeedigitals.com/insights/', '')
    if (site.down) return new Response('down', { status: site.down })
    if (site.broken) return new Response(site.broken, { status: 200 })
    if (!pages.has(slug)) {
      const detail = await load('src/lib/site/insights-data.ts').getInsightDetail(slug), seo = detail && await load('src/lib/site/insights-data.ts').getInsightSeo(slug)
      pages.set(slug, detail ? { status: 200, html: `<html><head><script type="application/ld+json">${JSON.stringify(seo.blogPostingLd).replace(/</g, '\\u003c')}</script></head><body><h1 class="t">${detail.title.replace(/&/g, '&amp;')}</h1>${detail.html}</body></html>` } : { status: 404, html: 'not found' })
    }
    const p = pages.get(slug)
    return new Response(p.html, { status: p.status, headers: { 'content-type': 'text/html' } })
  }

  const { createClient } = require('@supabase/supabase-js')
  const client = (key) => createClient(stub.url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const service = client(KEYS.service), anon = client(KEYS.anon)
  const tick = (over = {}) => load('src/lib/content-publishing/worker.ts').runContentTick({
    db: service, anon, siteOrigin: 'https://hbeedigitals.com', fetcher: visit, refresh: (slug) => { pages.clear(); state.refreshed.push(slug) },
    sendAlert: load('src/lib/content-publishing/alert-email.ts').sendContentAlert, sleep: async () => {}, ...over })

  async function call(file, method, { params, body, url = '/x', headers = {} } = {}) {
    const mod = load(file), origin = 'https://hbeedigitals.com'
    const res = await mod[method](new Request(origin + url, { method, headers: { origin, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), { params })
    return { status: res.status, json: await res.json().catch(() => null) }
  }
  const signIn = async (id = admin) => { state.user = { id }; state.cookie = await load('src/lib/admin-2fa-cookie.ts').signAdmin2FACookie(id) }
  return { state, env, load, pages, site, visit, service, anon, tick, call, signIn }
}
module.exports = { createSite, MEDIA_BASE, REF, root }
