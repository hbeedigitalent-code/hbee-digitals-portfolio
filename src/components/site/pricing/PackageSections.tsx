import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { PRICING_RULES, type PricingPackage } from '@/lib/pricing/packages'
import type { WorkImage } from '@/lib/site/work-data'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITIES } from '../navigation'
import { PriceChoices } from './PriceChoices'
import { BackToPricing, PricingActions } from './PricingParts'
import { PackageFacts } from './PricingSections'
import { EXAMPLE, SAMPLE, SPRINT } from './pricing-content'
import shared from '../growth-support/growth-support.module.css'
import surface from '../module/hbee-surface.module.css'
import styles from './pricing.module.css'

/* ── Hero (Royal Blue) with the price panel. The same for every package page. ── */

export function PackageHero({ pkg, headline, text, location }: { pkg: PricingPackage; headline: string; text: string; location: string }) {
  return (
    <SiteSection tone="night" spacing="none" aria-labelledby="pk-title" className={styles.hero}>
      <SiteGrid className="items-center gap-y-10">
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <BackToPricing />
          <SiteDisplayHeading as="h1" size="h1" id="pk-title">{headline}</SiteDisplayHeading>
          <SiteLede className="mt-5">{text}</SiteLede>
          <PricingActions location={location} />
        </div>
        <aside aria-label={`${pkg.name} price`} className={cn('col-span-4 md:col-span-8 lg:col-span-5', styles.panel)}>
          <p className={styles.name}>{pkg.name}</p>
          <PriceChoices pkg={pkg} layout="page" />
          {pkg.caseStudy === null && <p className={styles.priceNote}>{PRICING_RULES.credit} {PRICING_RULES.creditLimit}</p>}
          <PackageFacts pkg={pkg} />
        </aside>
      </SiteGrid>
    </SiteSection>
  )
}

/** What you get, with every service page this package belongs to, beside what is not included (or the note that takes its place). */
export function PackageScope({ pkg, getTitle, notTitle, note, children }: { pkg: PricingPackage; getTitle: string; notTitle: string; note?: ReactNode; children: ReactNode }) {
  const services = CAPABILITIES.filter((c) => pkg.services.some((slug) => c.href === `/services/${slug}`))
  return (
    <SiteSection tone="mist" aria-labelledby="pk-get-title">
      <SiteGrid className="items-start gap-y-10">
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <SiteDisplayHeading id="pk-get-title">{getTitle}</SiteDisplayHeading>
          {children}
          <div className={styles.serviceLinks}>
            {services.map(({ href, label }) => (
              <SiteLinkArrow key={href} href={href} className={styles.cardLink}>See {label}</SiteLinkArrow>
            ))}
          </div>
        </div>
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-4 lg:col-start-9', styles.not)}>
          <h3 className={shared.itemTitle}>{notTitle}</h3>
          {note ?? <p className={styles.body}>{pkg.notIncluded}</p>}
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

export function SignsSection({ title, signs }: { title: string; signs: string[] }) {
  return (
    <SiteSection tone="white" spacing="compact" aria-labelledby="pk-signs-title">
      <SiteReveal>
        <SiteDisplayHeading id="pk-signs-title">{title}</SiteDisplayHeading>
      </SiteReveal>
      <ul className={styles.signs}>
        {signs.map((sign) => (
          <SiteReveal as="li" motion="item" key={sign}>{sign}</SiteReveal>
        ))}
      </ul>
    </SiteSection>
  )
}

/* ── Conversion Fix Sprint ── */

export function SprintSigns() {
  return <SignsSection title={SPRINT.signsTitle} signs={SPRINT.signs} />
}

export function SprintGet() {
  return (
    <ul className={shared.profiles}>
      {SPRINT.get.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

export function SprintTimeline() {
  return (
    <SiteSection tone="white" aria-labelledby="pk-time-title">
      <SiteReveal>
        <SiteDisplayHeading id="pk-time-title">{SPRINT.timelineTitle}</SiteDisplayHeading>
      </SiteReveal>
      <ol className={cn(styles.line, styles.line5)}>
        {SPRINT.timeline.map((step) => (
          <SiteReveal as="li" motion="item" key={step.day} className={styles.stop}>
            <h3 className={shared.itemTitle}>{step.day}</h3>
            <p className={shared.itemText}>{step.text}</p>
          </SiteReveal>
        ))}
      </ol>
      <div className={styles.need}>
        <h3 className={shared.itemTitle}>{SPRINT.needTitle}</h3>
        <p className={styles.body}>{SPRINT.need}</p>
      </div>
    </SiteSection>
  )
}

/** Shown only while the project's genuine before and after pair is published. */
export function SprintExample({ pair }: { pair?: [WorkImage, WorkImage] }) {
  if (!pair) return null
  return (
    <SiteSection tone="mist" aria-labelledby="pk-example-title">
      <SiteDisplayHeading id="pk-example-title">{EXAMPLE.headline}</SiteDisplayHeading>
      <SiteLede className="mt-5">{EXAMPLE.text}</SiteLede>
      <div className={styles.pair}>
        {[EXAMPLE.beforeAlt, EXAMPLE.afterAlt].map((alt, i) => (
          <figure key={alt}>
            <div className={styles.shot}>
              <SiteImage src={pair[i].src} alt={alt} sizes="(min-width: 1320px) 640px, (min-width: 768px) 48vw, 100vw" className="object-top" />
            </div>
            <figcaption className={styles.shotLabel}>{i ? 'After' : 'Before'}</figcaption>
          </figure>
        ))}
      </div>
      <SiteLinkArrow href={EXAMPLE.href} className={styles.cardLink}>{EXAMPLE.link}</SiteLinkArrow>
    </SiteSection>
  )
}

/* ── Store Fix Plan ── */

/** A labelled sample. Native details: touch, keyboard and screen readers work with or without JavaScript. */
export function SamplePlan() {
  return (
    <SiteSection tone="white" aria-labelledby="pk-sample-title">
      <SiteReveal>
        <SiteDisplayHeading id="pk-sample-title">{SAMPLE.headline}</SiteDisplayHeading>
      </SiteReveal>
      <p className={styles.body}>{SAMPLE.hint}</p>
      <div role="group" aria-label={SAMPLE.label} className={cn(surface.surface, surface.base, styles.sample)}>
        <p className={styles.sampleLabel}>{SAMPLE.label}</p>
        <SamplePhone />
        <div className={styles.sampleList}>
          {SAMPLE.problems.map((problem, i) => (
            <details key={problem.title} name="pk-problem" open={i === 0} className={styles.sampleItem} data-n={i + 1}>
              <summary>
                <span className={styles.rank}>{i + 1}</span>
                <span className={styles.sampleTitle}>{problem.title}</span>
              </summary>
              <dl>
                <dt>{SAMPLE.whyLabel}</dt>
                <dd>{problem.why}</dd>
                <dt>{SAMPLE.fixLabel}</dt>
                <dd>{problem.fix}</dd>
              </dl>
            </details>
          ))}
          <p className={styles.leave}><strong>{SAMPLE.leaveLabel}:</strong> {SAMPLE.leave}</p>
        </div>
      </div>
    </SiteSection>
  )
}

/** The plan's marked-up screenshot, drawn. Decorative: every marker's problem is written in the list beside it. */
function SamplePhone() {
  const marker = (n: number, x: number, y: number) => (
    <g key={n} data-marker={n} className={styles.marker}>
      <circle cx={x} cy={y} r="13" />
      <text x={x} y={y + 5}>{n}</text>
    </g>
  )
  return (
    <svg viewBox="0 0 240 420" aria-hidden="true" focusable="false" className={styles.phone}>
      <rect x="20" y="4" width="200" height="412" rx="26" fill="var(--hb-night)" />
      <rect x="28" y="14" width="184" height="392" rx="18" fill="var(--hb-white)" />
      <rect x="44" y="28" width="60" height="9" rx="4" fill="var(--hb-night)" />
      <rect x="184" y="28" width="14" height="9" rx="3" fill="var(--hb-structure-soft)" />
      <rect x="28" y="50" width="184" height="136" fill="var(--hb-mist)" />
      <rect x="100" y="84" width="40" height="80" rx="8" fill="var(--hb-blue)" />
      <rect x="110" y="70" width="20" height="16" rx="3" fill="var(--hb-night)" />
      <rect x="100" y="110" width="40" height="24" fill="var(--hb-ice)" />
      <rect x="44" y="200" width="112" height="11" rx="4" fill="var(--hb-night)" />
      <rect x="44" y="219" width="46" height="11" rx="4" fill="var(--hb-blue)" />
      {[246, 260, 274, 288, 302].map((y, i) => (
        <rect key={y} x="44" y={y} width={i === 4 ? 84 : 152} height="6" rx="3" fill="var(--hb-border)" />
      ))}
      <path d="M44 326h128a18 18 0 0 1 0 36H44z" fill="var(--hb-orange)" />
      <rect x="80" y="340" width="70" height="8" rx="4" fill="var(--hb-night)" />
      <rect x="44" y="378" width="52" height="5" rx="2.5" fill="var(--hb-border)" />
      {marker(1, 112, 225)}
      {marker(2, 196, 326)}
      {marker(3, 164, 84)}
      {marker(4, 116, 381)}
    </svg>
  )
}
