import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/site/seo'
import { pageCard } from '@/lib/site/page-cards'
import { pageJsonLd } from '@/lib/site/page-schema'
import { BOOK_CALL_HREF } from '@/lib/site/routes'

import { BookingHero, BookingScheduler } from '@/components/site/booking/BookingSections'
import { BookingViewTracker } from '@/components/site/booking/BookingViewTracker'

/**
 * Book a call (/book-a-call). The scheduling itself is Calendly's, loaded only when the visitor asks for it. It sits beside
 * the Growth Review and Contact; neither depends on a booking.
 */
const TITLE = 'Book a Growth Discovery Call | Hbee Digitals'
const DESCRIPTION =
  'Schedule a free 30-minute discovery call to discuss your business, website, customer experience and growth objectives.'

export const metadata: Metadata = pageMetadata({ absoluteTitle: TITLE, description: DESCRIPTION, path: BOOK_CALL_HREF, socialImage: pageCard('book-a-call') })

const jsonLd = pageJsonLd({ path: BOOK_CALL_HREF, name: 'Book a Growth Discovery Call', description: DESCRIPTION, breadcrumb: 'Book a call' })

export default function BookACallPage() {
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <BookingViewTracker />
      <BookingHero />
      <BookingScheduler />
    </>
  )
}
