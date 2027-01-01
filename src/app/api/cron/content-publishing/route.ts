// src/app/api/cron/content-publishing/route.ts
//
// The scheduled entry point of the blog publishing worker.
//
// AUTHENTICATION: `Authorization: Bearer <CRON_SECRET>`, compared in constant time, exactly like the other cron routes.
// No secret configured means every request is refused.
//
// SWITCHED OFF BY DEFAULT: without CONTENT_WORKER_ENABLED=true (and, on Vercel, the production deployment) this answers
// `disabled` before creating a database client. Even when enabled, a paused system publishes nothing.
//
// The response contains counts and codes only: the scheduler's logs are public.

import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { getPrivilegedClient } from '@/lib/admin-api-auth'
import { anonymousClient, productionDeps, workerEnabled } from '@/lib/content-publishing/runtime'
import { runContentTick } from '@/lib/content-publishing/worker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const HEADERS = { 'Cache-Control': 'private, no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEADERS })

function authorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET
  if (!expected || expected.length < 16) return false
  const match = /^Bearer\s+(.+)$/i.exec((request.headers.get('authorization') || '').trim())
  if (!match) return false
  const a = Buffer.from(match[1]), b = Buffer.from(expected)
  if (a.length !== b.length) { timingSafeEqual(a, a); return false }
  return timingSafeEqual(a, b)
}

async function run(request: Request) {
  if (!authorized(request)) return reply({ error: 'Not authorized' }, 401)
  if (!workerEnabled()) return reply({ result: 'disabled' })
  const db = getPrivilegedClient(), anon = anonymousClient()
  if (!db || !anon) return reply({ error: 'Server configuration error' }, 500)
  try {
    const summary = await runContentTick(productionDeps(db, anon))
    return reply({ result: summary.code, ...summary }, summary.ok ? 200 : 500)
  } catch {
    // Anything left claimed is released by its lease and recovered by the next run.
    return reply({ error: 'The publishing run failed' }, 500)
  }
}

export const GET = run // Vercel cron
export const POST = run // GitHub Actions schedule
