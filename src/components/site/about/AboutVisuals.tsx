import type { CSSProperties, ReactNode } from 'react'
import Image from 'next/image'
import { BarChart3, Boxes, Users } from 'lucide-react'
import { cn } from '@/lib/cn'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { HbeeRender } from '../module/HbeeRender'
import { SiteImage } from '../primitives/SiteImage'
import { MODULE_IMAGE } from '../services/capability-entities'
import { ABOUT_HERO, HERO_MODULES, type ModuleConcept } from './about-content'
import styles from './about.module.css'

const ICON = { 'aria-hidden': true, focusable: false } as const

/* ═════════════════════════════════════════════════════════════════
   HERO — PEOPLE SYSTEM
   People are the primary focus: three layered photo frames carry REAL team
   portraits from the CMS (never stock or generated faces). A frame without
   a real photo shows a restrained branded plane instead — it never pretends
   to be a person. Four 3D brand modules (the homepage renders) and thin
   paths add the Hbee system language around them.

   Coordinates: desktop stage 100 × 84, phones (container ≤ 400px) 100 × 100.
   A module is about as tall as it is wide; path endpoints meet module edges.
   Motion (CSS, gated on data-motion-ready, plays once on load):
   REVEAL main photo → SHIFT supporting frames → ASSEMBLE modules →
   CONNECT paths → one orange SIGNAL → SETTLE. Reduced motion: final state.
   ═════════════════════════════════════════════════════════════════ */

export interface HeroPhoto {
  src: string
  alt: string
}

interface Box {
  x: number
  y: number
  w: number
  h?: number
}
type Placed = { d: Box; m: Box }

const FRAMES: Placed[] = [
  { d: { x: 12, y: 13, w: 52, h: 45 }, m: { x: 8, y: 14, w: 58, h: 48 } },
  { d: { x: 70, y: 4, w: 22, h: 27 }, m: { x: 62, y: 4, w: 30, h: 30 } },
  { d: { x: 58, y: 36, w: 20, h: 24 }, m: { x: 52, y: 42, w: 22, h: 26 } },
]

const MODULE_SLOTS: Record<ModuleConcept, Placed> = {
  people: { d: { x: 0, y: 44, w: 24 }, m: { x: 0, y: 55, w: 31 } },
  strategy: { d: { x: 48, y: -1, w: 20 }, m: { x: 35, y: -2, w: 26 } },
  systems: { d: { x: 79, y: 32, w: 20 }, m: { x: 73, y: 36, w: 27 } },
  impact: { d: { x: 43, y: 62, w: 20 }, m: { x: 42, y: 73, w: 26 } },
}

/** Growth is one of the six original modules, so it is its own render; the other three carry their name on the same render. */
const MODULE_ICONS: Record<Exclude<ModuleConcept, 'impact'>, ReactNode> = {
  people: <Users {...ICON} />,
  strategy: <BarChart3 {...ICON} />,
  systems: <Boxes {...ICON} />,
}
const MODULE_SIZES = '(min-width: 1024px) 160px, 28vw'

/* Paths run through the gaps (people → impact, impact → systems, strategy → frame, frame → systems). */
const PATHS = { d: ['M23 57H33V72H44', 'M67 8H70', 'M92 20H94V33'], m: ['M29 71H36V86H43', 'M60 9H62', 'M92 20H95V38'] }
const SIGNAL = { d: 'M61 72H89V50', m: 'M66 86H86V61' }

function placeStyle({ d, m }: Placed, i: number) {
  return {
    '--dx': d.x,
    '--dy': d.y,
    '--dw': d.w,
    '--dh': d.h ?? d.w * 0.86,
    '--mx': m.x,
    '--my': m.y,
    '--mw': m.w,
    '--mh': m.h ?? m.w * 0.86,
    '--hb-motion-index': i,
  } as CSSProperties
}

function RouteSet({ paths, signal, viewBox, className }: { paths: string[]; signal: string; viewBox: string; className: string }) {
  return (
    <svg viewBox={viewBox} aria-hidden="true" focusable="false" className={cn(styles.heroPaths, className)}>
      {paths.concat(signal).map((d) => (
        <path key={d} className={styles.heroPath} d={d} pathLength={1} fill="none" />
      ))}
      <path className={styles.heroSignal} d={signal} pathLength={1} fill="none" />
    </svg>
  )
}

export function AboutPeopleSystem({ photos, className }: { photos: HeroPhoto[]; className?: string }) {
  return (
    <figure className={cn(styles.people, className)}>
      <figcaption className="sr-only">
        {photos.length
          ? `Members of the Hbee Digitals team, connected by the Hbee system: people, strategy, systems and growth.`
          : 'The Hbee system: people, strategy, systems and growth, connected.'}
      </figcaption>
      <div className={styles.peopleStage}>
        {FRAMES.map((frame, i) => {
          const photo = photos[i]
          return (
            <div key={i} className={cn(styles.frame, i === 0 ? styles.frameMain : styles.frameSide)} style={placeStyle(frame, i)} data-frame={i}>
              {photo ? (
                <SiteImage
                  src={photo.src}
                  alt={photo.alt}
                  sizes={i === 0 ? '(min-width: 1024px) 30vw, 60vw' : '(min-width: 1024px) 13vw, 30vw'}
                  priority={i === 0}
                  className={styles.framePhoto}
                />
              ) : (
                <span aria-hidden="true" className={styles.framePlane}>
                  <HbeeModuleGlyph signal="none" className={styles.framePlaneGlyph} />
                </span>
              )}
            </div>
          )
        })}

        <RouteSet paths={PATHS.d} signal={SIGNAL.d} viewBox="0 0 100 84" className={styles.heroPathsDesktop} />
        <RouteSet paths={PATHS.m} signal={SIGNAL.m} viewBox="0 0 100 100" className={styles.heroPathsMobile} />
        <span aria-hidden="true" className={styles.heroNode} />

        <ul className={styles.heroModules}>
          {HERO_MODULES.map((mod, i) => {
            const slot = MODULE_SLOTS[mod.key]
            return (
              <li key={mod.key} className={styles.heroSlot} style={placeStyle(slot, i)}>
                {mod.key === 'impact' ? (
                  <Image src={MODULE_IMAGE.Growth} alt={mod.label} width={512} height={500} sizes={MODULE_SIZES} className={styles.heroModuleArt} />
                ) : (
                  <HbeeRender label={mod.label} icon={MODULE_ICONS[mod.key]} sizes={MODULE_SIZES} />
                )}
              </li>
            )
          })}
        </ul>

        <p aria-hidden="true" className={styles.heroCaption}>
          {ABOUT_HERO.caption.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
      </div>
    </figure>
  )
}
