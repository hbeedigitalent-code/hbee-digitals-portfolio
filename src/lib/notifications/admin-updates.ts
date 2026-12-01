// src/lib/notifications/admin-updates.ts
//
// BROWSER. Tells Admin screens when to re-read notifications. One shared connection, however many screens listen.
//
//   live        a private Realtime channel delivers an empty "changed" signal
//   fallback    when the channel is not connected, refresh every minute while the tab is visible
//   safety net  even when connected, refresh every five minutes; and whenever the tab becomes visible again
//
// No notification data travels over the channel: listeners re-read through the protected API. If the channel is refused
// repeatedly (for example before the database policy is applied) it is dropped and polling carries on.

import { ADMIN_SIGNAL_EVENT, ADMIN_SIGNAL_TOPIC } from '@/lib/notifications/admin-signal'

export const POLL_MS = 60_000
export const LIVE_SAFETY_MS = 5 * 60_000
export const MAX_CHANNEL_FAILURES = 3
const DEBOUNCE_MS = 400

type Listener = () => void

export interface AdminUpdatesEnvironment {
  /** Returns a Supabase browser client, or throws when the app is not configured. */
  createClient: () => any
  isVisible: () => boolean
  onVisibilityChange: (handler: () => void) => () => void
  setInterval: (handler: () => void, ms: number) => unknown
  clearInterval: (handle: unknown) => void
  setTimeout: (handler: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
  now: () => number
}

export function createAdminUpdates(env: AdminUpdatesEnvironment) {
  const listeners = new Set<Listener>()
  let client: any = null
  let channel: any = null
  let live = false
  let failures = 0
  let generation = 0
  let lastNotified = 0
  let interval: unknown = null
  let debounce: unknown = null
  let stopWatchingVisibility: (() => void) | null = null

  function notify() {
    lastNotified = env.now()
    listeners.forEach((listener) => {
      try {
        listener()
      } catch {
        /* one screen's error must not stop the others */
      }
    })
  }

  function schedule() {
    if (debounce !== null) return
    debounce = env.setTimeout(() => {
      debounce = null
      notify()
    }, DEBOUNCE_MS)
  }

  function dropChannel() {
    live = false
    const current = channel
    channel = null
    if (current && client) {
      try {
        void client.removeChannel(current)
      } catch {
        /* already gone */
      }
    }
  }

  async function connect() {
    const mine = generation
    try {
      client = client ?? env.createClient()
      // Private channels are authorized with the signed-in user's token.
      await client.realtime.setAuth()
      if (mine !== generation) return
      channel = client
        .channel(ADMIN_SIGNAL_TOPIC, { config: { private: true } })
        .on('broadcast', { event: ADMIN_SIGNAL_EVENT }, () => schedule())
        .subscribe((status: string) => {
          if (mine !== generation) return
          if (status === 'SUBSCRIBED') {
            live = true
            failures = 0
            schedule() // anything that arrived while connecting
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            live = false
            failures += 1
            if (failures >= MAX_CHANNEL_FAILURES) dropChannel()
          } else if (status === 'CLOSED') {
            live = false
          }
        })
    } catch {
      live = false // polling covers it
    }
  }

  function start() {
    generation += 1
    failures = 0
    lastNotified = env.now()
    interval = env.setInterval(() => {
      if (!env.isVisible()) return
      if (!live || env.now() - lastNotified >= LIVE_SAFETY_MS) notify()
    }, POLL_MS)
    stopWatchingVisibility = env.onVisibilityChange(() => {
      if (env.isVisible()) schedule()
    })
    void connect()
  }

  function stop() {
    generation += 1
    if (interval !== null) env.clearInterval(interval)
    if (debounce !== null) env.clearTimeout(debounce)
    interval = null
    debounce = null
    stopWatchingVisibility?.()
    stopWatchingVisibility = null
    dropChannel()
  }

  return {
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      if (listeners.size === 1) start()
      return () => {
        if (!listeners.delete(listener)) return
        if (listeners.size === 0) stop()
      }
    },
    isLive: () => live,
  }
}
