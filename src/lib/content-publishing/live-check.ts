// src/lib/content-publishing/live-check.ts
//
// SERVER-ONLY. Proves that a published article is really on the public site, the way a visitor gets it.
//
// A database row saying "published" is not proof. This requests the public page and requires: HTTP 200 with no redirect,
// the article's own title in its structured data and heading, no noindex, and every public image answering as an image.
// It reads only. The URLs are built from the fixed site origin and the approved render, never from a request.

export type LiveExpectation = { url: string; title: string; seoTitle: string | null; images: string[] }
export type LiveResult = { ok: boolean; code: string; detail: Record<string, unknown> }
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

const TIMEOUT_MS = 8000
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all
    }
    return NAMED[e.toLowerCase()] ?? all
  })
}

/** Headlines of every BlogPosting block on the page. */
export function blogPostingHeadlines(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1])
      if (data?.['@type'] === 'BlogPosting' && typeof data.headline === 'string') out.push(squash(data.headline))
    } catch { /* an unreadable block proves nothing */ }
  }
  return out
}

export function pageHeadings(html: string): string[] {
  return [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => squash(decodeEntities(m[1].replace(/<[^>]+>/g, ''))))
}

/** Pure: judges a page that answered 200. */
export function judgePage(html: string, e: LiveExpectation): string {
  if (/<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html)) return 'page_noindex'
  const headline = squash((e.seoTitle || e.title).slice(0, 110))
  if (!blogPostingHeadlines(html).some((h) => h === headline || h === squash(e.title.slice(0, 110)))) return 'page_wrong_article'
  if (!pageHeadings(html).includes(squash(e.title))) return 'page_title_missing'
  return 'ok'
}

export async function checkLivePage(fetcher: FetchLike, e: LiveExpectation): Promise<LiveResult> {
  const get = (url: string, method: 'GET' | 'HEAD') =>
    fetcher(url, { method, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'HbeeContentVerifier/1.0' } })
  try {
    const page = await get(e.url, 'GET')
    if (page.status !== 200) return { ok: false, code: 'page_status', detail: { status: page.status } }
    if (/noindex/i.test(page.headers.get('x-robots-tag') ?? '')) return { ok: false, code: 'page_noindex', detail: {} }
    const verdict = judgePage(await page.text(), e)
    if (verdict !== 'ok') return { ok: false, code: verdict, detail: {} }
  } catch {
    return { ok: false, code: 'page_unreachable', detail: {} }
  }
  for (const [index, url] of e.images.entries()) {
    try {
      const r = await get(url, 'HEAD')
      if (r.status !== 200 || !/^image\//i.test(r.headers.get('content-type') ?? '')) return { ok: false, code: 'image_not_public', detail: { image: index + 1, status: r.status } }
    } catch {
      return { ok: false, code: 'image_unreachable', detail: { image: index + 1 } }
    }
  }
  return { ok: true, code: 'ok', detail: { images: e.images.length } }
}
