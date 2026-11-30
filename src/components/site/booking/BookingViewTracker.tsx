'use client'

import { useEffect } from 'react'
import { trackBookingEvent } from '@/lib/analytics'
import { bookingContext } from './booking-context'

/** Fires booking_page_viewed once per page view (consent-gated). Renders nothing. */
export function BookingViewTracker() {
  useEffect(() => {
    // A short wait lets the consent-gated analytics loader define gtag first.
    const timer = window.setTimeout(() => trackBookingEvent('booking_page_viewed', bookingContext('page')), 600)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}
