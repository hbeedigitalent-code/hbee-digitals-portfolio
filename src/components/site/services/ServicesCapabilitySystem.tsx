import Image from 'next/image'
import { cn } from '@/lib/cn'
import { servicePackage, standardPrice } from '@/lib/pricing/packages'
import { SERVICE_PAGES } from '../capability/service-page-content'
import { SiteJourney } from '../motion/SiteJourney'
import surface from '../module/hbee-surface.module.css'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, MODULE_IMAGE, type CapabilitySlug } from './capability-entities'
import { SERVICE_CARDS } from './services-content'
import shared from '../growth-support/growth-support.module.css'
import styles from './services-journey.module.css'

/** Problem first: the order of the picker above, then the two services it does not list. */
const ORDER: CapabilitySlug[] = ['commerce-experience', 'discovery-traffic', 'digital-systems', 'creative-ugc', 'retention-growth', 'brand-positioning']

/** The wide cards alternate with tall ones, and one Mist and one Royal Blue card break the row. Same content in each. */
const LOOK = [
  { width: 31, align: 'center', tone: surface.base },
  { width: 21, align: 'start', tone: surface.soft },
  { width: 31, align: 'end', tone: surface.base },
  { width: 21, align: 'end', tone: surface.soft },
  { width: 31, align: 'center', tone: surface.blue },
  { width: 21, align: 'start', tone: surface.base },
] as const

/**
 * 3. Six services: what each one does, its starting price (the matching package, from lib/pricing/packages.ts) and its page,
 * in one sideways sequence. The fuller description opens inside the card. The `/services#capabilities` and
 * `/services#<slug>` anchors are unchanged.
 */
export function ServicesCapabilitySystem() {
  return (
    <SiteJourney
      id="capabilities"
      tone="white"
      titleId="services-system-title"
      skip="the six services"
      introWidth={23}
      intro={
        <>
          <SiteDisplayHeading id="services-system-title">{SERVICE_CARDS.headline}</SiteDisplayHeading>
          <SiteLede className="mt-4">{SERVICE_CARDS.text}</SiteLede>
        </>
      }
      panels={ORDER.map((slug, i) => {
        const service = CAPABILITY_ENTITIES[slug]
        const pkg = servicePackage(slug)
        const { width, align, tone } = LOOK[i]
        return {
          key: slug,
          id: slug,
          label: service.module,
          width,
          align,
          content: (
            <div data-wide={width > 25 ? '' : undefined} className={cn(surface.surface, tone, styles.service)}>
              <Image src={MODULE_IMAGE[service.module]} alt="" width={360} height={360} sizes="(min-width: 768px) 200px, 112px" className={styles.art} />
              <div className={styles.body}>
                <h3 className={styles.name}>{service.name}</h3>
                <p className={styles.text}>{SERVICE_PAGES[slug].opening}</p>
                <p className={styles.from}>
                  <strong>From {standardPrice(pkg)}</strong>
                  <span>{pkg.name}</span>
                </p>
                <SiteLinkArrow href={service.href} className="mt-2 min-h-[44px]">{service.linkLabel}</SiteLinkArrow>
              </div>
              <details className={styles.covers}>
                <summary>What it covers</summary>
                <p>{service.definition}</p>
                <h4>Problems it addresses</h4>
                <ul className={shared.ticks}>{service.problems.map((item) => <li key={item}>{item}</li>)}</ul>
                <h4>Core work</h4>
                <ul className={shared.ticks}>{service.coreWork.map((item) => <li key={item}>{item}</li>)}</ul>
                <h4>Connects with</h4>
                <p>{service.adjacent.map((other) => CAPABILITY_ENTITIES[other].name).join(', ')}</p>
              </details>
            </div>
          ),
        }
      })}
    />
  )
}
