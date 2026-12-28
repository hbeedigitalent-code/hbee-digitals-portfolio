import Image from 'next/image'
import { cn } from '@/lib/cn'
import { SiteJourney } from '../motion/SiteJourney'
import surface from '../module/hbee-surface.module.css'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, MODULE_IMAGE, type CapabilitySlug } from '../services/capability-entities'
import { CAPABILITY_GROUPS } from './home-content'
import styles from './home-journeys.module.css'

/**
 * 07 — Capabilities. The six capabilities in their three groups (Foundation · Activation · Growth), each with its own Hbee
 * module. The first card of a group is wide and opens it; the second is tall and narrow. Surfaces follow the group: outlined,
 * Mist, then Royal Blue for the one stronger brand moment. On a desktop screen the two cards of each group pass one another:
 * the first row moves left while the second moves right.
 */
const SURFACE = [surface.base, surface.soft, surface.blue] as const

export function HomeCapabilities() {
  const cards = CAPABILITY_GROUPS.flatMap((group, g) => group.capabilities.map((cap, c) => ({ group, g, cap, lead: c === 0 })))
  return (
    <SiteJourney
      tone="white"
      titleId="home-capabilities-title"
      rows={2}
      introWidth={21}
      intro={
        <>
          <SiteEyebrow>Capabilities</SiteEyebrow>
          <SiteDisplayHeading id="home-capabilities-title" size="h2" className="mt-5">What we bring together.</SiteDisplayHeading>
          <SiteLede className="mt-5">Six capabilities, organized around what a business needs to grow: a foundation, activation and growth.</SiteLede>
          <SiteLinkArrow href="/services" className="mt-4 min-h-[44px]">Explore services</SiteLinkArrow>
        </>
      }
      panels={cards.map(({ group, g, cap, lead }) => ({
        key: cap.slug,
        width: lead ? 30 : 21,
        align: lead ? 'center' : g % 2 ? 'start' : 'end',
        content: (
          <div data-lead={lead ? '' : undefined} className={cn(surface.surface, surface.interactive, SURFACE[g], styles.capability)}>
            <Image src={MODULE_IMAGE[CAPABILITY_ENTITIES[cap.slug as CapabilitySlug].module]} alt="" width={360} height={360} sizes="(min-width: 768px) 210px, 130px" className={styles.capabilityArt} />
            <div>
              <p className={styles.group}>{group.name}</p>
              {lead && <p className={styles.groupLine}>{group.summary}</p>}
              <h3 className={styles.capabilityName}>
                <SiteLinkArrow href={`/services/${cap.slug}`} className="min-h-[44px]">{cap.name}</SiteLinkArrow>
              </h3>
              <p className={styles.capabilityText}>{cap.purpose}</p>
              <ul className={styles.deliverables}>
                {cap.deliverables.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
        ),
      }))}
    />
  )
}
