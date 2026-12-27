import Image from 'next/image'
import { cn } from '@/lib/cn'
import { servicePackage, standardPrice } from '@/lib/pricing/packages'
import { SERVICE_PAGES } from '../capability/service-page-content'
import { SiteReveal } from '../motion/SiteReveal'
import surface from '../module/hbee-surface.module.css'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, MODULE_IMAGE, type CapabilitySlug } from './capability-entities'
import { SERVICE_CARDS } from './services-content'
import shared from '../growth-support/growth-support.module.css'
import styles from './service-page.module.css'

/** Problem first: the order of the picker above, then the two services it does not list. */
const ORDER: CapabilitySlug[] = ['commerce-experience', 'discovery-traffic', 'digital-systems', 'creative-ugc', 'retention-growth', 'brand-positioning']

/**
 * 3. Six services: what each one does, its starting price (the matching package, from lib/pricing/packages.ts) and its page.
 * The fuller description opens inside the card. The `/services#capabilities` and `/services#<slug>` anchors are unchanged.
 */
export function ServicesCapabilitySystem() {
  return (
    <SiteSection id="capabilities" tone="white" aria-labelledby="services-system-title" className={shared.anchored}>
      <SiteDisplayHeading id="services-system-title">{SERVICE_CARDS.headline}</SiteDisplayHeading>
      <SiteLede className="mt-4">{SERVICE_CARDS.text}</SiteLede>
      <ul className={styles.services}>
        {ORDER.map((slug) => {
          const service = CAPABILITY_ENTITIES[slug]
          const pkg = servicePackage(slug)
          return (
            <SiteReveal as="li" motion="card" key={slug} id={slug} className={shared.anchored}>
              <div className={cn(surface.surface, surface.base, styles.service)}>
                <Image src={MODULE_IMAGE[service.module]} alt="" width={144} height={144} sizes="72px" className={styles.serviceArt} />
                <h3 className={styles.serviceName}>{service.name}</h3>
                <p className={styles.serviceText}>{SERVICE_PAGES[slug].opening}</p>
                <p className={styles.from}>
                  <strong>From {standardPrice(pkg)}</strong>
                  <span>{pkg.name}</span>
                </p>
                <SiteLinkArrow href={service.href} className={styles.serviceLink}>{service.linkLabel}</SiteLinkArrow>
                <details className={cn(styles.more, styles.covers)}>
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
            </SiteReveal>
          )
        })}
      </ul>
    </SiteSection>
  )
}
