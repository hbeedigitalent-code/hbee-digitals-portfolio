import type { CSSProperties } from 'react'
import Image from 'next/image'
import { Layers } from 'lucide-react'
import { cn } from '@/lib/cn'
import { HbeeRender } from '../module/HbeeRender'
import { MODULE_IMAGE, type ModuleName } from '../services/capability-entities'
import styles from './work.module.css'

/**
 * WORK SYSTEM — the Work hero visual, in the homepage hero's own language: the same 3D renders, camera, light and thin
 * connected lines with round nodes. One piece of work in front, four of the six disciplines behind it.
 *
 * The labels are CONCEPTUAL visual language (how Hbee work is connected), not project evidence — no client names, results
 * or metrics appear here.
 *
 * Motion (CSS only, once, gated on data-motion-ready): the modules settle and the lines appear. Reduced motion: final state.
 * Stage 100 × 90 at every width.
 */
const DISCIPLINES: { label: ModuleName; px: readonly [number, number]; x: number; y: number; w: number }[] = [
  { label: 'Brand', px: [999, 1014], x: 2, y: 0, w: 31 },
  { label: 'Experience', px: [917, 915], x: 68, y: 0, w: 31 },
  { label: 'Technology', px: [1035, 1020], x: 1, y: 58, w: 32 },
  { label: 'Creative', px: [958, 951], x: 67, y: 58, w: 32 },
]
const CENTRAL = { x: 27, y: 21, w: 46 }

/* Drawn behind the modules, so only the runs between them show. */
const LINKS = ['M18 16H82', 'M50 16V44', 'M18 16V72', 'M82 16V72', 'M18 76H82']
const NODES: readonly (readonly [number, number])[] = [[50, 16], [18, 44], [82, 44], [50, 76]]

const place = ({ x, y, w }: { x: number; y: number; w: number }, i: number) => ({ left: `${x}%`, top: `${(y / 90) * 100}%`, width: `${w}%`, '--hb-motion-index': i }) as CSSProperties

export function WorkSystem({ className }: { className?: string }) {
  return (
    <figure className={cn(styles.system, className)}>
      <figcaption className="sr-only">
        Hbee work, connected: four representative modules, Brand, Experience, Technology and Creative, brought together around one piece of work. Hbee’s full system has six modules.
      </figcaption>
      <div className={styles.systemStage}>
        <svg viewBox="0 0 100 90" aria-hidden="true" focusable="false" className={styles.systemLinks}>
          {LINKS.map((d) => <path key={d} d={d} />)}
          {NODES.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.1} />)}
        </svg>
        <ul>
          {DISCIPLINES.map((d, i) => (
            <li key={d.label} className={styles.systemModule} style={place(d, i + 1)}>
              <Image src={MODULE_IMAGE[d.label]} alt={d.label} width={d.px[0]} height={d.px[1]} sizes="(min-width: 1024px) 190px, 32vw" className={styles.systemArt} />
            </li>
          ))}
          <li className={styles.systemModule} style={place(CENTRAL, 0)}>
            <HbeeRender label="Connected Work" icon={<Layers />} signal priority sizes="(min-width: 1024px) 280px, 48vw" />
          </li>
        </ul>
      </div>
    </figure>
  )
}
