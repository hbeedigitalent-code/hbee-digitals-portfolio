'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { footerBookingHidden } from './footer-cta'

/** Leaves the footer's booking row out on pages that already close with one. Decided on the server render too: no flash. */
export function FooterBookingRow({ children }: { children: ReactNode }) {
  return footerBookingHidden(usePathname()) ? null : <>{children}</>
}
