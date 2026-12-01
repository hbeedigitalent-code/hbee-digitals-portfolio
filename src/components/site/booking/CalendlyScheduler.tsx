'use client'

import { useEffect, useRef, useState } from 'react'
import { trackBookingEvent } from '@/lib/analytics'
import { CALENDLY_PRIVACY_URL, CALENDLY_SCHEDULING_URL, CALENDLY_WIDGET_SRC, readCalendlyMessage, schedulingUrlWithCampaign } from '@/lib/site/booking'
import { SiteButton } from '../primitives/SiteButton'
import { BookingCta } from './BookingCta'
import { bookingContext } from './booking-context'
import styles from './booking.module.css'

declare global {
  interface Window {
    Calendly?: { initInlineWidget(options: { url: string; parentElement: HTMLElement; resize?: boolean }): void }
  }
}

type State = 'idle' | 'loading' | 'ready' | 'slow' | 'failed'
export const SLOW_AFTER_MS = 15_000
/** Starting size; Calendly then resizes the height to its content, so there is no second scroll area. */
const FRAME_SIZE = { minWidth: 320, height: 700 } as const

let widgetRequest: Promise<void> | null = null

/** Calendly's script, requested only after the visitor asks for the calendar. A failure is forgotten so it can be retried. */
function loadWidget(): Promise<void> {
  if (window.Calendly) return Promise.resolve()
  widgetRequest ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      widgetRequest = null
      script.remove()
      reject(new Error('Calendly did not load'))
    }
    script.src = CALENDLY_WIDGET_SRC
    script.async = true
    script.onload = () => (window.Calendly ? resolve() : fail())
    script.onerror = fail
    document.head.appendChild(script)
  })
  return widgetRequest
}

/**
 * The inline scheduler. Nothing from Calendly is requested until the button is pressed, and the direct link is always there,
 * so a blocked or broken third party never leaves the visitor without a way to book.
 */
export function CalendlyScheduler() {
  const [state, setState] = useState<State>('idle')
  const frame = useRef<HTMLDivElement>(null)
  const region = useRef<HTMLDivElement>(null)
  const mounted = useRef(true)
  const opened = useRef(false)

  useEffect(() => {
    mounted.current = true
    const onMessage = (event: MessageEvent) => {
      const signal = readCalendlyMessage(event, frame.current?.querySelector('iframe')?.contentWindow)
      if (!signal) return
      setState('ready')
      if (signal.kind === 'opened' && !opened.current) {
        opened.current = true
        trackBookingEvent('booking_scheduler_opened', bookingContext('inline_scheduler'))
      }
      if (signal.kind === 'completed') trackBookingEvent('booking_completed_browser', bookingContext('inline_scheduler'), signal.reference)
    }
    window.addEventListener('message', onMessage)
    return () => {
      mounted.current = false
      window.removeEventListener('message', onMessage)
    }
  }, [])

  useEffect(() => {
    if (state !== 'loading') return
    const timer = window.setTimeout(() => setState((current) => (current === 'loading' ? 'slow' : current)), SLOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [state])

  const load = async () => {
    setState('loading')
    // The button is about to disappear: keep keyboard and screen-reader users at the scheduler.
    region.current?.focus({ preventScroll: true })
    try {
      await loadWidget()
      const parent = frame.current
      if (!mounted.current || !parent || !window.Calendly) return
      parent.replaceChildren()
      // The page address is passed so that anything the embed script would copy from it is overridden or blanked.
      const url = schedulingUrlWithCampaign(bookingContext('inline_scheduler'), window.location.search)
      window.Calendly.initInlineWidget({ url, parentElement: parent, resize: true })
      const iframe = parent.querySelector('iframe')
      if (iframe && !iframe.title) iframe.title = 'Calendly booking calendar'
    } catch {
      if (mounted.current) setState('failed')
    }
  }

  const active = state === 'loading' || state === 'ready' || state === 'slow'

  return (
    <div ref={region} tabIndex={-1} role="region" aria-label="Booking calendar" className={styles.scheduler} data-booking-scheduler="" data-state={state}>
      {(state === 'idle' || state === 'failed') && (
        <div className={styles.gate}>
          {state === 'failed' ? (
            <p role="alert" className={styles.gateText}>
              The calendar couldn’t load here. You can book on Calendly instead, or try again.
            </p>
          ) : (
            <p className={styles.gateText}>See available times without leaving this page.</p>
          )}
          <SiteButton variant="conversion" size="lg" arrow onClick={load}>
            {state === 'failed' ? 'Try again' : 'Show available times'}
          </SiteButton>
          <p className={styles.notice}>
            This loads Calendly, which handles your booking details and may set its own cookies.{' '}
            <a href={CALENDLY_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
              Calendly privacy notice<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </div>
      )}

      <p role="status" className={state === 'loading' || state === 'slow' ? styles.status : 'sr-only'}>
        {state === 'loading' && (
          <>
            <span aria-hidden="true" className={styles.spinner} />
            Loading the calendar…
          </>
        )}
        {state === 'slow' && 'The calendar is taking longer than expected. You can keep waiting or book on Calendly.'}
      </p>

      {/* Calendly owns everything inside this element; React renders no children here. */}
      <div ref={frame} className={styles.frame} style={FRAME_SIZE} hidden={!active} />

      <p className={styles.direct}>
        <BookingCta location="booking_page_direct_link">
          <a href={CALENDLY_SCHEDULING_URL} target="_blank" rel="noopener noreferrer">
            Open the booking page on Calendly<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </BookingCta>
      </p>
    </div>
  )
}
