// End-to-end test of the blog publishing system: draft, images, approval, schedule, publishing, live check, failures,
// recovery, alerts, pause and resume. Real route handlers, real worker, real supabase-js, real PostgreSQL and the real
// content schema. No production system is contacted; a non-local database is refused.
//
//   CONTENT_SQL_DIR  folder with setup-pg.sql and c1-forward-v24.sql (kept outside this public repository)
//   CONTENT_PG_MODULE path of the `pg` package     CONTENT_PGPORT port of a throwaway local PostgreSQL 14+
const assert = require('node:assert/strict'), crypto = require('node:crypto')
if (!process.env.CONTENT_SQL_DIR || !process.env.CONTENT_PG_MODULE || !process.env.CONTENT_PGPORT) { console.error('NOT RUN: set CONTENT_SQL_DIR, CONTENT_PG_MODULE and CONTENT_PGPORT (see the file header).'); process.exit(2) }
const pg = require(process.env.CONTENT_PG_MODULE)
const { createStub, freshDatabase, KEYS } = require('./content-e2e/supabase-stub.cjs')
const { createSite, MEDIA_BASE } = require('./content-e2e/harness.cjs')

const ADMIN = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222'
const A = 'src/app/api/admin/content', CRON = 'src/app/api/cron/content-publishing/route.ts'
const connection = { host: '127.0.0.1', port: Number(process.env.CONTENT_PGPORT), user: 'postgres' }
let checks = 0
const eq = (a, b, m) => { checks += 1; assert.deepEqual(a, b, m) }
const ok = (v, m) => { checks += 1; assert.ok(v, m) }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const png = (w, h, seed) => { const b = Buffer.alloc(200, seed); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]).copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b }
const drop = () => { throw Object.assign(new Error('connection lost'), { drop: true }) }

async function world(name, fn) {
  const database = `hbee_scratch_${name}`
  await freshDatabase({ pg, connection, sqlDir: process.env.CONTENT_SQL_DIR, name: database })
  const stub = await createStub({ pg, connection: { ...connection, database } })
  const s = createSite(stub, { admin: ADMIN }), q = async (sql, v) => (await stub.pool.query(sql, v)).rows
  await q(`INSERT INTO admin_users (user_id) VALUES ($1), ($2)`, [ADMIN, OTHER])
  await q(`UPDATE content_settings SET approver_user_ids = ARRAY[$1::uuid], public_media_bucket = 'blog-publishing', public_media_base_url = $2, alert_recipients = ARRAY['owner@example.test']`, [ADMIN, MEDIA_BASE])
  await q(`INSERT INTO blog_posts (title, slug, content, status) VALUES ('A private draft', 'private-draft', 'x', 'draft')`)
  await s.signIn()
  let seed = 0, day = 1
  const api = {
    draft: async () => (await s.call(`${A}/route.ts`, 'POST', { headers: { 'idempotency-key': crypto.randomUUID() } })),
    upload: async (id, bytes) => {
      const claim = { sha256: sha(bytes), bytes: bytes.length, mime: 'image/png' }
      const i = await s.call(`${A}/[id]/media/initiate/route.ts`, 'POST', { params: { id }, body: claim }); if (i.status !== 200) return i
      const put = await fetch(i.json.upload.signedUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: bytes }); ok(put.ok, 'signed upload accepted')
      return s.call(`${A}/[id]/media/finalize/route.ts`, 'POST', { params: { id }, body: claim })
    },
    detail: async (id) => (await s.call(`${A}/[id]/route.ts`, 'GET', { params: { id } })).json,
    save: (id, pkg, rev, ack) => s.call(`${A}/[id]/package/route.ts`, 'PUT', { params: { id }, body: { package: pkg, expected_rev: rev, ...(ack ? { ack_invalidation: true } : {}) } }),
    approve: async (id) => { const d = await api.detail(id); return s.call(`${A}/[id]/approve/route.ts`, 'POST', { params: { id }, body: { package_hash: d.preview.package_hash, render_hash: d.preview.render_hash, media_attest: (d.item.package.media ?? []).map(({ key, sha256, bytes }) => ({ key, sha256, bytes })) } }) },
    schedule: (id, local_date) => s.call(`${A}/[id]/schedule/route.ts`, 'POST', { params: { id }, body: { local_date } }),
    action: (id, action) => s.call(`${A}/[id]/action/route.ts`, 'POST', { params: { id }, body: { action } }),
    check: () => s.call(`${A}/safety-check/route.ts`, 'POST', { body: {} }),
    resume: (body) => s.call(`${A}/resume/route.ts`, 'POST', { body }),
    pause: () => s.call(`${A}/pause/route.ts`, 'POST', { body: {} }),
    state: async (id) => (await q('SELECT publish_state AS s FROM content_items WHERE id = $1', [id]))[0].s,
    alerts: async () => (await q(`SELECT kind FROM content_alerts WHERE state = 'open' AND kind NOT LIKE 'buffer%' ORDER BY kind`)).map((r) => r.kind),
    posts: async (slug) => q('SELECT id, status, published_at FROM blog_posts WHERE slug = $1', [slug]),
  }
  const pkg = (slug, media, title = `Title of ${slug}`) => ({ schema: 'hbee.content.package/1',
    article: { title, slug, excerpt: 'A clear summary that is long enough to pass.', author: 'Habeeb Ismaila', read_time_minutes: 4, tags: ['Growth'],
      content_html: `<h2>First section</h2><p>${'Useful words for the reader. '.repeat(12)}</p>${media.some((m) => m.role === 'inline') ? '<figure><img src="{{media:inline-1}}" alt="Chart" loading="lazy"></figure>' : ''}` },
    seo: { seo_title: `SEO ${title}`, seo_description: 'What the article covers.', focus_keyword: 'growth' }, media, editorial: { ai_assisted: false } })
  /** A complete article, authored through the real API, approved and scheduled, then moved to `ago` minutes in the past. */
  async function ready(slug, { ago = 5, images = true, title } = {}) {
    const id = (await api.draft()).json.item_id, media = []
    if (images) for (const [key, role] of [['featured', 'featured'], ['inline-1', 'inline'], ['square', 'social']]) { const b = png(1200, 630, ++seed), f = await api.upload(id, b); eq(f.status, 200, 'image verified'); media.push({ key, role, sha256: f.json.sha256, bytes: f.json.bytes, mime: f.json.mime, width: f.json.width, height: f.json.height, alt: `Picture ${key}` }) }
    eq((await api.save(id, pkg(slug, media, title), 1)).status, 200, 'saved'); eq((await api.approve(id)).json.result, 'approved', 'approved')
    const d = new Date(Date.now() + 86400000 * (++day)).toISOString().slice(0, 10); eq((await api.schedule(id, d)).json.result, 'scheduled', 'scheduled')
    if (ago !== null) await q(`UPDATE content_items SET scheduled_for = now() - make_interval(mins => $2::int, secs => $3::int) WHERE id = $1`, [id, ago, day])
    return id
  }
  /** Lets every wait (back-off, alert cool-down) elapse. */
  const later = () => q(`UPDATE content_items SET next_attempt_at = NULL WHERE next_attempt_at IS NOT NULL`)
  const live = async () => { eq((await api.check()).status, 200, 'safety check passes'); const due = (await q(`SELECT count(*)::int n FROM content_items WHERE publish_state IN ('scheduled','failed_handoff') AND NOT is_paused AND scheduled_for <= now()`))[0].n; eq((await api.resume({ confirm: 'RESUME', accept_due: due })).json?.result, 'ok', 'resumed') }
  try { await fn({ s, stub, q, api, ready, later, live, pkg }) } finally { await stub.close(); const c = new pg.Client({ ...connection, database: 'postgres' }); await c.connect(); await c.query(`DROP DATABASE IF EXISTS ${database}`); await c.end() }
  console.log(`  ok  ${name}`)
}

const TESTS = {
  workflow: () => world('workflow', async ({ s, stub, q, api, ready, live }) => {
    const id = await ready('first-article', { title: 'Growth & trust' })
    // Paused: nothing moves, however often it runs.
    let t = await s.tick(); eq([t.ok, t.paused, t.published], [true, true, 0], 'a paused system publishes nothing'); eq(await api.state(id), 'scheduled', 'still queued')
    // Resume needs every condition.
    await q('UPDATE content_settings SET rls_last_ok = false')
    eq((await api.resume({})).json.error, 'confirmation_required', 'the typed word is required')
    eq((await api.resume({ confirm: 'RESUME' })).json, { error: 'due_items', message: '1 article(s) are already due and would be published at the next run.', due: 1 }, 'overdue articles are announced')
    eq((await api.resume({ confirm: 'RESUME', accept_due: 1 })).json.error, 'rls_recheck_required', 'the safety check must have passed')
    s.env.CONTENT_WORKER_ENABLED = undefined; eq((await api.resume({ confirm: 'RESUME', accept_due: 1 })).json.error, 'worker_not_enabled', 'no resume where the worker is off'); s.env.CONTENT_WORKER_ENABLED = 'true'
    await s.signIn(OTHER); eq((await api.resume({ confirm: 'RESUME', accept_due: 1 })).status, 403, 'another admin who is not an approver cannot resume'); eq((await api.check()).status, 403, 'or run the check'); await s.signIn()
    eq((await q('SELECT publishing_paused p FROM content_settings'))[0].p, true, 'still paused after every refusal')
    // A visitor looked first, so a "not found" page is cached.
    eq((await s.visit('https://hbeedigitals.com/insights/first-article')).status, 404, 'not public before publishing')
    await live()
    eq((await q(`SELECT actor_user_id::text a FROM content_events WHERE event_type = 'resumed' AND item_id IS NULL`))[0].a, ADMIN, 'resume is recorded with who did it')
    t = await s.tick(); eq([t.ok, t.published, t.verified, t.failed], [true, 1, 1, 0], 'published and verified in one run')
    eq(await api.state(id), 'verified', 'verified'); const posts = await api.posts('first-article'); eq(posts.length, 1, 'one post'); eq(posts[0].status, 'published', 'published')
    const page = await (await s.visit('https://hbeedigitals.com/insights/first-article')).text(); ok(page.includes('Growth &amp; trust') && page.includes(MEDIA_BASE), 'visitors get the article with its public image')
    const pub = [...stub.objects.keys()].filter((k) => k.startsWith('blog-publishing/')); eq(pub.length, 2, 'the featured and inline images are public; the social image never is')
    t = await s.tick(); eq([t.published, t.verified], [0, 0], 'a second run does nothing'); eq((await api.posts('first-article')).length, 1, 'still one post'); eq(await api.alerts(), [], 'no alerts')
    // Not due yet
    const future = await ready('future-article', { ago: null }); t = await s.tick(); eq(t.published, 0, 'nothing is published before its time'); eq(await api.state(future), 'scheduled', 'waiting'); eq((await api.posts('future-article')).length, 0, 'and no row exists')
    // Held item
    const held = await ready('held-article'); eq((await api.action(held, 'pause')).status, 200, 'held'); t = await s.tick(); eq(t.published, 0, 'a held article is skipped'); await api.action(held, 'resume'); t = await s.tick(); eq(t.published, 1, 'and goes out once released')
    // Global pause
    const p = await ready('paused-article'); eq((await api.pause()).status, 200, 'paused'); t = await s.tick(); eq([t.paused, t.published], [true, 0], 'the pause switch stops publishing'); eq(await api.state(p), 'scheduled', 'nothing lost')
    const act = await s.call(`${A}/activity/route.ts`, 'GET'); ok(act.json.events.length > 10, 'history is available')
  }),
  concurrency: () => world('concurrency', async ({ s, q, api, ready, live }) => {
    const ids = [await ready('race-one'), await ready('race-two'), await ready('race-three')]; await live()
    const runs = await Promise.all([1, 2, 3, 4, 5].map(() => s.tick()))
    eq(runs.reduce((n, r) => n + r.published, 0), 3, 'five simultaneous runs publish each article once')
    for (const slug of ['race-one', 'race-two', 'race-three']) eq((await api.posts(slug)).length, 1, `${slug}: one post`)
    eq((await q(`SELECT max(n)::int m FROM (SELECT count(*) n FROM content_events WHERE event_type = 'handoff_completed' GROUP BY item_id) x`))[0].m, 1, 'one hand-off each')
    await s.tick(); for (const id of ids) eq(await api.state(id), 'verified', 'all verified')
  }),
  failures: () => world('failures', async ({ s, stub, q, api, ready, later, live, pkg }) => {
    await live()
    // Storage outage, then recovery
    let id = await ready('storage-outage'); stub.faults.storage = (m, p) => { if (m === 'GET' && p.includes('blog-staging')) drop() }
    let t = await s.tick(); eq([t.published, t.failed], [0, 1], 'a storage outage publishes nothing'); eq(await api.state(id), 'failed_handoff', 'kept for retry'); eq((await api.posts('storage-outage')).length, 0, 'no half-published post')
    t = await s.tick(); eq(t.failed, 0, 'no immediate hammering: back-off applies'); stub.faults.storage = null; await later(); t = await s.tick(); eq([t.published, t.verified], [1, 1], 'the retry succeeds')
    // Answer lost AFTER the database committed
    id = await ready('lost-after'); let once = true; stub.faults.rpcAfter = (n) => { if (n === 'content_handoff_apply' && once) { once = false; drop() } }
    t = await s.tick(); eq([t.published, t.verified], [1, 1], 'a lost answer is reconciled with the real state'); eq((await api.posts('lost-after')).length, 1, 'no duplicate'); stub.faults.rpcAfter = null
    // Answer lost BEFORE the database committed
    id = await ready('lost-before'); once = true; stub.faults.rpcBefore = (n) => { if (n === 'content_handoff_apply' && once) { once = false; drop() } }
    t = await s.tick(); eq(t.published, 0, 'not published'); eq(await api.state(id), 'failed_handoff', 'queued for retry'); stub.faults.rpcBefore = null; await later(); await s.tick(); eq(await api.state(id), 'verified', 'then published')
    // A worker that died mid-claim
    id = await ready('dead-worker'); await q(`SELECT * FROM content_claim('handoff', 1, gen_random_uuid())`); t = await s.tick(); eq(t.published, 0, 'a live lease is respected')
    await q(`UPDATE content_items SET lease_expires_at = now() - interval '1 second' WHERE id = $1`, [id]); await s.tick(); eq(await api.state(id), 'failed_handoff', 'the lapsed claim is recovered'); await later(); await s.tick(); eq(await api.state(id), 'verified', 'and published')
    // Paused between the claim and the publish
    id = await ready('pause-midway'); stub.faults.rpcBefore = async (n) => { if (n === 'content_handoff_apply') await q(`SELECT content_pause($1)`, [ADMIN]) }
    t = await s.tick(); stub.faults.rpcBefore = null; eq([t.published, t.released], [0, 1], 'a pause in the middle of a run still stops it'); eq(await api.state(id), 'scheduled', 'the article is back in the queue'); eq((await q('SELECT handoff_attempts n FROM content_items WHERE id=$1', [id]))[0].n, 0, 'without using up an attempt'); eq((await api.posts('pause-midway')).length, 0, 'no post')
    await live(); await s.tick(); eq(await api.state(id), 'verified', 'published after resuming')
    // Substituted image
    eq(await api.alerts(), [], 'no open alert so far'); s.state.sent.length = 0
    id = await ready('tampered'); const key = [...stub.objects.keys()].find((k) => k.startsWith(`blog-staging/${id}/`)); stub.objects.set(key, { bytes: png(1200, 630, 99), type: 'image/png' })
    t = await s.tick(); eq([t.published, t.failed], [0, 1], 'a changed image is never published'); eq(await api.state(id), 'dead', 'stopped'); eq(await api.alerts(), ['media_integrity'], 'alert raised'); eq((await api.posts('tampered')).length, 0, 'no post')
    const mail = s.state.sent.filter((m) => /Action needed/.test(m.subject) && m.html.includes(id)); eq(mail.length, 1, 'the owner is emailed once'); eq(mail[0].to, ['owner@example.test'], 'at the configured address'); ok(!/tampered|scratch/.test(mail[0].text), 'with no article text or configuration')
    await s.tick(); eq(s.state.sent.filter((m) => m.html.includes(id)).length, 1, 'not again within the cool-down')
    const d = await api.detail(id), fixed = []; for (const m of d.item.package.media) { const b = png(1200, 630, 120 + fixed.length), f = await api.upload(id, b); fixed.push({ ...m, sha256: f.json.sha256, bytes: f.json.bytes }) }
    eq((await api.save(id, pkg('tampered', fixed), d.item.package_rev)).json.error, 'would_invalidate', 'editing an approved article warns first'); eq((await api.save(id, pkg('tampered', fixed), d.item.package_rev, true)).status, 200, 'then the owner can fix it')
    await s.tick(); eq(await api.alerts(), [], 'the alert closes once the article is being fixed')
    // Slug already used by another post
    id = await ready('taken-slug'); await q(`INSERT INTO blog_posts (title, slug, content, status) VALUES ('Older', 'taken-slug', 'x', 'draft')`); await s.tick(); eq(await api.state(id), 'dead', 'a used address stops the article'); eq(await api.alerts(), ['slug_conflict'], 'with an alert'); eq((await api.posts('taken-slug')).length, 1, 'and the older post is untouched')
    // Missed by too long, then rescheduled
    id = await ready('too-late', { ago: 60 * 50 }); await s.tick(); eq(await api.state(id), 'dead', 'a slot missed by two days is never published late'); eq((await api.action(id, 'retry')).json.error, 'needs_reschedule', 'retry asks for a new date'); eq((await api.schedule(id, new Date(Date.now() + 86400000 * 40).toISOString().slice(0, 10))).status, 200, 'it can be rescheduled'); await s.tick(); eq(await api.alerts(), ['slug_conflict'], 'and its alert closes')
    const alertId = (await q(`SELECT id FROM content_alerts WHERE state='open' AND kind='slug_conflict'`))[0].id; eq((await s.call(`${A}/alerts/route.ts`, 'POST', { body: { alert_id: alertId } })).status, 200, 'the owner can dismiss an alert'); eq(await api.alerts(), [], 'dismissed')
    // Late but tolerable
    id = await ready('bit-late', { ago: 180 }); t = await s.tick(); eq(t.published, 1, 'three hours late is still published'); await s.tick(); eq(await api.alerts(), [], 'and mentioned once only')
    // Retries run out
    id = await ready('gives-up'); stub.faults.storage = (m, p) => { if (m === 'GET' && p.includes('blog-staging')) drop() }; for (let i = 0; i < 5; i += 1) { await s.tick(); await later() } stub.faults.storage = null
    eq(await api.state(id), 'dead', 'five failures stop the article'); eq((await api.alerts()).length, 1, 'with an alert'); eq((await api.action(id, 'retry')).status, 200, 'the owner can retry'); await s.tick(); eq(await api.state(id), 'verified', 'and it publishes')
  }),
  verification: () => world('verification', async ({ s, q, api, ready, later, live }) => {
    await live()
    let id = await ready('page-down'); s.site.down = 500; let t = await s.tick(); eq([t.published, t.verified, t.failed], [1, 0, 1], 'published, but not claimed as live'); eq(await api.state(id), 'failed_verification', 'to be checked again')
    s.site.down = null; await later(); t = await s.tick(); eq([t.published, t.verified], [0, 1], 'verified later without publishing again'); eq((await api.posts('page-down')).length, 1, 'one post')
    id = await ready('wrong-page'); s.site.broken = '<h1>Something else</h1>'; t = await s.tick(); eq(t.verified, 0, 'a 200 page that is not the article does not count'); eq((await q('SELECT verification_result->>\'code\' c FROM content_items WHERE id=$1', [id]))[0].c, 'page_wrong_article', 'with the reason')
    for (let i = 0; i < 6; i += 1) { await later(); await s.tick() } eq(await api.state(id), 'verify_dead', 'checks stop after six tries'); eq(await api.alerts(), ['verification_failed'], 'and alert'); s.site.broken = null
    eq((await api.action(id, 'retry')).status, 200, 'the owner can re-check'); await s.tick(); eq(await api.state(id), 'verified', 'and it passes'); eq(await api.alerts(), [], 'alert closed')
    id = await ready('owner-confirms'); s.site.down = 503; for (let i = 0; i < 7; i += 1) { await s.tick(); await later() } eq((await api.action(id, 'manual_verify')).status, 200, 'or confirm by hand'); eq(await api.state(id), 'verified', 'confirmed'); s.site.down = null
    id = await ready('edited-after'); s.site.down = 500; await s.tick(); s.site.down = null; await q(`UPDATE blog_posts SET content = content || '<p>changed</p>' WHERE slug = 'edited-after'`); await later(); t = await s.tick(); eq(t.verified, 0, 'a post that differs from the approved article is not confirmed')
  }),
  safety: () => world('safety', async ({ s, stub, q, api, ready, live }) => {
    await live(); const id = await ready('behind-the-gate')
    stub.faults.rest = (t, role) => { if (t === 'blog_posts' && role === 'anon') drop() }
    let t = await s.tick(); eq([t.published, t.safety], [0, 'canary_required'], 'when the check cannot be completed nothing is published'); eq((await q('SELECT publishing_paused p FROM content_settings'))[0].p, false, 'and a passing outage does not pause the system'); stub.faults.rest = null
    await q(`ALTER POLICY blog_posts_read_published ON blog_posts USING (true)`)
    t = await s.tick(); eq([t.published, t.paused], [0, true], 'exposed drafts pause publishing at once'); eq(t.safety, 'rls_canary_leak', 'with the reason'); eq(await api.alerts(), ['rls_gate_failed'], 'and a critical alert'); eq(s.state.sent.length >= 1, true, 'emailed even though paused')
    eq((await api.resume({ confirm: 'RESUME', accept_due: 1 })).json.error, 'rls_not_ok', 'resume is refused'); const a = (await q(`SELECT id FROM content_alerts WHERE state='open' AND kind='rls_gate_failed'`))[0].id; eq((await s.call(`${A}/alerts/route.ts`, 'POST', { body: { alert_id: a } })).status, 409, 'and the alert cannot be dismissed')
    await q(`ALTER POLICY blog_posts_read_published ON blog_posts USING (status = 'published' AND (published_at IS NULL OR published_at <= now()))`)
    t = await s.tick(); eq([t.paused, t.published, await api.state(id)], [true, 0, 'scheduled'], 'repair never resumes by itself'); await live(); await s.tick(); eq(await api.state(id), 'verified', 'the owner resumes it')
    await q(`UPDATE content_settings SET last_tick_at = now() - interval '30 hours'`); await s.tick(); eq(await api.alerts(), ['worker_silent'], 'a stopped schedule is reported'); await s.tick(); eq(await api.alerts(), [], 'and closes when it runs again')
    // Browser roles reach nothing
    const user = 'token-of-a-signed-in-user'; stub.users.set(user, { id: OTHER })
    const { createClient } = require('@supabase/supabase-js')
    for (const [role, client] of [['anon', s.anon], ['authenticated', createClient(stub.url, KEYS.anon, { auth: { persistSession: false }, global: { headers: { authorization: `Bearer ${user}` } } })]]) {
      for (const table of ['content_items', 'content_settings', 'content_events', 'content_alerts']) eq((await client.from(table).select('*')).error?.code, '42501', `${role} cannot read ${table}`)
      for (const [fn, args] of [['content_resume', { p_actor: ADMIN }], ['content_claim', { p_op: 'handoff', p_limit: 1, p_run: ADMIN }], ['content_approve', { p_item: id, p_actor: ADMIN, p_expected_package_hash: 'x', p_expected_render_hash: 'x', p_media_attest: [] }], ['content_handoff_apply', { p_item: id, p_token: ADMIN, p_run: ADMIN }]]) eq((await client.rpc(fn, args)).error?.code, '42501', `${role} cannot call ${fn}`)
      ok((await client.storage.from('blog-staging').download('x')).error, `${role} cannot read staged images`)
    }
  }),
  alerts: () => world('alerts', async ({ s, q, api, live }) => {
    await live(); await q(`SELECT content_alert_upsert('publication_failed','critical','k:one',NULL,NULL,'Something failed','{}')`)
    const open = async () => (await q(`SELECT notify_state n, notify_failures f FROM content_alerts WHERE dedupe_key='k:one'`))[0]
    s.env.RESEND_API_KEY = undefined; let t = await s.tick(); eq(t.alertsSent, 0, 'nothing sent without an email key'); eq(await open(), { n: 'pending', f: 0 }, 'and no attempt is used up'); s.env.RESEND_API_KEY = 'local-not-a-key'
    s.state.emailError = 'rejected'; for (let i = 0; i < 4; i += 1) await s.tick(); eq(await open(), { n: 'failed', f: 3 }, 'a rejected email is tried three times'); s.state.emailError = null
    await q(`UPDATE content_alerts SET notify_failures = 0 WHERE dedupe_key='k:one'`); s.state.sent.length = 0; t = await s.tick(); ok(s.state.sent.some((m) => m.subject === 'Action needed: Something failed'), 'then sent')
    const keys = s.state.sent.map((m) => m.key); eq(new Set(keys).size, keys.length, 'every notice has its own duplicate-protection key')
    await q(`UPDATE content_settings SET alert_recipients = '{}'`); await q(`UPDATE content_alerts SET last_notified_at = now() - interval '1 day'`); s.state.sent.length = 0; await s.tick(); eq(s.state.sent.length, 0, 'no recipients, no email')
  }),
  endpoint: () => world('endpoint', async ({ s, stub, q }) => {
    const auth = { authorization: 'Bearer local-cron-secret-0123456789' }, n = () => stub.calls.length
    for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: 'local-cron-secret-0123456789' }]) { const c = n(); eq((await s.call(CRON, 'GET', { headers })).status, 401, 'the worker address needs the secret'); eq(n(), c, 'nothing was touched') }
    s.env.CRON_SECRET = undefined; eq((await s.call(CRON, 'GET', { headers: { authorization: 'Bearer undefined' } })).status, 401, 'no secret configured means refused'); s.env.CRON_SECRET = 'local-cron-secret-0123456789'
    for (const env of [{ CONTENT_WORKER_ENABLED: undefined }, { CONTENT_WORKER_ENABLED: '1' }, { VERCEL: '1', VERCEL_ENV: 'preview' }, { VERCEL: '1', VERCEL_ENV: undefined }]) { const old = { ...s.env }; Object.assign(s.env, env); const c = n(); eq((await s.call(CRON, 'GET', { headers: auth })).json, { result: 'disabled' }, 'switched off: ' + JSON.stringify(env)); eq(n(), c, 'nothing was touched'); for (const k of Object.keys(s.env)) delete s.env[k]; Object.assign(s.env, old) }
    Object.assign(s.env, { VERCEL: '1', VERCEL_ENV: 'production' }); const r = await s.call(CRON, 'POST', { headers: auth }); eq([r.status, r.json.result, r.json.paused, r.json.published], [200, 'done', true, 0], 'enabled but paused: it runs and publishes nothing')
    ok((await q('SELECT last_tick_at t FROM content_settings'))[0].t, 'the run is recorded'); eq(Object.values(r.json).every((v) => ['string', 'number', 'boolean'].includes(typeof v)), true, 'the public log gets counts only')
  }),
}
;(async () => {
  const only = process.argv.slice(2), names = only.length ? only : Object.keys(TESTS), failed = []
  for (const n of names) { try { await TESTS[n]() } catch (e) { failed.push(n); console.error(`  FAIL ${n}: ${e.message}\n${(e.stack || '').split('\n').filter((l) => /test-content-publishing-e2e/.test(l)).slice(0, 2).join('\n')}`) } }
  console.log(`content publishing end to end: ${checks} checks, ${failed.length ? 'FAILED: ' + failed.join(', ') : 'all passed'}`); process.exit(failed.length ? 1 : 0)
})()
