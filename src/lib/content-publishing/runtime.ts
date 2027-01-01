// src/lib/content-publishing/runtime.ts
//
// SERVER-ONLY. Connects the worker to the real site, and decides whether it is allowed to run at all.
//
// TWO INDEPENDENT SWITCHES, both off by default:
//   CONTENT_WORKER_ENABLED=true   the deployment may run the worker and may be resumed
//   content_settings.publishing_paused=false   the database lets anything be claimed
// On Vercel only the PRODUCTION deployment qualifies. A Preview can never publish, even with production variables.

import { revalidatePath } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { SITE_URL } from '@/lib/blog-utils'
import { sendContentAlert } from './alert-email'
import type { WorkerDeps } from './worker'

export function workerEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.CONTENT_WORKER_ENABLED !== 'true') return false
  const onVercel = Boolean(env.VERCEL || env.VERCEL_ENV || env.VERCEL_URL)
  return !onVercel || env.VERCEL_ENV === 'production'
}

/** A visitor's view of the database: no session and no cached answers. */
export function anonymousClient(): any | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: 'no-store' }) },
  })
}

/** The same pages the Insights editor refreshes, plus the article itself. */
export function refreshArticlePages(slug: string) {
  revalidatePath('/', 'page')
  revalidatePath('/insights', 'page')
  revalidatePath('/insights/[slug]', 'page')
  if (/^[a-z0-9_]+(?:-[a-z0-9_]+)*$/.test(slug)) revalidatePath(`/insights/${slug}`)
  revalidatePath('/sitemap.xml')
}

export function productionDeps(db: any, anon: any): WorkerDeps {
  return { db, anon, siteOrigin: SITE_URL, fetcher: (url, init) => fetch(url, init), refresh: refreshArticlePages, sendAlert: sendContentAlert }
}
