// src/lib/content-publishing/worker.ts
//
// SERVER-ONLY. One run ("tick") of the publishing worker. Everything external is injected, so the same code runs in the
// cron route and in the end-to-end tests against a real PostgreSQL.
//
// The DATABASE decides what may happen: claims, leases, attempts, back-off, the pause switch, hashes and the single
// blog_posts write all live in the content_* functions. This module only sequences them and does the work the database
// cannot do (copy images, refresh pages, look at the public page, send email).
//
// WHY A DUPLICATE CANNOT BE PUBLISHED
//   * content_claim hands an item to one worker at a time (row lock + token + lease).
//   * content_handoff_apply is the only publisher. It re-checks token, pause, due time and hashes in one transaction and
//     writes a row with a pre-reserved id, so a repeat finds its own row instead of creating another.
//   * Verification never writes blog_posts.
//
// WHEN AN ANSWER IS LOST (timeout after the database may have committed) the worker asks content_reconcile what really
// happened. If even that fails it records nothing: the lease expires and the next run recovers the item.

import { randomUUID } from 'node:crypto'
import { checkLivePage, type FetchLike, type LiveResult } from './live-check'
import { runSafetyCheck } from './safety'
import { promoteMediaToPublic } from './storage'

export type AlertToSend = { id: string; kind: string; severity: string; title: string; itemId: string | null; occurrences: number; sequence: string }
export type AlertOutcome = 'sent' | 'failed' | 'not_configured'

export type WorkerDeps = {
  db: any
  anon: any
  siteOrigin: string
  fetcher: FetchLike
  /** Refreshes the public pages an article appears on. */
  refresh: (slug: string) => void | Promise<void>
  sendAlert: (alert: AlertToSend, recipients: string[]) => Promise<AlertOutcome>
  now?: () => Date
  sleep?: (ms: number) => Promise<void>
  /** Time this run may use. Work is not STARTED late; anything cut off is recovered by its lease. */
  budgetMs?: number
}

export type TickSummary = {
  ok: boolean; code: string; paused: boolean; safety: string
  published: number; verified: number; failed: number; released: number; alertsSent: number; alertsFailed: number
}

/** Problems a retry cannot fix: the approved bytes or the approved package are not what they should be. */
const PERMANENT = new Set([
  'bad_media_entry', 'unexpected_source_path', 'unexpected_target_path', 'public_object_differs', 'source_bad_dimensions',
  'source_empty', 'source_too_large', 'source_unsupported_type', 'source_type_mismatch', 'source_size_mismatch', 'source_hash_mismatch',
  'not_approved', 'package_hash_mismatch', 'package_invalid', 'render_hash_mismatch',
])
/** Results for which content_handoff_apply has already moved the item to its final state and raised the alert. */
const ALREADY_SETTLED = new Set(['integrity_failure', 'validity_expired', 'stale_schedule', 'id_collision', 'slug_conflict'])
const VERIFY_TRIES = 3
const VERIFY_WAIT_MS = 4000
const SILENT_AFTER_MS = 26 * 60 * 60 * 1000

export async function runContentTick(deps: WorkerDeps): Promise<TickSummary> {
  const { db } = deps
  const now = deps.now ?? (() => new Date())
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const started = Date.now()
  const budget = deps.budgetMs ?? 50_000
  const spent = (share: number) => Date.now() - started > budget * share
  const run = randomUUID()
  const out: TickSummary = { ok: false, code: 'not_run', paused: true, safety: 'not_run', published: 0, verified: 0, failed: 0, released: 0, alertsSent: 0, alertsFailed: 0 }

  const before = await db.from('content_settings').select('last_tick_at, publishing_paused').maybeSingle()
  const begin = await db.rpc('content_tick_begin', { p_run: run })
  if (begin.error || !begin.data) return { ...out, code: 'database_unavailable' }

  const safety = await runSafetyCheck(db, deps.anon, run, now())
  out.safety = safety.code
  // Lapsed leases and exhausted retries are settled even while paused. Nothing here publishes.
  const recovered = await db.rpc('content_recover_stale', { p_run: run })

  out.paused = begin.data.paused !== false || safety.paused
  if (!out.paused && safety.ok && begin.data.selftest_ok === true && !recovered.error) {
    await noteSilence(db, before.data, now(), run)
    await publishDue(deps, run, out, () => spent(0.5))
    await verifyPublished(deps, run, out, () => spent(0.8), sleep)
    await db.rpc('content_buffer_apply', { p_run: run })
  }

  await closeSettledAlerts(db, begin.data.selftest_ok === true)
  await sendDueAlerts(deps, out)
  return { ...out, ok: !recovered.error && safety.code !== 'check_unavailable', code: recovered.error ? 'recovery_failed' : 'done' }
}

/* ── publish ───────────────────────────────────────────────────────────────────────────────────── */

async function publishDue(deps: WorkerDeps, run: string, out: TickSummary, late: () => boolean) {
  const { db } = deps
  for (let n = 0; n < 10 && !late(); n += 1) {
    // One at a time: each claim starts its own lease, so a slow image copy cannot eat another item's lease.
    const claim = await db.rpc('content_claim', { p_op: 'handoff', p_limit: 1, p_run: run })
    const c = !claim.error && Array.isArray(claim.data) ? claim.data[0] : null
    if (!c) return
    const attempt = (outcome: 'retry' | 'permanent' | 'release', code: string) =>
      db.rpc('content_record_attempt', { p_item: c.o_item, p_token: c.o_token, p_outcome: outcome, p_code: code, p_run: run })

    let media: Awaited<ReturnType<typeof promoteMediaToPublic>>
    try { media = await promoteMediaToPublic(db, c.o_item, c.o_token) } catch { media = { ok: false, code: 'copy_interrupted', written: [] } }
    if (!media.ok) {
      if (media.code === 'publishing_paused') { await attempt('release', 'paused'); out.released += 1; return }
      await attempt(PERMANENT.has(media.code) ? 'permanent' : 'retry', `media_${media.code}`)
      out.failed += 1
      continue
    }

    let result = ''
    try {
      const applied = await db.rpc('content_handoff_apply', { p_item: c.o_item, p_token: c.o_token, p_run: run })
      if (!applied.error) result = String(applied.data?.result ?? '')
    } catch { /* unknown outcome: reconciled below */ }

    if (!result) {
      const facts = await db.rpc('content_reconcile', { p_item: c.o_item })
      const state = facts.error ? null : facts.data?.state
      if (state === 'handed_off') result = 'published'
      else if (state === 'handoff_processing') { await attempt('retry', 'handoff_no_answer'); out.failed += 1; continue }
      else { out.failed += 1; continue } // still unknown, or settled by someone else: leave it to the lease
    }

    if (result === 'published' || result === 'already_published') {
      out.published += 1
      const { data: item } = await db.from('content_items').select('slug').eq('id', c.o_item).maybeSingle()
      if (item?.slug) await refreshQuietly(deps, item.slug)
    } else if (result === 'paused' || result === 'not_due') {
      await attempt('release', result); out.released += 1
      return
    } else {
      if (!ALREADY_SETTLED.has(result)) await attempt('retry', `handoff_${result.slice(0, 40)}`)
      out.failed += 1
    }
  }
}

/** A failed refresh never undoes a publication. Pages also refresh by themselves every five minutes. */
async function refreshQuietly(deps: WorkerDeps, slug: string) {
  try { await deps.refresh(slug) } catch { /* verification will show whether the page is live */ }
}

/* ── verify ────────────────────────────────────────────────────────────────────────────────────── */

async function verifyPublished(deps: WorkerDeps, run: string, out: TickSummary, late: () => boolean, sleep: (ms: number) => Promise<void>) {
  const { db } = deps
  for (let n = 0; n < 10 && !late(); n += 1) {
    const claim = await db.rpc('content_claim', { p_op: 'verify', p_limit: 1, p_run: run })
    const c = !claim.error && Array.isArray(claim.data) ? claim.data[0] : null
    if (!c) return
    const result = await proveLive(deps, c.o_item, late, sleep)
    const saved = await db.rpc('content_record_verification', {
      p_item: c.o_item, p_token: c.o_token, p_ok: result.ok, p_result: { code: result.code, ...result.detail, checked_at: new Date().toISOString() }, p_run: run,
    })
    if (!saved.error && saved.data?.result === 'verified') out.verified += 1
    else out.failed += 1
  }
}

async function proveLive(deps: WorkerDeps, itemId: string, late: () => boolean, sleep: (ms: number) => Promise<void>): Promise<LiveResult> {
  const { db } = deps
  const facts = await db.rpc('content_reconcile', { p_item: itemId })
  if (facts.error || facts.data?.result !== 'ok') return { ok: false, code: 'record_unavailable', detail: {} }
  if (facts.data.post_exists !== true || facts.data.post_status !== 'published') return { ok: false, code: 'post_not_published', detail: {} }
  if (facts.data.payload_matches_approved !== true) return { ok: false, code: 'post_differs_from_approved', detail: {} }

  const rendered = await db.rpc('content_render_post', { p_item: itemId })
  const r = rendered.error ? null : rendered.data
  if (!r?.slug || !r?.title) return { ok: false, code: 'record_unavailable', detail: {} }
  const images = [r.featured_image, r.og_image, ...[...String(r.content ?? '').matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)].map((m) => m[1])]
  const expectation = {
    url: `${deps.siteOrigin}/insights/${r.slug}`, title: String(r.title), seoTitle: r.seo_title ? String(r.seo_title) : null,
    images: [...new Set(images.filter((u): u is string => typeof u === 'string' && u.startsWith('https://')))],
  }
  await refreshQuietly(deps, r.slug)
  let last: LiveResult = { ok: false, code: 'not_checked', detail: {} }
  for (let t = 1; t <= VERIFY_TRIES; t += 1) {
    last = await checkLivePage(deps.fetcher, expectation)
    if (last.ok || t === VERIFY_TRIES || late()) break
    await sleep(VERIFY_WAIT_MS)
  }
  return last
}

/* ── alerts ────────────────────────────────────────────────────────────────────────────────────── */

/** Running, but the previous run was more than a day ago: the schedule itself has been failing. */
async function noteSilence(db: any, before: any, now: Date, run: string) {
  const last = typeof before?.last_tick_at === 'string' ? Date.parse(before.last_tick_at) : NaN
  if (Number.isNaN(last)) return
  if (now.getTime() - last > SILENT_AFTER_MS) {
    await db.rpc('content_alert_upsert', {
      p_kind: 'worker_silent', p_severity: 'warning', p_key: 'worker_silent', p_item: null, p_run: run,
      p_title: 'The publishing worker had not run for more than a day', p_detail: { last_run: before.last_tick_at },
    })
  } else {
    await db.rpc('content_alert_resolve', { p_key: 'worker_silent' })
  }
}

/**
 * Closes item alerts whose problem is over. The database closes only some kinds itself; without this, a failure that has
 * since been fixed would keep being emailed at every cool-down. Alerts that still describe the item are left open.
 */
async function closeSettledAlerts(db: any, selftestOk: boolean) {
  const { data: alerts, error } = await db.from('content_alerts').select('dedupe_key, item_id, last_notified_at, first_seen_at').eq('state', 'open').limit(200)
  if (error || !Array.isArray(alerts)) return
  const ids = [...new Set(alerts.map((a: any) => a.item_id).filter(Boolean))]
  const states = new Map<string, string>()
  if (ids.length) {
    const items = await db.from('content_items').select('id, publish_state').in('id', ids)
    if (items.error) return
    for (const i of items.data ?? []) states.set(i.id, i.publish_state)
  }
  for (const a of alerts) {
    const key = String(a.dedupe_key), state = a.item_id ? states.get(a.item_id) : undefined
    const done =
      key === 'selftest' ? selftestOk
      : state === undefined ? false
      : /^(pub_failed|stale):/.test(key) ? state !== 'dead'
      : /^verify_(dead|late):/.test(key) ? ['verified', 'cancelled', 'archived', 'draft'].includes(state)
      : /^late:/.test(key) ? a.last_notified_at !== null || Date.now() - Date.parse(a.first_seen_at) > 86_400_000 // information only: say it once
      : false
    if (done) await db.rpc('content_alert_resolve', { p_key: key })
  }
}

async function sendDueAlerts(deps: WorkerDeps, out: TickSummary) {
  const { db } = deps
  const due = await db.rpc('content_alerts_due', {})
  if (due.error || !Array.isArray(due.data) || due.data.length === 0) return
  const settings = await db.from('content_settings').select('alert_recipients').maybeSingle()
  const recipients: string[] = Array.isArray(settings.data?.alert_recipients) ? settings.data.alert_recipients : []
  if (recipients.length === 0) return
  const rows = await db.from('content_alerts').select('id, last_notified_at').in('id', due.data.map((a: any) => a.o_id))
  const notified = new Map((rows.data ?? []).map((r: any) => [r.id, r.last_notified_at]))
  for (const a of due.data) {
    let outcome: AlertOutcome = 'failed'
    try {
      outcome = await deps.sendAlert({
        id: a.o_id, kind: a.o_kind, severity: a.o_severity, title: a.o_title, itemId: a.o_item ?? null, occurrences: Number(a.o_occurrences) || 1,
        // The same logical notice keeps the same key if a run dies between sending and recording.
        sequence: String(notified.get(a.o_id) ?? 'first'),
      }, recipients)
    } catch { /* counted as failed */ }
    // Missing configuration is not a delivery failure: recording it would use up the three attempts before setup is done.
    if (outcome === 'not_configured') { out.alertsFailed += 1; return }
    await db.rpc('content_alert_mark_notified', { p_alert: a.o_id, p_ok: outcome === 'sent', p_code: outcome === 'sent' ? null : 'email_failed' })
    if (outcome === 'sent') out.alertsSent += 1; else out.alertsFailed += 1
  }
}
