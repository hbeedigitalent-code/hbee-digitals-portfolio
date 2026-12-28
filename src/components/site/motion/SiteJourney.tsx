'use client'

import { useCallback, useEffect, useRef, type CSSProperties, type FocusEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { SiteSection, type SiteTone } from '../primitives/SiteSection'
import { SiteScene } from './SiteScene'
import styles from './site-journey.module.css'

export interface JourneyPanel {
  key: string
  /** In-page anchor on the panel. A link to it brings the panel into view, pinned or not. */
  id?: string
  /** Short name in the progress row. */
  label: string
  /** Panel width in rem while the section is pinned on a tablet or desktop. */
  width: number
  /** Where the panel sits in the pinned view, so the row steps up and down. */
  align?: 'start' | 'center' | 'end'
  content: ReactNode
}

interface SiteJourneyProps {
  id?: string
  tone?: SiteTone
  titleId: string
  /** Heading block. It is the first thing in the row and leaves as the panels arrive. */
  intro?: ReactNode
  introWidth?: number
  panels: JourneyPanel[]
  /** `ol` when the order means something. */
  as?: 'ol' | 'ul'
  /** Phones: a natural swipe row (default), or the same pinned sequence when it is the main content of its page (needs `intro`). */
  phone?: 'swipe' | 'pin'
  /** A line that runs behind the panels and carries the orange Signal. */
  rail?: boolean
  /** What "Skip" leaves out, for screen readers: "Skip the five stages". */
  skip: string
  /** Follows the section in normal flow, below the panels. */
  after?: ReactNode
  className?: string
}

/** Share of the pinned scroll that holds still at each end. Matches --hold in site-journey.module.css. */
const HOLD = 0.05

/**
 * A section that tells its story sideways: it sticks to the screen, normal vertical scrolling moves its panels across, and
 * the page carries on when the last one is in view.
 *
 * Nothing intercepts the wheel, touch or keys. The section is simply taller than the screen with a `position: sticky` view
 * inside, and the shared scroll controller writes how far through it the page is (--hb-p). All movement is one CSS transform.
 *
 * It is pinned only when motion is allowed, scripts are running and the window is tall enough. Otherwise the same panels are
 * a normal grid (or a swipe row on phones), so no content depends on this component.
 */
export function SiteJourney({ id, tone = 'cloud', titleId, intro, introWidth = 25, panels, as: List = 'ul', phone = 'swipe', rail, skip, after, className }: SiteJourneyProps) {
  const root = useRef<HTMLDivElement | null>(null)

  /** Scrolls the page to where this panel is centred. True when the section is pinned. */
  const bringIntoView = useCallback((panel: HTMLElement): boolean => {
    const pane = root.current?.querySelector<HTMLElement>('[data-journey-pane]')
    const view = root.current?.querySelector<HTMLElement>('[data-journey-view]')
    const track = root.current?.querySelector<HTMLElement>('[data-journey-track]')
    const scene = pane?.parentElement
    if (!pane || !view || !track || !scene || getComputedStyle(pane).position !== 'sticky') return false
    const box = panel.getBoundingClientRect()
    const centre = box.left - track.getBoundingClientRect().left + box.width / 2
    const distance = track.offsetWidth - view.offsetWidth
    const share = distance > 0 ? Math.min(Math.max((centre - view.offsetWidth / 2) / distance, 0), 1) : 0
    const progress = HOLD + share * (1 - 2 * HOLD)
    window.scrollTo({ top: scene.getBoundingClientRect().top + window.scrollY + progress * (scene.offsetHeight - window.innerHeight), behavior: 'instant' })
    return true
  }, [])

  /* Keyboard: tabbing to a link in a panel that is off screen moves the page to that panel. A mouse click never does. */
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const panel = event.target.closest<HTMLElement>('[data-journey-panel]')
    if (panel && event.target.matches(':focus-visible')) bringIntoView(panel)
  }

  /* Links to a panel (/how-we-work#build), from another page or this one.
     The browser jumps to the panel's vertical position and repeats that jump while the page settles, but a pinned panel moves
     as the page scrolls. So the position is checked for a moment, and the visitor's first input ends it. */
  useEffect(() => {
    const INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    let timer = 0
    let moved = false
    const open = (hash: string) => {
      const target = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
      if (!target?.hasAttribute('data-journey-panel') || !root.current?.contains(target)) return
      window.clearInterval(timer)
      moved = false
      let checks = 0
      let settled = -1
      timer = window.setInterval(() => {
        if (moved || ++checks > 15) return window.clearInterval(timer)
        if (Math.abs(window.scrollY - settled) < 2) return
        if (!bringIntoView(target)) {
          target.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
          return window.clearInterval(timer)
        }
        settled = window.scrollY
      }, 100)
    }
    const onInput = () => { moved = true }
    const onHash = () => open(window.location.hash)
    const onLoad = () => { if (!moved) onHash() }
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      if (link?.hash && link.pathname === window.location.pathname) open(link.hash)
    }
    for (const type of INPUT) window.addEventListener(type, onInput, { passive: true })
    onHash()
    if (document.readyState !== 'complete') window.addEventListener('load', onLoad, { once: true })
    window.addEventListener('hashchange', onHash)
    document.addEventListener('click', onClick)
    return () => {
      window.clearInterval(timer)
      for (const type of INPUT) window.removeEventListener(type, onInput)
      window.removeEventListener('load', onLoad)
      window.removeEventListener('hashchange', onHash)
      document.removeEventListener('click', onClick)
    }
  }, [bringIntoView])

  const end = `${titleId}-end`
  const size = {
    '--n': panels.length,
    '--sum': panels.reduce((sum, panel) => sum + panel.width, intro ? introWidth : 0),
    '--lead': intro ? introWidth : 0,
    '--gaps': panels.length - (intro ? 0 : 1),
  } as CSSProperties

  return (
    <SiteSection id={id} tone={tone} spacing="none" contained={false} aria-labelledby={titleId} className={className}>
      <div ref={root} className={styles.journey} data-phone={phone} style={size}>
        <SiteScene anchor="pin" className={styles.scene}>
          <div className={styles.pane} data-journey-pane="">
            <a href={`#${end}`} className={styles.skip}>
              Skip<span className="sr-only"> {skip}</span>
            </a>
            <div className={styles.view} data-journey-view="">
              <div className={styles.track} data-journey-track="">
                {rail && (
                  <span aria-hidden="true" className={styles.rail}>
                    <span className={styles.signal} />
                  </span>
                )}
                {intro && <div className={styles.intro} style={{ '--w': introWidth } as CSSProperties}>{intro}</div>}
                <List className={styles.panels} onFocus={onFocus}>
                  {panels.map((panel, i) => (
                    <li
                      id={panel.id}
                      key={panel.key}
                      data-journey-panel=""
                      data-align={panel.align ?? 'center'}
                      style={{ '--i': i, '--w': panel.width } as CSSProperties}
                      className={styles.panel}
                    >
                      {panel.content}
                    </li>
                  ))}
                </List>
              </div>
            </div>
            <div aria-hidden="true" className={styles.progress}>
              <span className={styles.bar} />
              <span className={styles.names}>
                {panels.map((panel, i) => <span key={panel.key} style={{ '--i': i } as CSSProperties}>{panel.label}</span>)}
              </span>
            </div>
          </div>
        </SiteScene>
        <span id={end} tabIndex={-1} className={styles.end} />
        {after && <div className={cn('hb-container', styles.after)}>{after}</div>}
      </div>
    </SiteSection>
  )
}
