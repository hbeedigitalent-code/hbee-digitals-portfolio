import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { roundedPath, waypointShares, type Pt } from '../module/route-geometry'
import { PROCESS_STAGES } from './how-we-work-content'
import { StageModule } from './StageModule'
import styles from './how-we-work.module.css'

/**
 * PROCESS SYSTEM — the How We Work hero visual.
 *
 * The five stages as the 3D brand modules, read like text: 01, 02, 03 on the first row, 04 and 05 on the second. One channel
 * joins them in order and a dashed return line runs from Optimize to Assess (what is learned feeds the next assessment).
 * Phones read 01 02 / 03 04 / 05, without the return line.
 *
 * Motion (CSS only, once, only when motion is allowed): the modules settle, the channel appears and the orange Signal travels
 * from 01 to 05, each module lifting a little as it passes. Reduced motion: the final state.
 */

interface Layout {
  viewBox: readonly [number, number]
  boxes: readonly { x: number; y: number; w: number }[]
  /** Waypoints; the Signal reaches stage i at waypoint `hits[i]`. */
  route: readonly Pt[]
  hits: readonly number[]
  nodes: readonly Pt[]
  ret?: readonly Pt[]
}

const WIDE: Layout = {
  viewBox: [100, 80],
  boxes: [{ x: 0, y: 6, w: 30 }, { x: 35, y: 6, w: 30 }, { x: 70, y: 6, w: 30 }, { x: 16, y: 45, w: 34 }, { x: 58, y: 45, w: 34 }],
  route: [[15, 21], [50, 21], [85, 21], [85, 40], [8, 40], [8, 62], [33, 62], [75, 62]],
  hits: [0, 1, 2, 6, 7],
  nodes: [[32.5, 21], [67.5, 21], [46.5, 40], [54, 62]],
  ret: [[90, 62], [97, 62], [97, 2.4], [15, 2.4], [15, 7]],
}
const PHONE: Layout = {
  viewBox: [100, 142],
  boxes: [{ x: 2, y: 1, w: 43 }, { x: 55, y: 1, w: 43 }, { x: 2, y: 49, w: 43 }, { x: 55, y: 49, w: 43 }, { x: 27, y: 96, w: 46 }],
  route: [[23.5, 22], [76.5, 22], [76.5, 46.2], [23.5, 46.2], [23.5, 70], [76.5, 70], [76.5, 94], [50, 94], [50, 118]],
  hits: [0, 1, 4, 5, 8],
  nodes: [[50, 22], [50, 46.2], [50, 70], [63, 94]],
}

/* The Signal leaves 01 at SIGNAL_START and reaches 05 SIGNAL_MS later. */
const SIGNAL_START = 900
const SIGNAL_MS = 2600
const hitTimes = (layout: Layout) => {
  const shares = waypointShares(layout.route)
  return layout.hits.map((h) => Math.round(SIGNAL_START + shares[h] * SIGNAL_MS))
}
const HITS = { wide: hitTimes(WIDE), phone: hitTimes(PHONE) }

function slotStyle(i: number): CSSProperties {
  const w = WIDE.boxes[i]
  const p = PHONE.boxes[i]
  return {
    '--dx': `${w.x}%`, '--dy': `${(w.y / WIDE.viewBox[1]) * 100}%`, '--dw': `${w.w}%`,
    '--mx': `${p.x}%`, '--my': `${(p.y / PHONE.viewBox[1]) * 100}%`, '--mw': `${p.w}%`,
    '--hit-d': `${HITS.wide[i]}ms`, '--hit-m': `${HITS.phone[i]}ms`, '--hb-motion-index': i,
  } as CSSProperties
}

function Route({ layout, className }: { layout: Layout; className: string }) {
  const d = roundedPath(layout.route)
  const ret = layout.ret && roundedPath(layout.ret, 1.8)
  return (
    <svg viewBox={`0 0 ${layout.viewBox[0]} ${layout.viewBox[1]}`} aria-hidden="true" focusable="false" className={cn(styles.route, className)}>
      <path className={styles.routeBase} d={d} fill="none" />
      {ret && <path className={styles.routeReturn} d={ret} pathLength={1} fill="none" />}
      <path className={styles.routeSignal} d={d} pathLength={1} fill="none" />
      {layout.nodes.map(([x, y]) => <circle key={`${x}-${y}`} className={styles.routeNode} cx={x} cy={y} r={0.95} />)}
    </svg>
  )
}

export function ProcessSystem({ className }: { className?: string }) {
  return (
    <figure className={cn(styles.system3d, className)} style={{ '--signal-start': `${SIGNAL_START}ms`, '--signal-ms': `${SIGNAL_MS}ms` } as CSSProperties}>
      <figcaption className="sr-only">
        The Hbee Growth System: five connected stages — Assess, Prioritize, Build, Activate and Optimize — with what is learned at Optimize feeding the next
        assessment.
      </figcaption>
      <div className={styles.systemStage}>
        <Route layout={WIDE} className={styles.routeWide} />
        <Route layout={PHONE} className={styles.routePhone} />
        <ol>
          {PROCESS_STAGES.map((stage, i) => (
            <li key={stage.name} className={styles.stageSlot} style={slotStyle(i)}>
              <StageModule number={i + 1} name={stage.name} signal={stage.id === 'optimize'} sizes="(min-width: 1024px) 200px, (min-width: 640px) 220px, 46vw" priority />
            </li>
          ))}
        </ol>
      </div>
    </figure>
  )
}
