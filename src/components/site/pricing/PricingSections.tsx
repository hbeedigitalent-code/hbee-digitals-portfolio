import { cn } from '@/lib/cn'
import { PACKAGES, PAYMENT_TERMS, PRICING_RULES, caseStudyTransition, getPackage, publishedPath, type PricingPackage } from '@/lib/pricing/packages'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITIES } from '../navigation'
import { PriceChoices } from './PriceChoices'
import { PricingActions } from './PricingParts'
import { CARDS, CASE_STUDY, EVERY_PROJECT, HERO, HOW, PROBLEM_ORDER } from './pricing-content'
import shared from '../growth-support/growth-support.module.css'
import surface from '../module/hbee-surface.module.css'
import styles from './pricing.module.css'

/* ── 1. Hero (Royal Blue): the price page's promise, and the problem list that leads to each package ── */

export function PricingHero() {
  return (
    <SiteSection tone="night" spacing="none" aria-labelledby="pr-title" className={styles.hero}>
      <SiteGrid className="items-center gap-y-10">
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <SiteDisplayHeading as="h1" size="h1" id="pr-title">{HERO.headline}</SiteDisplayHeading>
          <SiteLede className="mt-5">{HERO.text}</SiteLede>
          <PricingActions location="pricing_hero" />
        </div>
        <ul className={cn('col-span-4 md:col-span-8 lg:col-span-6', styles.problems)}>
          {PROBLEM_ORDER.map((slug) => {
            const pkg = getPackage(slug)
            return (
              <li key={slug}>
                <a href={`#${slug}`} className={styles.problem}>
                  <span>
                    <span className={styles.problemText}>{pkg.problem}</span>
                    <span className="sr-only">: </span>
                    <span className={styles.problemPackage}>{pkg.name}</span>
                  </span>
                  <SiteActionArrow purpose="section" />
                </a>
              </li>
            )
          })}
        </ul>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 2. The six packages (Mist) ── */

/** A package's own page when it exists; until then, its service page. */
function CardLink({ pkg }: { pkg: PricingPackage }) {
  const page = publishedPath(pkg)
  if (page) {
    return (
      <SiteLinkArrow href={page} className={styles.cardLink}>
        {CARDS.detailsLink}<span className="sr-only"> in the {pkg.name}</span>
      </SiteLinkArrow>
    )
  }
  const service = pkg.services.length <= 2 ? CAPABILITIES.find((c) => c.href === `/services/${pkg.services[0]}`) : undefined
  return <SiteLinkArrow href={service?.href ?? '/services'} className={styles.cardLink}>See {service?.label ?? 'all services'}</SiteLinkArrow>
}

function PackageCard({ pkg, caption, summary, lead }: { pkg: PricingPackage; caption?: string; summary?: string; lead?: boolean }) {
  return (
    <SiteReveal as="li" motion="card" id={pkg.slug} className={cn(surface.surface, surface.base, shared.anchored, styles.card, lead && styles.cardLead)}>
      {caption && <p className={cn(styles.caption, lead && styles.captionLead)}>{caption}</p>}
      <h3 className={styles.name}>{pkg.name}</h3>
      <p className={styles.summary}>{summary ?? pkg.problem}</p>
      <PriceChoices pkg={pkg} layout="card" />
      <ul className={cn(shared.ticks, styles.includes)}>
        {pkg.includes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <PackageFacts pkg={pkg} />
      {pkg.caseStudy === null && <p className={styles.priceNote}>{PRICING_RULES.credit} {PRICING_RULES.creditLimit}</p>}
      <CardLink pkg={pkg} />
    </SiteReveal>
  )
}

export function PackageFacts({ pkg }: { pkg: PricingPackage }) {
  const facts = [
    { term: 'Limit', text: pkg.limit },
    { term: pkg.billing === 'month' ? 'Commitment' : 'Delivery', text: pkg.delivery },
    { term: 'Payment', text: PAYMENT_TERMS[pkg.payment] },
  ]
  return (
    <dl className={styles.facts}>
      {facts.map(({ term, text }) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PackageCards() {
  return (
    <SiteSection tone="mist" aria-labelledby="pr-packages-title">
      <SiteReveal>
        <SiteDisplayHeading id="pr-packages-title">{CARDS.headline}</SiteDisplayHeading>
      </SiteReveal>
      <ul className={styles.cards}>
        {CARDS.main.map(({ slug, ...card }) => (
          <PackageCard key={slug} pkg={getPackage(slug)} {...card} />
        ))}
        {CARDS.others.map((slug) => (
          <PackageCard key={slug} pkg={getPackage(slug)} />
        ))}
      </ul>
    </SiteSection>
  )
}

/* ── 3. The case study price in full, and what every project includes (White) ── */

export function PricingTerms() {
  const monthly = PACKAGES.map(caseStudyTransition).find(Boolean)
  return (
    <SiteSection tone="white" aria-labelledby="pr-case-title">
      <SiteGrid className="gap-y-14">
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <SiteDisplayHeading id="pr-case-title" size="h3">{CASE_STUDY.headline}</SiteDisplayHeading>
          <p className={styles.body}>{PRICING_RULES.caseStudyCondition}</p>
          <p className={styles.body}><strong>Monthly Growth Plan:</strong> {monthly}</p>
          <p className={styles.body}>{PRICING_RULES.storeFixPlanFixed}</p>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-5 lg:col-start-8">
          <SiteDisplayHeading size="h3">{EVERY_PROJECT.headline}</SiteDisplayHeading>
          <ul className={cn(shared.ticks, styles.bodyList)}>
            {EVERY_PROJECT.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <h3 className={cn(shared.itemTitle, styles.extraTitle)}>{EVERY_PROJECT.extraTitle}</h3>
          <p className={styles.body}>{EVERY_PROJECT.extra}</p>
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 4. How it works (Mist) ── */

export function PricingSteps() {
  return (
    <SiteSection tone="mist" aria-labelledby="pr-how-title">
      <SiteReveal>
        <SiteDisplayHeading id="pr-how-title">{HOW.headline}</SiteDisplayHeading>
      </SiteReveal>
      <ol className={cn(styles.line, styles.line4)}>
        {HOW.steps.map((step) => (
          <SiteReveal as="li" motion="item" key={step.title} className={styles.stop}>
            <h3 className={shared.itemTitle}>{step.title}</h3>
            <p className={shared.itemText}>{step.text}</p>
          </SiteReveal>
        ))}
      </ol>
    </SiteSection>
  )
}
