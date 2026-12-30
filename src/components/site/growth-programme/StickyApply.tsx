'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { SiteButton } from '../primitives/SiteButton'
import { APPLY_ID, CLOSING_ID, HERO_APPLY_ID, STICKY_BUTTON } from './programme-content'
import styles from './growth-programme.module.css'

/**
 * The phone Apply bar. It appears once the hero's own button has scrolled away, and leaves while the application is on screen and
 * from the closing section down, so it never covers the form or the footer.
 *
 * It does not wait for a cookie choice: it stands above the notice while that is open. The notice and the back-to-top button are
 * shared controls, so they are only looked at here (both are direct children of the site surface), never changed.
 */
export function StickyApply() {
  const ref = useRef<HTMLDivElement>(null)
  const [onPage, setOnPage] = useState(false)
  const [lift, setLift] = useState(0)
  const [beside, setBeside] = useState(false)

  useEffect(() => {
    // The margins make each test true for the whole stretch where the bar must stay away, so a jump along the page cannot skip one:
    // the hero's button or anything above it; the application on screen; the closing section or anything below it.
    const FAR = '1000000px'
    const away: Array<[id: string, rootMargin: string]> = [
      [HERO_APPLY_ID, `0px 0px ${FAR} 0px`],
      [APPLY_ID, '0px'],
      [CLOSING_ID, `${FAR} 0px 0px 0px`],
    ]
    const near = new Set(away.map(([id]) => id))
    const observers = away.map(([id, rootMargin]) => {
      const io = new IntersectionObserver((entries) => {
        if (entries[entries.length - 1].isIntersecting) near.add(id)
        else near.delete(id)
        setOnPage(near.size === 0)
      }, { rootMargin })
      const node = document.getElementById(id)
      if (node) io.observe(node)
      return io
    })
    return () => observers.forEach((io) => io.disconnect())
  }, [])

  useEffect(() => {
    const root = ref.current?.closest('[data-surface-root]')
    if (!root) return
    let notice: Element | null = null
    const measure = () => {
      const height = notice?.getBoundingClientRect().height ?? 0
      setLift(Math.round(height))
    }
    const resize = new ResizeObserver(measure)
    const look = () => {
      const found = root.querySelector(':scope > div > [aria-label="Cookie consent"]')?.parentElement ?? null
      if (found !== notice) {
        if (notice) resize.unobserve(notice)
        notice = found
        if (notice) resize.observe(notice)
      }
      measure()
      setBeside(Boolean(root.querySelector(':scope > button[aria-label="Scroll to top"]')))
    }
    look()
    const changes = new MutationObserver(look)
    changes.observe(root, { childList: true })
    return () => {
      changes.disconnect()
      resize.disconnect()
    }
  }, [])

  return (
    <div
      ref={ref}
      data-shown={onPage || undefined}
      data-lifted={lift > 0 || undefined}
      data-beside={beside || undefined}
      className={styles.sticky}
      style={{ '--lift': `${lift}px` } as CSSProperties}
    >
      <SiteButton href={`#${APPLY_ID}`} variant="conversion" size="lg" arrow className={styles.wide}>{STICKY_BUTTON}</SiteButton>
    </div>
  )
}
