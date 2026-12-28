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
  /**
   * Two rows on a desktop screen, driven by the same scroll: the first moves right to left, the second left to right. Panels
   * keep their reading order (1 over 2, 3 over 4…). Tablets and phones use one row.
   */
  rows?: 2
  /** A line that joins the panels. It belongs to the row and moves with it. */
  rail?: boolean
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
 * It is pinned only when motion is allowed, scripts are running and the window is tall enough. When the page starts slowly it
 * is a grid at first, and pins later if the visitor has not reached it yet. Otherwise the same panels are a normal grid, one
 * under another on a phone, so no content depends on this component and nobody has to swipe sideways.
 */
export function SiteJourney({ id, tone = 'cloud', titleId, intro, introWidth = 25, panels, as: List = 'ul', rows, rail, after, className }: SiteJourneyProps) {
  const root = useRef<HTMLDivElement | null>(null)

  /* A slow start. The page shows everything after three seconds without scripts (SiteMotionScript), and opening a page from
     another one never runs that gate. Either way the section is a grid by the time this runs. It becomes the sideways
     sequence only while it is wholly below the screen, so nothing the visitor can see ever moves. */
  useEffect(() => {
    const node = root.current
    const surface = node?.closest('[data-surface-root]')
    if (!node || !surface || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let view: IntersectionObserver | null = null
    const start = () => {
      if (view || surface.hasAttribute('data-motion-ready')) return
      gate.disconnect()
      view = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting || entry.boundingClientRect.top <= 0) return
        node.setAttribute('data-late', '')
        view?.disconnect()
      })
      view.observe(node)
    }
    const gate = new MutationObserver(start)
    gate.observe(surface, { attributes: true, attributeFilter: ['data-motion-ready'] })
    start()
    return () => { gate.disconnect(); view?.disconnect() }
  }, [])

  /* Pictures. A browser does not load ahead for a picture that waits beside a clipped row, so a panel could arrive empty.
     One screen before the section, its pictures are asked for together. */
  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      near.disconnect()
      for (const image of node.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')) image.loading = 'eager'
    }, { rootMargin: '100% 0px' })
    near.observe(node)
    return () => near.disconnect()
  }, [])

  /** Scrolls the page to where this panel is centred. True when the section is pinned. */
  const bringIntoView = useCallback((panel: HTMLElement): boolean => {
    const list = panel.parentElement
    const pane = root.current?.querySelector<HTMLElement>('[data-journey-pane]')
    const view = root.current?.querySelector<HTMLElement>('[data-journey-view]')
    const track = root.current?.querySelector<HTMLElement>('[data-journey-track]')
    const scene = pane?.parentElement
    if (!list || !pane || !view || !track || !scene || getComputedStyle(pane).position !== 'sticky') return false
    const clamp = (value: number) => Math.min(Math.max(value, 0), 1)
    let share: number
    if (getComputedStyle(list).display === 'grid') {
      // Two rows: the same distance for both, travelled in opposite directions.
      const last = list.lastElementChild as HTMLElement
      const distance = last.offsetLeft + last.offsetWidth + parseFloat(getComputedStyle(track).paddingLeft) - list.offsetWidth
      const along = distance > 0 ? clamp((panel.offsetLeft + panel.offsetWidth / 2 - list.offsetWidth / 2) / distance) : 0
      share = Array.prototype.indexOf.call(list.children, panel) % 2 ? 1 - along : along
    } else {
      const box = panel.getBoundingClientRect()
      const centre = box.left - track.getBoundingClientRect().left + box.width / 2
      const distance = track.offsetWidth - view.offsetWidth
      share = distance > 0 ? clamp((centre - view.offsetWidth / 2) / distance) : 0
    }
    const progress = HOLD + share * (1 - 2 * HOLD)
    window.scrollTo({ top: scene.getBoundingClientRect().top + window.scrollY + progress * (scene.offsetHeight - pane.offsetHeight), behavior: 'instant' })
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

  const size = {
    '--n': panels.length,
    '--sum': panels.reduce((sum, panel) => sum + panel.width, intro ? introWidth : 0),
    '--lead': intro ? introWidth : 0,
    '--cols': Math.ceil(panels.length / 2),
    '--gaps': panels.length - (intro ? 0 : 1),
  } as CSSProperties

  return (
    <SiteSection id={id} tone={tone} spacing="none" contained={false} aria-labelledby={titleId} className={className}>
      <div ref={root} className={styles.journey} data-rows={rows} style={size}>
        <SiteScene anchor="pin" className={styles.scene}>
          <div className={styles.pane} data-journey-pane="">
            <div className={styles.view} data-journey-view="">
              <div className={styles.track} data-journey-track="">
                {rail && <span aria-hidden="true" className={styles.rail} />}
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
          </div>
        </SiteScene>
        {after && <div className={cn('hb-container', styles.after)}>{after}</div>}
      </div>
    </SiteSection>
  )
}
