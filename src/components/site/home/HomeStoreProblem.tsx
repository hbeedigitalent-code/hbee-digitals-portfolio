import Link from 'next/link'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import { BookingCta } from '../booking/BookingCta'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteContainer, SiteGrid } from '../primitives/SiteContainer'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { SiteSection } from '../primitives/SiteSection'
import { SiteLede } from '../primitives/SiteTypography'
import { BOOK, HERO, PROMO } from './home-page-content'
import { StoreLeakFinder } from './StoreLeakFinder'
import homeStyles from './home.module.css'
import styles from './home-conversion.module.css'

/** One line above the first screen. It leaves the page when the programme closes (applicationsOpen in its settings). */
export function HomePromoStrip() {
  if (!GROWTH_PROGRAMME.applicationsOpen) return null
  return (
    <aside aria-label="Growth Programme" data-tone="night" className={styles.strip}>
      <SiteContainer>
        <Link href={PROMO.href} className={styles.stripLink}>
          <span><strong>{PROMO.name}</strong> {PROMO.text}</span>
          <SiteActionArrow />
        </Link>
      </SiteContainer>
    </aside>
  )
}

/**
 * The store problem: opens the practical half of the homepage, after the brand hero and the connected growth story. Server HTML;
 * nothing here waits for scripts.
 */
export function HomeStoreProblem() {
  return (
    <SiteSection tone="cloud" spacing="none" aria-labelledby="home-store-title" className="overflow-hidden">
      <div aria-hidden="true" className={homeStyles.heroField} />
      <SiteGrid className={styles.hero}>
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <h2 id="home-store-title" className={styles.heroTitle}>
            <span className="block">{HERO.question}</span>{' '}
            <span className="block text-hb-blue">{HERO.promise}</span>
          </h2>
          <SiteLede className="mt-5">{HERO.text}</SiteLede>
          <div className={styles.heroActions}>
            <BookingCta location="home_store_problem">
              <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
            </BookingCta>
            <SiteLinkArrow href={HERO.second.href} className="min-h-[44px]">{HERO.second.label}</SiteLinkArrow>
          </div>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <StoreLeakFinder />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}
