import { cn } from '@/lib/cn'
import { SiteJourney } from '../motion/SiteJourney'
import surface from '../module/hbee-surface.module.css'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { STAGES } from './home-content'
import styles from './home-journeys.module.css'

/** Each stage has its own size, surface and height in the row, so the five read as a path and not as a set of equal cards. */
const LOOK = [
  { width: 19, align: 'start', tone: surface.base },
  { width: 22, align: 'end', tone: surface.soft },
  { width: 25, align: 'center', tone: surface.blue },
  { width: 21, align: 'start', tone: surface.soft },
  { width: 19, align: 'end', tone: surface.base },
] as const

/**
 * 06 — Hbee Growth System. The five stages on one rail: the page scrolls down, the rail runs from Assess to Optimize and the
 * orange Signal travels with it. Phones swipe through the same cards.
 */
export function HomeGrowthSystem() {
  return (
    <SiteJourney
      tone="cloud"
      titleId="home-system-title"
      as="ol"
      rail
      skip="the five stages"
      intro={
        <>
          <SiteEyebrow signal>The Hbee Growth System</SiteEyebrow>
          <SiteDisplayHeading id="home-system-title" size="h2" className="mt-5">
            We start with the business. <span className="text-hb-blue">Not the service.</span>
          </SiteDisplayHeading>
          <SiteLede className="mt-5">
            Before recommending a website rebuild, a campaign, a creative system or any other deliverable, Hbee first
            identifies what deserves attention.
          </SiteLede>
          <SiteLinkArrow href="/how-we-work" className="mt-4 min-h-[44px]">
            How we work
          </SiteLinkArrow>
        </>
      }
      panels={STAGES.map((stage, i) => ({
        key: stage.name,
        label: stage.name,
        width: LOOK[i].width,
        align: LOOK[i].align,
        content: (
          <div className={cn(surface.surface, LOOK[i].tone, styles.stage)}>
            <span aria-hidden="true" className={styles.stageGhost}>{i + 1}</span>
            <span aria-hidden="true" className={styles.stageNumber}>{String(i + 1).padStart(2, '0')}</span>
            <h3 className={styles.stageName}>
              <span className="sr-only">Stage {i + 1}: </span>
              {stage.name}
            </h3>
            <p className={styles.stageText}>{stage.text}</p>
            {i < STAGES.length - 1 && <p className={styles.stageNext}>Next: {STAGES[i + 1].name}</p>}
          </div>
        ),
      }))}
    />
  )
}
