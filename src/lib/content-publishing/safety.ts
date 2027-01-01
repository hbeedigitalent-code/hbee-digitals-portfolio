// src/lib/content-publishing/safety.ts
//
// SERVER-ONLY. The public-access safety check that must pass before anything is published and before the owner can resume.
//
// The database judges the STRUCTURE of the blog_posts policies itself (content_rls_status). This module supplies only the
// behavioural half: as an anonymous visitor, can anything that is not public be seen? Drafts are included as well as
// future-dated posts, so the check is meaningful even when no future-dated post exists.
//
// FAIL CLOSED: when the anonymous query cannot be completed the answer is null ("unknown"), never "no leak".

/** Clocks differ. A post that became public seconds ago must not be mistaken for a leaked future one. */
const CLOCK_MARGIN_MS = 5 * 60 * 1000

export type SafetyResult = { ok: boolean; code: string; paused: boolean }

export async function anonymousCanSeePrivatePosts(anon: any, now: Date): Promise<boolean | null> {
  try {
    const horizon = new Date(now.getTime() + CLOCK_MARGIN_MS).toISOString()
    const drafts = await anon.from('blog_posts').select('id').neq('status', 'published').limit(1)
    const future = await anon.from('blog_posts').select('id').gt('published_at', horizon).limit(1)
    if (drafts.error || future.error || !Array.isArray(drafts.data) || !Array.isArray(future.data)) return null
    return drafts.data.length > 0 || future.data.length > 0
  } catch {
    return null
  }
}

/**
 * Runs the check and records it. A confirmed leak or a changed policy makes the database pause publishing and raise a
 * critical alert. Passing never resumes anything.
 */
export async function runSafetyCheck(db: any, anon: any, runId: string, now: Date = new Date()): Promise<SafetyResult> {
  const leak = await anonymousCanSeePrivatePosts(anon, now)
  const { data, error } = await db.rpc('content_record_rls_status', { p_canary_leak: leak, p_run: runId })
  if (error || !data || typeof data !== 'object') return { ok: false, code: 'check_unavailable', paused: true }
  return { ok: data.ok === true, code: data.ok === true ? 'ok' : String(data.code ?? 'failed'), paused: data.paused !== false }
}
