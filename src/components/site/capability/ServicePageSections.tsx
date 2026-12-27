import Link from 'next/link'
import { cn } from '@/lib/cn'
import { getPackage, servicePackage } from '@/lib/pricing/packages'
import type { InsightSummary } from '@/lib/site/insights-data'
import { ALL_WORK_HREF } from '@/lib/site/routes'
import { BookingCta } from '../booking/BookingCta'
import { BOOK } from '../home/home-page-content'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteReveal } from '../motion/SiteReveal'
import { priceHref } from '../pricing/package-link'
import { PriceChoices } from '../pricing/PriceChoices'
import { PackageFacts } from '../pricing/PricingSections'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, type CapabilitySlug } from '../services/capability-entities'
import type { CapabilityDetail } from './capability-content'
import { SERVICE_PAGES } from './service-page-content'
import { ServiceSample } from './ServiceSamples'
import shared from '../growth-support/growth-support.module.css'
import homeStyles from '../home/home.module.css'
import conversion from '../home/home-conversion.module.css'
import pricing from '../pricing/pricing.module.css'
import servicesStyles from '../services/services.module.css'
import styles from '../services/service-page.module.css'

/** "See the price" always leads to the matching package. */
function SeePrice({ slug, className = 'min-h-[44px]' }: { slug: string; className?: string }) {
  const pkg = servicePackage(slug)
  return (
    <SiteLinkArrow href={priceHref(pkg)} className={className}>
      See the price<span className="sr-only"> of the {pkg.name}</span>
    </SiteLinkArrow>
  )
}

/* ── 1. First screen: server HTML, visible at once ── */

export function ServiceHero({ detail, slug, name }: { detail: CapabilityDetail; slug: CapabilitySlug; name: string }) {
  const h1 = detail.semantic!.h1
  return (
    <SiteSection tone="cloud" spacing="none" aria-labelledby="capability-hero-title" className="overflow-hidden">
      <div aria-hidden="true" className={homeStyles.heroField} />
      <SiteGrid className={conversion.hero}>
        <div data-hero-copy="" className="col-span-4 md:col-span-8 lg:col-span-6">
          <nav aria-label="Breadcrumb" className={pricing.back}><Link href="/services">Services</Link></nav>
          <h1 id="capability-hero-title" className={conversion.heroTitle}>
            <span className="block">{h1.lead}</span> <span className="block text-hb-blue">{h1.accent}</span>
          </h1>
          <SiteLede className="mt-5">{SERVICE_PAGES[slug].opening}</SiteLede>
          <div className={conversion.heroActions}>
            <BookingCta location={`service_${slug}_hero`}>
              <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
            </BookingCta>
            <SeePrice slug={slug} />
          </div>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-6" aria-label={`${name} sample`} role="group">
          <ServiceSample slug={slug} />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 4. The package this service sells, after "What we check" and again, shorter, above the last button ── */

export function ServicePrice({ slug, again = false }: { slug: CapabilitySlug; again?: boolean }) {
  const pkg = servicePackage(slug)
  const { problem, offer } = SERVICE_PAGES[slug].pitch
  const id = again ? 'service-price-again-title' : 'service-price-title'
  const monthly = getPackage('monthly-growth-plan')
  return (
    <SiteSection id={again ? undefined : 'price'} tone={again ? 'white' : 'night'} spacing={again ? 'compact' : 'default'} aria-labelledby={id}>
      <SiteGrid className="items-center gap-y-8">
        <div className="col-span-4 md:col-span-8 lg:col-span-6">
          <SiteDisplayHeading id={id}>{again ? pkg.name : problem}</SiteDisplayHeading>
          <SiteLede className="mt-4">{again && `${problem} `}{offer(pkg)}</SiteLede>
          <SeePrice slug={slug} className="mt-4 min-h-[44px]" />
          {again && monthly.services.includes(slug) && (
            <p className="mt-4 text-[0.9375rem] leading-relaxed text-hb-fg-body">
              Want steady improvements every month?{' '}
              <SiteLinkArrow href={priceHref(monthly)} className="min-h-[44px]">See the {monthly.name}</SiteLinkArrow>
            </p>
          )}
        </div>
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-5 lg:col-start-8', pricing.panel)}>
          {!again && <h3 className={pricing.name}>{pkg.name}</h3>}
          <PriceChoices pkg={pkg} layout={again ? 'card' : 'page'} />
          {!again && (
            <>
              <div>
                <h4 className={shared.itemTitle}>What’s included</h4>
                <ul className={cn(shared.ticks, 'mt-2')}>{pkg.includes.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
              <PackageFacts pkg={pkg} />
            </>
          )}
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 6. One real project ── */

export interface ServiceExample {
  slug: string
  href: string
  client: string
  title?: string
  image?: { src: string; alt: string }
}

export function ServiceProject({ detail, slug, example }: { detail: CapabilityDetail; slug: CapabilitySlug; example?: ServiceExample }) {
  const project = SERVICE_PAGES[slug].project
  return (
    <SiteSection tone="mist" aria-labelledby="capability-work-title">
      <SiteEyebrow signal>Project example</SiteEyebrow>
      <SiteDisplayHeading id="capability-work-title" className="mt-4">{detail.work.headline}</SiteDisplayHeading>
      {example ? (
        <div className={styles.project}>
          {example.image && (
            <div className={styles.projectImage}>
              <SiteImage src={example.image.src} alt={example.image.alt} sizes="(min-width: 1320px) 720px, (min-width: 768px) 56vw, 100vw" className="object-top" />
            </div>
          )}
          <div>
            <h3 className={styles.projectName}>{example.client}</h3>
            <p className={styles.projectText}>
              {example.slug === project.slug ? `${project.text} We show the work delivered, not a sales result.` : example.title}
            </p>
            <div className={styles.projectLinks}>
              <SiteLinkArrow href={example.href} className="min-h-[44px]">See the {example.client} project</SiteLinkArrow>
              <SiteLinkArrow href={ALL_WORK_HREF} className="min-h-[44px]">See all work</SiteLinkArrow>
            </div>
          </div>
        </div>
      ) : (
        <>
          <p className={styles.projectText}>{detail.work.empty}</p>
          <SiteLinkArrow href={ALL_WORK_HREF} className="min-h-[44px]">See all work</SiteLinkArrow>
        </>
      )}
    </SiteSection>
  )
}

/* ── 8. Two articles and one related service ── */

export function ServiceReading({ detail, slug, reading }: { detail: CapabilityDetail; slug: CapabilitySlug; reading: InsightSummary[] }) {
  const related = CAPABILITY_ENTITIES[SERVICE_PAGES[slug].related]
  const links = [
    ...reading.map((post) => ({ kind: 'Article', label: post.title, href: post.href })),
    { kind: 'Related service', label: related.name, href: related.href },
  ]
  return (
    <SiteSection tone="mist" spacing="compact" aria-labelledby="service-reading-title">
      <SiteDisplayHeading id="service-reading-title" size="h3">Related reading</SiteDisplayHeading>
      <ul className={conversion.reading}>
        {links.map(({ kind, label, href }) => (
          <li key={href}>
            <Link href={href}>
              <span>
                <span className={styles.readingKind}>{kind}<span className="sr-only">: </span></span>
                {label}
              </span>
              <SiteActionArrow />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[0.9375rem] leading-relaxed text-hb-fg-body">{detail.systemFit.relations[related.slug]}</p>
    </SiteSection>
  )
}

/* ── 9. Last call: one heading, one button. The footer leaves its own booking row out here (layout/footer-cta.ts). ── */

export function ServiceLast({ headline, location }: { headline: string; location: string }) {
  return (
    <SiteSection tone="cloud" spacing="compact" aria-labelledby="service-last-title">
      <div className={servicesStyles.ctaPlane}>
        <div aria-hidden="true" className={servicesStyles.ctaField}>
          <HbeeModuleGlyph signal="quiet" className={servicesStyles.ctaGlyph} />
        </div>
        <SiteReveal className="relative max-w-[44rem]">
          <SiteDisplayHeading id="service-last-title">{headline}</SiteDisplayHeading>
          <div className={shared.actions}>
            <BookingCta location={location}>
              <SiteButton href={BOOK.href} variant="conversion" size="lg" arrow>{BOOK.label}</SiteButton>
            </BookingCta>
          </div>
        </SiteReveal>
      </div>
    </SiteSection>
  )
}
