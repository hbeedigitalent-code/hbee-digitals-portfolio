// src/lib/notifications/realtime-signal.ts
//
// SERVER-ONLY. Tells open Admin screens that a notification arrived, through Supabase Realtime Broadcast on a PRIVATE
// channel. Only an active admin may receive it (database policy on realtime.messages), and it carries no data.
//
// Best effort by design: it never throws, waits at most 1.5 seconds, and a failure only means the Admin screen picks
// the notification up on its next refresh.

import { ADMIN_SIGNAL_EVENT, ADMIN_SIGNAL_TOPIC } from '@/lib/notifications/admin-signal'

if (typeof window !== 'undefined') {
  throw new Error('realtime-signal.ts is server-only and must not be imported by client code')
}

const TIMEOUT_MS = 1500

export async function signalAdminNotification(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return false

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const controller = new AbortController()
    timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const response = await fetch(`${url.replace(/\/+$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ topic: ADMIN_SIGNAL_TOPIC, event: ADMIN_SIGNAL_EVENT, payload: {}, private: true }],
      }),
      cache: 'no-store',
      signal: controller.signal,
    })
    return response.ok
  } catch {
    return false
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
