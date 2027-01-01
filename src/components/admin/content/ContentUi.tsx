// src/components/admin/content/ContentUi.tsx
//
// Shared pieces of the content publishing screens. Every request goes to this site's own session-protected API through
// the two helpers here; the screens hold no credential and never talk to the database or the worker.
'use client'

import type { ReactNode } from 'react'

export type ApiError = { httpStatus: number; error: string; message: string; body?: any }
export type ApiResult = { ok: true; data: any } | { ok: false; error: ApiError }

async function request(url: string, init: RequestInit): Promise<ApiResult> {
  if (!url.startsWith('/api/admin/content')) throw new Error('unexpected address')
  try {
    const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init })
    const body = await r.json().catch(() => null)
    if (!r.ok) return { ok: false, error: { httpStatus: r.status, error: String(body?.error ?? 'unknown_error'), message: String(body?.message ?? (r.status === 401 ? 'Your session ended. Sign in again.' : 'The server returned an error.')), body } }
    return { ok: true, data: body }
  } catch {
    return { ok: false, error: { httpStatus: 0, error: 'network_error', message: 'The request could not reach the server.' } }
  }
}

export const getJson = (url: string) => request(url, { method: 'GET' })
export const sendJson = (method: 'POST' | 'PUT', url: string, body: unknown, headers: Record<string, string> = {}) =>
  request(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

export const itemUrl = (id: string, rest = '') => `/api/admin/content/${encodeURIComponent(id)}${rest}`

export function when(v: string | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Publishing happens in Lagos time, so schedules are always shown in it. */
export function whenLagos(v: string | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : `${new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(d)} (Lagos)`
}

export function ErrorBox({ title, error }: { title: string; error: ApiError }) {
  const list: string[] = Array.isArray(error.body?.errors) ? error.body.errors : Array.isArray(error.body?.problems) ? error.body.problems.map((p: any) => `${p.key}: ${String(p.code).replace(/_/g, ' ')}`) : []
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{error.message}</p>
      {list.length > 0 && <ul className="mt-2 list-disc pl-5">{list.map((e) => <li key={e}>{e}</li>)}</ul>}
      <p className="mt-1 font-mono text-xs">HTTP {error.httpStatus || 'n/a'} · {error.error}</p>
    </div>
  )
}

const TONE = {
  main: 'bg-[var(--accent)] text-white border-transparent',
  plain: 'border-[var(--border)] text-[var(--text-primary)]',
  danger: 'border-red-400 text-red-700',
}
export function Button({ children, onClick, disabled, tone = 'plain' }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: keyof typeof TONE }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={`min-h-[44px] rounded-lg border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${TONE[tone]}`}>{children}</button>
}

export function Panel({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section aria-label={title} className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
      <h2 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
      {hint && <p className="mt-1 text-sm text-[var(--text-muted)]">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

export const fieldClass = 'w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--bg-section)] px-3 py-2 text-sm text-[var(--text-primary)]'

/** Script-less, origin-less frame: whatever the HTML contains, it can only be looked at. */
export function PreviewFrame({ html }: { html: string }) {
  const head = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'"><base target="_blank"><style>body{font:16px/1.65 Inter,system-ui,sans-serif;margin:20px;color:#111}h2,h3,h4{font-family:Manrope,Inter,sans-serif;line-height:1.25}img{max-width:100%;height:auto}figure{margin:1.5em 0}figcaption{color:#555;font-size:14px}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:16px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px}</style>`
  return <iframe title="Article preview" sandbox="" referrerPolicy="no-referrer" srcDoc={`<!doctype html><html><head>${head}</head><body>${html}</body></html>`} className="h-[36rem] w-full rounded-lg border border-[var(--border)] bg-white" />
}
