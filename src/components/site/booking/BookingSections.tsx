import Link from 'next/link'
import { CalendarCheck, Clock, Video } from 'lucide-react'
import { GROWTH_REVIEW_HREF } from '@/lib/site/routes'
import { SiteButton } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { CalendlyScheduler } from './CalendlyScheduler'
import homeStyles from '../home/home.module.css'
import styles from './booking.module.css'

export const SCHEDULER_ANCHOR = 'choose-a-time'

/* ── 01 — What the call is ── */

export function BookingHero() {
  return (
    <SiteSection tone="cloud" spacing="none" aria-labelledby="book-title" className="overflow-clip">
      <div aria-hidden="true" className={homeStyles.heroField}>
        <svg className={homeStyles.heroGrid} viewBox="0 0 600 500" preserveAspectRatio="none" focusable="false">
          <g stroke="var(--hb-structure)" strokeOpacity="0.08" strokeWidth="1">
            <path d="M0 125H600M0 250H600M0 375H600" />
            <path d="M150 0V500M300 0V500M450 0V500" />
          </g>
        </svg>
      </div>
      <SiteGrid className="items-center gap-y-10 pb-[var(--hb-space-section-compact)] pt-[clamp(2.5rem,5vw,4.5rem)]">
        <div data-hero-copy="" className="col-span-4 md:col-span-8 lg:col-span-7">
          <p className={homeStyles.eyebrow}>
            <span aria-hidden="true" className={homeStyles.eyebrowSignal} />
            Growth Discovery Call
          </p>
          <h1 id="book-title" className={`mt-6 max-w-[40rem] font-hb-display font-bold text-hb-fg ${styles.title}`}>
            Let’s Talk About Your <span className="text-hb-blue">Next Stage of Growth.</span>
          </h1>
          <SiteLede className="mt-6 max-w-[34rem]">
            Book a free 30-minute discovery call to discuss your business, current challenges and potential growth
            opportunities.
          </SiteLede>
          <ul className={styles.facts}>
            <li className={styles.fact}>
              <Clock aria-hidden="true" />
              30 minutes
            </li>
            <li className={styles.fact}>
              <Video aria-hidden="true" />
              Google Meet
            </li>
            <li className={styles.fact}>
              <CalendarCheck aria-hidden="true" />
              Free, no obligation to buy
            </li>
          </ul>
          <div className={styles.jump}>
            <SiteButton href={`#${SCHEDULER_ANCHOR}`} variant="brand" size="lg" arrow>
              Choose a time
            </SiteButton>
          </div>
        </div>
        <div data-hero-visual="" className="col-span-4 md:col-span-8 lg:col-span-5">
          <div className={styles.about}>
            <div>
              <h2>Who it’s for</h2>
              <p>Shopify, DTC and ecommerce owners and teams who want to talk through a challenge or a next step.</p>
            </div>
            <div>
              <h2>What we’ll discuss</h2>
              <p>Your business, your website and customer experience, what is getting in the way and what you want to grow.</p>
            </div>
            <div>
              <h2>What to expect</h2>
              <p>A conversation about where to look next. No promised results, and no obligation to buy any service.</p>
            </div>
          </div>
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 02 — Choose a time ── */

export function BookingScheduler() {
  return (
    <SiteSection tone="white" spacing="compact" id={SCHEDULER_ANCHOR} aria-labelledby="choose-a-time-title" className={styles.anchor}>
      <div className="mx-auto max-w-[40rem] text-center">
        <SiteDisplayHeading id="choose-a-time-title" size="h2">
          Choose a time
        </SiteDisplayHeading>
        <SiteLede className="mx-auto mt-4">
          Pick a 30-minute slot. You can check or change the time zone in the calendar, and the meeting details arrive with your
          confirmation.
        </SiteLede>
      </div>
      <CalendlyScheduler />
      <p className={styles.after}>
        Prefer a written review of your store first? <Link href={GROWTH_REVIEW_HREF}>Start a free Growth Review</Link>.
      </p>
    </SiteSection>
  )
}
