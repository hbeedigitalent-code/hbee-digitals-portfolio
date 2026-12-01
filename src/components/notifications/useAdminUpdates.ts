// Re-run `onUpdate` when new admin activity may be available. See src/lib/notifications/admin-updates.ts.

'use client'

import { useEffect, useRef } from 'react'
import { createClientComponentClient } from '@/lib/supabase-client'
import { createAdminUpdates } from '@/lib/notifications/admin-updates'

let shared: ReturnType<typeof createAdminUpdates> | null = null

function adminUpdates() {
  shared =
    shared ??
    createAdminUpdates({
      createClient: createClientComponentClient,
      isVisible: () => document.visibilityState === 'visible',
      onVisibilityChange: (handler) => {
        document.addEventListener('visibilitychange', handler)
        return () => document.removeEventListener('visibilitychange', handler)
      },
      setInterval: (handler, ms) => window.setInterval(handler, ms),
      clearInterval: (handle) => window.clearInterval(handle as number),
      setTimeout: (handler, ms) => window.setTimeout(handler, ms),
      clearTimeout: (handle) => window.clearTimeout(handle as number),
      now: () => Date.now(),
    })
  return shared
}

export function useAdminUpdates(onUpdate: () => void): void {
  const latest = useRef(onUpdate)
  latest.current = onUpdate

  useEffect(() => adminUpdates().subscribe(() => latest.current()), [])
}
