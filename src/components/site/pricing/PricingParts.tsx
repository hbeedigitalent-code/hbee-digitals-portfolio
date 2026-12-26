import Link from 'next/link'

import { PRICING_PATH } from '@/lib/pricing/packages'
import { BookingCta } from '../booking/BookingCta'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteSection, type SiteTone } from '../primitives/SiteSection'
import { SiteDisplayHeading } from '../primitives/SiteTypography'
import { BOOK, LAST, QUESTIONS, REVIEW, type QuestionKey } from './pricing-content'
import shared from '../growth-support/growth-support.module.css'
import servicesStyles from '../services/services.module.css'
import styles from './pricing.module.css'

/** The one main action, with the free review as the second choice. */
export function PricingActions({ location }: { location: string }) {
  return (
    <>
      <div className={shared.actions}>
        <BookingCta location={location}>
          <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
        </BookingCta>
      </div>
      <p className={styles.second}>
        {REVIEW.lead} <SiteLinkArrow href={REVIEW.href} className={styles.secondLink}>{REVIEW.label}</SiteLinkArrow>
      </p>
    </>
  )
}

export function BackToPricing() {
  return (
    <nav aria-label="Breadcrumb" className={styles.back}>
      <Link href={PRICING_PATH}>Pricing</Link>
    </nav>
  )
}

export function PricingQuestions({ keys, tone }: { keys: QuestionKey[]; tone: SiteTone }) {
  return (
    <SiteSection tone={tone} aria-labelledby="pr-questions-title">
      <SiteReveal>
        <SiteDisplayHeading id="pr-questions-title">{QUESTIONS.headline}</SiteDisplayHeading>
      </SiteReveal>
      <div className={shared.faq}>
        {keys.map((key) => (
          <details key={key} className={shared.faqItem}>
            <summary className={shared.faqQ}>{QUESTIONS.items[key].q}</summary>
            <p className={shared.faqA}>{QUESTIONS.items[key].a}</p>
          </details>
        ))}
      </div>
    </SiteSection>
  )
}

/** Closing plane. These pages end with their own booking button, so the footer leaves its own out (layout/footer-cta.ts). */
export function PricingLast({ headline, location, pricingLink = false }: { headline: string; location: string; pricingLink?: boolean }) {
  return (
    <SiteSection tone="cloud" spacing="compact" aria-labelledby="pr-last-title">
      <div className={servicesStyles.ctaPlane}>
        <div aria-hidden="true" className={servicesStyles.ctaField}>
          <HbeeModuleGlyph signal="quiet" className={servicesStyles.ctaGlyph} />
          <HbeeModuleGlyph signal="none" className={`${servicesStyles.ctaGlyph} ${servicesStyles.ctaGlyph2}`} />
          <HbeeModuleGlyph signal="none" className={`${servicesStyles.ctaGlyph} ${servicesStyles.ctaGlyph3}`} />
        </div>
        <div className="relative max-w-[44rem]">
          <SiteDisplayHeading id="pr-last-title">{headline}</SiteDisplayHeading>
          <PricingActions location={location} />
          {pricingLink && <SiteLinkArrow href={PRICING_PATH} className={styles.allPrices}>See all packages and prices</SiteLinkArrow>}
          <p className={shared.footnote}>{LAST.small}</p>
        </div>
      </div>
    </SiteSection>
  )
}
