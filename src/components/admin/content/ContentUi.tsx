// src/components/admin/content/ContentUi.tsx
//
// Shared pieces of the READ-ONLY content publishing dashboard. The only network helper here issues GET requests.
'use client'

export type ApiError = { httpStatus: number; error: string; message: string }

export async function getJson(url: string): Promise<{ ok: true; data: any } | { ok: false; error: ApiError }> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', method: 'GET', cache: 'no-store' })
    const body = await r.json().catch(() => null)
    if (!r.ok) return { ok: false, error: { httpStatus: r.status, error: String(body?.error ?? 'unknown_error'), message: String(body?.message ?? 'The server returned an error.') } }
    return { ok: true, data: body }
  } catch {
    return { ok: false, error: { httpStatus: 0, error: 'network_error', message: 'The request could not reach the server.' } }
  }
}

export function when(v: string | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function ErrorBox({ title, error }: { title: string; error: ApiError }) {
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{error.message}</p>
      <p className="mt-1 font-mono text-xs">HTTP {error.httpStatus || 'n/a'} · {error.error}</p>
    </div>
  )
}
