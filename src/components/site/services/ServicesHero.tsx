import { BookingCta } from '../booking/BookingCta'
import { BOOK } from '../home/home-page-content'
import { SiteButton } from '../primitives/SiteButton'
import { SiteSection } from '../primitives/SiteSection'
import { SiteLede } from '../primitives/SiteTypography'
import { SERVICES_HERO } from './services-content'
import shared from '../growth-support/growth-support.module.css'
import homeStyles from '../home/home.module.css'
import conversion from '../home/home-conversion.module.css'

/** 1. First screen: short on purpose, so the problem picker right below it is in view. Server HTML, visible at once. */
export function ServicesHero() {
  return (
    <SiteSection tone="cloud" spacing="compact" aria-labelledby="services-hero-title" className="overflow-hidden">
      <div aria-hidden="true" className={homeStyles.heroField} />
      <div data-hero-copy="" className="max-w-[52rem]">
        <h1 id="services-hero-title" className={conversion.heroTitle}>
          <span className="block">{SERVICES_HERO.headline[0]}</span> <span className="block text-hb-blue">{SERVICES_HERO.headline[1]}</span>
        </h1>
        <SiteLede className="mt-5">{SERVICES_HERO.text}</SiteLede>
        <div className={shared.actions}>
          <BookingCta location="services_hero">
            <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
          </BookingCta>
        </div>
      </div>
    </SiteSection>
  )
}
