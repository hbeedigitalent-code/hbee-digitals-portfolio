import type { CSSProperties } from 'react'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow } from '../primitives/SiteTypography'
import { REACH } from './about-content'
import { AFRICA_PATH, NIGERIA_PATH, REACH_VIEW, WEST_AFRICA_PATH } from './reach-map'
import { ReachStage } from './ReachStage'
import styles from './reach.module.css'

/**
 * REACH — where Hbee is, and that it works across borders.
 *
 * Order: Africa → West Africa → Nigeria → Abuja, the home base, then the view opens and curved lines leave Abuja for six
 * broad regions. The markers are region centres. They are not offices, clients or projects, and the note says so. All seven
 * continents are drawn; Antarctica is geography only, so it has a quiet name and no marker or line.
 *
 * Everything on the map is also text on the page, so the drawing itself is hidden from assistive technology. The whole zoom
 * is one CSS scale around Abuja, which therefore never moves. Reduced motion, no JavaScript, slow start: the finished map.
 */
const ABUJA = [520.7, 213] as const
const ANTARCTICA = [640, 482] as const
/** Region centre, and how far its line bends as it leaves Abuja (positive: clockwise on screen). Each line keeps clear of the other markers. */
const REGIONS: { name: string; at: readonly [number, number]; bend: number; label: 'above' | 'below' | 'start' }[] = [
  { name: 'Europe', at: [536.5, 81.4], bend: -1, label: 'above' },
  { name: 'Middle East', at: [624, 161.6], bend: -1, label: 'below' },
  { name: 'Asia', at: [773.9, 135.7], bend: -1, label: 'above' },
  { name: 'North America', at: [250, 109.9], bend: 1, label: 'start' },
  { name: 'South America', at: [339.6, 274.2], bend: -1.4, label: 'below' },
  { name: 'Oceania', at: [861.3, 322.6], bend: 0.55, label: 'above' },
]

const pct = (value: number, of: number) => `${((value / of) * 100).toFixed(2)}%`
const at = ([x, y]: readonly [number, number], i = 0) => ({ left: pct(x, REACH_VIEW.width), top: pct(y, REACH_VIEW.height), '--i': i }) as CSSProperties

/** Leaves Abuja steeply and arrives almost straight: one arm of a spiral. */
function arm([x, y]: readonly [number, number], bend: number) {
  const [ax, ay] = ABUJA
  const angle = Math.atan2(y - ay, x - ax)
  const length = Math.hypot(x - ax, y - ay)
  const point = (px: number, py: number, turn: number, reach: number) => `${(px + Math.cos(angle + turn) * length * reach).toFixed(1)} ${(py + Math.sin(angle + turn) * length * reach).toFixed(1)}`
  return `M${ax} ${ay}C${point(ax, ay, 1.15 * bend, 0.42)} ${point(x, y, Math.PI - 0.6 * bend, 0.42)} ${x} ${y}`
}

export function AboutReach() {
  const view = `0 0 ${REACH_VIEW.width} ${REACH_VIEW.height}`
  return (
    <SiteSection id="reach" tone="night" spacing="compact" aria-labelledby="about-reach-title" className="overflow-hidden">
      <SiteGrid className="items-end gap-y-6">
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <SiteReveal motion="none">
            <SiteEyebrow motionIndex={0} signal>{REACH.eyebrow}</SiteEyebrow>
          </SiteReveal>
          <SiteReveal index={1}>
            <SiteDisplayHeading id="about-reach-title" size="h2" className="mt-6">
              {REACH.headline[0]} <span className="block text-hb-electric">{REACH.headline[1]}</span>
            </SiteDisplayHeading>
          </SiteReveal>
        </div>
        <SiteReveal motion="soft" index={2} className="col-span-4 md:col-span-8 lg:col-span-5">
          <p className="max-w-[34rem] text-[1.0625rem] leading-relaxed text-hb-fg-body">{REACH.copy}</p>
        </SiteReveal>
      </SiteGrid>

      <ReachStage className={styles.stage}>
        <ol className={styles.trail} aria-label={REACH.trailLabel}>
          {REACH.trail.map((place, i) => <li key={place} style={{ '--i': i } as CSSProperties}>{place}</li>)}
        </ol>

        <div aria-hidden="true" className={styles.frame}>
          <div className={styles.world}>
            <div className={styles.zoom}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a static vector: next/image would add nothing */}
              <img src="/brand/reach/world.svg" alt="" width={REACH_VIEW.width} height={REACH_VIEW.height} loading="lazy" decoding="sync" className={styles.layer} />
              <svg viewBox={view} focusable="false" className={styles.layer}>
                <path className={styles.africa} d={AFRICA_PATH} />
                <path className={styles.westAfrica} d={WEST_AFRICA_PATH} />
                <path className={styles.nigeria} d={NIGERIA_PATH} />
              </svg>
            </div>
            <svg viewBox={view} focusable="false" className={styles.layer}>
              {REGIONS.map((region, i) => {
                const d = arm(region.at, region.bend)
                return (
                  <g key={region.name} style={{ '--i': i } as CSSProperties}>
                    <path className={styles.line} d={d} pathLength={1} />
                    <path className={styles.traveller} d={d} pathLength={1} />
                  </g>
                )
              })}
            </svg>
            <span className={styles.context} style={at(ANTARCTICA)}>Antarctica</span>
            {REGIONS.map((region, i) => (
              <span key={region.name} className={styles.region} data-label={region.label} style={at(region.at, i)}>
                <span className={styles.dot} />
                <span className={styles.name}>{region.name}</span>
              </span>
            ))}
            <span className={styles.home} style={at(ABUJA)}>
              <span className={styles.homeDot} />
              <span className={styles.homeName}><strong>Abuja</strong>, home base</span>
            </span>
          </div>
        </div>

        <p className={styles.statement}>{REACH.statement}</p>
        <p className={styles.note}>{REACH.note}</p>
      </ReachStage>
    </SiteSection>
  )
}
