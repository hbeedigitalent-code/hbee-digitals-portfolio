// src/lib/content-publishing/idempotency.ts
//
// SERVER-ONLY. Replay protection for the one non-idempotent create call (reserving a draft).
//
// content_reserve() inserts a new row every time it is called, so a double-click or a client retry would create two
// drafts. The caller sends an Idempotency-Key (a UUID). The first request with a key wins; a retry with the same key
// gets the original response; a retry that arrives while the first is still running gets 409.
//
// STORE: Upstash Redis when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are set (shared by every Vercel instance).
// Without them it falls back to a per-process Map, which still stops double-clicks within one instance but is NOT a
// cross-instance guarantee. Callers pair this with a database-side cap (see reserve route), and `degraded` is reported.

export type IdempotencyStore = {
  /** True when this caller now owns the key. */
  begin(key: string): Promise<boolean>
  read(key: string): Promise<{ state: 'pending' } | { state: 'done'; status: number; body: unknown } | null>
  finish(key: string, status: number, body: unknown): Promise<void>
  release(key: string): Promise<void>
  degraded: boolean
}

const TTL_SECONDS = 600

export function createMemoryStore(now: () => number = Date.now): IdempotencyStore {
  const map = new Map<string, { exp: number; value: any }>()
  const live = (k: string) => {
    const e = map.get(k)
    if (!e) return null
    if (e.exp <= now()) { map.delete(k); return null }
    return e
  }
  return {
    degraded: true,
    async begin(key) {
      if (live(key)) return false
      map.set(key, { exp: now() + TTL_SECONDS * 1000, value: { state: 'pending' } })
      return true
    },
    async read(key) { return live(key)?.value ?? null },
    async finish(key, status, body) { map.set(key, { exp: now() + TTL_SECONDS * 1000, value: { state: 'done', status, body } }) },
    async release(key) { map.delete(key) },
  }
}

function createRedisStore(url: string, token: string): IdempotencyStore {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Redis } = require('@upstash/redis')
  const redis = new Redis({ url, token })
  return {
    degraded: false,
    async begin(key) {
      const r = await redis.set(key, JSON.stringify({ state: 'pending' }), { nx: true, ex: TTL_SECONDS })
      return r === 'OK'
    },
    async read(key) {
      const v = await redis.get(key)
      if (v === null || v === undefined) return null
      return typeof v === 'string' ? JSON.parse(v) : v
    },
    async finish(key, status, body) { await redis.set(key, JSON.stringify({ state: 'done', status, body }), { ex: TTL_SECONDS }) },
    async release(key) { await redis.del(key) },
  }
}

let shared: IdempotencyStore | null = null
export function getIdempotencyStore(): IdempotencyStore {
  if (shared) return shared
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  shared = url && token ? createRedisStore(url, token) : createMemoryStore()
  return shared
}

/** Namespaced so one admin's key can never collide with, or replay for, another's. */
export const idempotencyKey = (userId: string, key: string) => `content:idem:${userId}:${key}`
