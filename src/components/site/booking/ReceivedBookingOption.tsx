'use client'

import { useEffect, useState } from 'react'
import { BOOK_CALL_LABEL } from '@/lib/site/booking'
import { BOOK_CALL_HREF } from '@/lib/site/routes'
import { RECEIPT_KEY, receiptIsValid } from '../growth-review/form-model'
import { SiteButton } from '../primitives/SiteButton'
import { BookingCta } from './BookingCta'
import styles from './booking.module.css'

/**
 * An optional next step beneath a Growth Review confirmation. It reads the same receipt marker as the confirmation, never
 * changes it, and shows nothing to a visitor who has not just submitted. The review does not depend on a call.
 */
export function ReceivedBookingOption() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    try {
      setShow(receiptIsValid(window.sessionStorage.getItem(RECEIPT_KEY)))
    } catch {
      setShow(false)
    }
  }, [])

  if (!show) return null
  return (
    <aside className={styles.optional} aria-labelledby="received-booking-title">
      <div>
        <h2 id="received-booking-title">Want to talk it through?</h2>
        <p>Book a free 30-minute discovery call. It’s optional: your Growth Review doesn’t depend on it.</p>
      </div>
      <BookingCta location="growth_review_received">
        <SiteButton href={BOOK_CALL_HREF} variant="secondary" arrow>
          {BOOK_CALL_LABEL}
        </SiteButton>
      </BookingCta>
    </aside>
  )
}
