import Link from 'next/link'
import { cn } from '@/lib/cn'
import { getPackage, standardPrice, PRICING_PATH } from '@/lib/pricing/packages'
import type { InsightCard } from '@/lib/site/home-data'
import type { TeamMember } from '@/lib/site/about-data'
import { insightHref } from '@/lib/site/routes'
import { BookingCta } from '../booking/BookingCta'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteReveal } from '../motion/SiteReveal'
import { Amount } from '../pricing/PriceChoices'
import { packageLinkFromSite } from '../pricing/package-link'
import { CARDS } from '../pricing/pricing-content'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { BOOK, FIT, LAST, OFFERS, PEOPLE } from './home-page-content'
import shared from '../growth-support/growth-support.module.css'
import surface from '../module/hbee-surface.module.css'
import pricing from '../pricing/pricing.module.css'
import servicesStyles from '../services/services.module.css'
import styles from './home-conversion.module.css'

/* ── 5. Offers: the same three cards, captions and prices as /pricing, in short form ── */

export function HomeOffers() {
  return (
    <SiteSection tone="mist" aria-labelledby="home-offers-title">
      <SiteReveal>
        <SiteDisplayHeading id="home-offers-title">{CARDS.headline}</SiteDisplayHeading>
      </SiteReveal>
      <ul className={cn(pricing.cards, styles.offers)}>
        {CARDS.main.map(({ slug, caption, summary, lead }) => {
          const pkg = getPackage(slug)
          const link = packageLinkFromSite(pkg)
          return (
            <SiteReveal as="li" motion="card" key={slug} className={cn(surface.surface, surface.base, pricing.card, lead && pricing.cardLead)}>
              <p className={cn(pricing.caption, lead && pricing.captionLead)}>{caption}</p>
              <h3 className={pricing.name}>{pkg.name}</h3>
              <p><Amount value={standardPrice(pkg)} /></p>
              <p className={styles.offerText}>{summary}.</p>
              <SiteLinkArrow href={link.href} className={pricing.cardLink}>
                {link.label}<span className="sr-only"> in the {pkg.name}</span>
              </SiteLinkArrow>
            </SiteReveal>
          )
        })}
      </ul>
      <SiteLinkArrow href={PRICING_PATH} className="mt-6 min-h-[44px]">{OFFERS.link}</SiteLinkArrow>
    </SiteSection>
  )
}

/* ── 7. Fit ── */

export function HomeFit() {
  return (
    <SiteSection tone="white" spacing="compact" aria-labelledby="home-fit-title">
      <SiteDisplayHeading id="home-fit-title">{FIT.headline}</SiteDisplayHeading>
      <ul className={pricing.signs}>
        {FIT.points.map((point) => <li key={point}>{point}</li>)}
      </ul>
      <p className={shared.footnote}>{FIT.small}</p>
    </SiteSection>
  )
}

/* ── 8. People, questions and evergreen reading ── */

export function HomePeople({ team, reading }: { team: TeamMember[]; reading: InsightCard[] }) {
  const founder = team.find((member) => member.portrait && member.name.startsWith(PEOPLE.founder))
  const others = team.filter((member) => member.portrait && member !== founder)
  return (
    <SiteSection tone="mist" aria-labelledby="home-people-title">
      <SiteGrid className="gap-y-12">
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <SiteDisplayHeading id="home-people-title">{PEOPLE.headline}</SiteDisplayHeading>
          <div className={styles.founder}>
            {founder?.portrait && (
              <div className={styles.founderPhoto}><SiteImage src={founder.portrait.src} alt={founder.portrait.alt} sizes="144px" /></div>
            )}
            <SiteLede>{PEOPLE.text}</SiteLede>
          </div>
          <Link href={PEOPLE.link.href} className={styles.team}>
            {others.length > 0 && (
              <span className={styles.faces}>
                {others.map((member) => (
                  <span key={member.id} className={styles.face}><SiteImage src={member.portrait!.src} alt={member.name} sizes="56px" /></span>
                ))}
              </span>
            )}
            <span className={styles.teamLabel}>{PEOPLE.link.label} <SiteActionArrow /></span>
          </Link>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-5 lg:col-start-8">
          <h3 className={styles.sideTitle}>{PEOPLE.questionsTitle}</h3>
          <div className={cn(shared.faq, styles.questions)}>
            {PEOPLE.questions.map(({ q, a }) => (
              <details key={q} className={shared.faqItem}>
                <summary className={shared.faqQ}>{q}</summary>
                <p className={shared.faqA}>{a}</p>
              </details>
            ))}
          </div>
        </div>
        {reading.length > 0 && (
          <div className="col-span-4 md:col-span-8 lg:col-span-12">
            <h3 className={styles.sideTitle}>{PEOPLE.readingTitle}</h3>
            <ul className={styles.reading}>
              {reading.map((post) => (
                <li key={post.id}>
                  <Link href={insightHref(post.slug)}>
                    <span>{post.title}</span>
                    <SiteActionArrow />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 9. Last call. The footer leaves its own booking row out here (layout/footer-cta.ts). ── */

export function HomeLastCall() {
  return (
    <SiteSection tone="cloud" spacing="compact" aria-labelledby="home-last-title">
      <div className={servicesStyles.ctaPlane}>
        <div aria-hidden="true" className={servicesStyles.ctaField}>
          <HbeeModuleGlyph signal="quiet" className={servicesStyles.ctaGlyph} />
        </div>
        <div className="relative max-w-[44rem]">
          <SiteDisplayHeading id="home-last-title">{LAST.headline}</SiteDisplayHeading>
          <div className={shared.actions}>
            <BookingCta location="home_last">
              <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
            </BookingCta>
          </div>
          <p className={shared.footnote}>{LAST.small}</p>
        </div>
      </div>
    </SiteSection>
  )
}
