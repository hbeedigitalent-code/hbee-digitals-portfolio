// src/app/admin/content/[id]/page.tsx
//
// Owner dashboard: one content item. STRICTLY READ-ONLY (GET requests only; no forms, no approve / schedule / publish /
// resume / edit controls). Shows state, package summary, media status with image previews and a sandboxed article
// preview. Image previews are 5-minute signed read URLs for the PRIVATE staging bucket, issued by the API only for files
// that re-verified against their declared SHA-256. The article preview HTML is sanitized on the server and rendered in
// a script-less sandboxed iframe.

'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ErrorBox, getJson, when, type ApiError } from '@/components/admin/content/ContentUi'

type Media = {
  key: string; role: string | null; mime: string | null; bytes: number | null; width: number | null; height: number | null
  alt: string | null; sha256: string | null; status: string; previewUrl: string | null; plannedPublicPath: string | null
}

const MEDIA_TONE = (s: string) => (s === 'ok' ? 'text-green-700' : 'text-red-700')
const FRAME_HEAD = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; style-src 'unsafe-inline'"><base target="_blank"><style>body{font:16px/1.6 Inter,system-ui,sans-serif;margin:16px;color:#111}img{max-width:100%;height:auto}</style>`

export default function ContentItemPage() {
  const params = useParams<{ id: string }>()
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id
  const [data, setData] = useState<any>(null)
  const [itemError, setItemError] = useState<ApiError | null>(null)
  const [media, setMedia] = useState<Media[] | null>(null)
  const [previewHtml, setPreviewHtml] = useState('')
  const [mediaError, setMediaError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    const [d, m] = await Promise.all([getJson(`/api/admin/content/${encodeURIComponent(id)}`), getJson(`/api/admin/content/${encodeURIComponent(id)}/media`)])
    if (d.ok) { setData(d.data); setItemError(null) } else { setData(null); setItemError(d.error) }
    if (m.ok) { setMedia(Array.isArray(m.data.media) ? m.data.media : []); setPreviewHtml(typeof m.data.previewHtml === 'string' ? m.data.previewHtml : ''); setMediaError(null) } else { setMedia(null); setPreviewHtml(''); setMediaError(m.error) }
    setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  const item = data?.item
  const article = item?.package?.article ?? {}
  const seo = item?.package?.seo ?? {}
  const preview = data?.preview

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/content" className="text-sm text-[var(--accent)] underline">← Content publishing</Link>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">{article.title || item?.title || 'Content item'}</h1>
          <p className="text-sm text-[var(--text-muted)]">Read-only view.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="min-h-[44px] rounded-lg border border-[var(--border)] px-4 text-sm text-[var(--text-primary)]">{loading ? 'Loading…' : 'Reload'}</button>
      </div>

      {itemError && <ErrorBox title="This item could not be loaded" error={itemError} />}

      {item && (
        <>
          <section aria-label="State" className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="text-xs uppercase text-[var(--text-muted)]">State</p><p className="font-semibold" data-testid="item-state">{item.publish_state}{item.is_paused ? ' (held)' : ''}</p></div>
            <div><p className="text-xs uppercase text-[var(--text-muted)]">Approval</p><p className="font-semibold">{item.approval_status}</p></div>
            <div><p className="text-xs uppercase text-[var(--text-muted)]">Scheduled for</p><p className="font-semibold">{when(item.scheduled_for)}</p></div>
            <div><p className="text-xs uppercase text-[var(--text-muted)]">Revision</p><p className="font-semibold">{item.package_rev}</p></div>
            <div className="sm:col-span-2 lg:col-span-4 break-all font-mono text-xs text-[var(--text-muted)]">
              <div>item {item.id}</div><div>target post {item.target_post_id}</div>
              <div>package hash {preview?.package_hash ?? 'not available'}</div>
              <div>render hash {preview?.render_hash ?? 'not available (public media settings are not configured)'}</div>
              <div>approved package hash {item.approved_package_hash ?? '—'}</div>
              {item.last_error_code && <div className="text-red-700">last error {item.last_error_code} at {when(item.last_error_at)}</div>}
            </div>
          </section>

          <section aria-label="Article summary" className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 text-sm">
            <h2 className="mb-2 text-lg font-semibold">Article</h2>
            {Object.keys(item.package ?? {}).length === 0 ? <p className="text-[var(--text-muted)]">No package saved yet.</p> : (
              <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                <dt className="font-semibold">Slug</dt><dd className="font-mono">{article.slug ?? '—'}</dd>
                <dt className="font-semibold">Author</dt><dd>{article.author ?? '—'}</dd>
                <dt className="font-semibold">Read time</dt><dd>{article.read_time_minutes ? `${article.read_time_minutes} min` : '—'}</dd>
                <dt className="font-semibold">Excerpt</dt><dd>{article.excerpt ?? '—'}</dd>
                <dt className="font-semibold">Tags</dt><dd>{Array.isArray(article.tags) && article.tags.length ? article.tags.join(', ') : '—'}</dd>
                <dt className="font-semibold">SEO title</dt><dd>{seo.seo_title ?? '—'}</dd>
                <dt className="font-semibold">SEO description</dt><dd>{seo.seo_description ?? '—'}</dd>
                <dt className="font-semibold">Focus keyword</dt><dd>{seo.focus_keyword ?? '—'}</dd>
                <dt className="font-semibold">Canonical URL</dt><dd className="break-all">{seo.canonical_url ?? '—'}</dd>
                <dt className="font-semibold">Validity</dt><dd>{item.package?.validity ? `${item.package.validity.valid_from ?? '…'} to ${item.package.validity.valid_until ?? '…'}` : 'no window'}</dd>
              </dl>
            )}
          </section>

          <section aria-label="Media">
            <h2 className="mb-2 text-lg font-semibold">Media</h2>
            {mediaError && <ErrorBox title="Media status could not be loaded" error={mediaError} />}
            {media && media.length === 0 && <p className="text-sm text-[var(--text-muted)]">This package lists no media.</p>}
            {media && media.length > 0 && (
              <ul className="grid gap-3 sm:grid-cols-2">
                {media.map((m) => (
                  <li key={m.key} className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-3 text-sm">
                    {m.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.previewUrl} alt={m.alt || `Preview of ${m.key}`} className="mb-2 max-h-48 w-auto rounded border border-[var(--border)]" referrerPolicy="no-referrer" />
                    ) : <p className="mb-2 rounded border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--text-muted)]">No preview available</p>}
                    <p className="font-semibold">{m.key} <span className="font-normal text-[var(--text-muted)]">({m.role ?? 'no role'})</span></p>
                    <p className={'font-mono text-xs font-bold ' + MEDIA_TONE(m.status)} data-testid="media-status">{m.status === 'ok' ? 'VERIFIED in staging' : `PROBLEM: ${m.status}`}</p>
                    <p className="text-xs text-[var(--text-muted)]">{m.mime ?? '?'} · {m.width ?? '?'}×{m.height ?? '?'} · {m.bytes ?? '?'} bytes</p>
                    <p className="break-all font-mono text-xs text-[var(--text-muted)]">{m.sha256 ?? 'no hash'}</p>
                    <p className="break-all font-mono text-xs text-[var(--text-muted)]">{m.plannedPublicPath ? `will publish as ${m.plannedPublicPath}` : 'stays private (never published)'}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Article preview">
            <h2 className="mb-2 text-lg font-semibold">Article preview</h2>
            {previewHtml ? (
              <iframe title="Article preview" sandbox="" referrerPolicy="no-referrer" srcDoc={`<!doctype html><html><head>${FRAME_HEAD}</head><body>${previewHtml}</body></html>`} className="h-[32rem] w-full rounded-lg border border-[var(--border)] bg-white" />
            ) : <p className="text-sm text-[var(--text-muted)]">Nothing to preview yet.</p>}
          </section>

          <section aria-label="History">
            <h2 className="mb-2 text-lg font-semibold">Recent events</h2>
            {(data.events ?? []).length === 0 ? <p className="text-sm text-[var(--text-muted)]">No events.</p> : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="min-w-full text-sm">
                  <thead className="bg-[var(--bg-card)] text-left text-xs uppercase text-[var(--text-muted)]"><tr><th className="p-2">When</th><th className="p-2">Event</th><th className="p-2">By</th><th className="p-2">Change</th></tr></thead>
                  <tbody>
                    {(data.events as any[]).map((e) => (
                      <tr key={e.id} className="border-t border-[var(--border)]"><td className="p-2">{when(e.occurred_at)}</td><td className="p-2">{e.event_type}</td><td className="p-2">{e.actor_type}</td><td className="p-2">{e.from_state ?? '—'} → {e.to_state ?? '—'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
