'use client'

import type { ReactNode } from 'react'
import { trackBookingEvent } from '@/lib/analytics'
import { bookingContext } from './booking-context'

/**
 * Records that a booking link was clicked (a click, never a booking). Wraps an ordinary link or button without adding a box;
 * keyboard activation raises the same click event.
 */
export function BookingCta({ location, children }: { location: string; children: ReactNode }) {
  return (
    <span className="contents" onClick={() => trackBookingEvent('booking_cta_clicked', bookingContext(location))}>
      {children}
    </span>
  )
}
