'use client'

import Image from 'next/image'
import { useEffect, useRef, type ReactNode } from 'react'
import { SiteScene } from '../motion/SiteScene'
import styles from './site-footer.module.css'

/**
 * Everything decorative in the footer, in one layer behind the content: the wave edge (children), the Hbee mark as a
 * watermark, and the Hbee Digitals wordmark as a closing signature. Both brand images are cut from the approved lockup
 * (public/brand/hbee-digitals-logo-lockup.png).
 *
 * Scroll movement comes from the site's shared scene controller, which also pauses the ambient CSS loops while the footer is
 * off-screen. The only script here is the pointer lean: mouse only, one write per frame while the pointer moves.
 * The layer takes no pointer events and is hidden from assistive technology.
 */
export function FooterDecor({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = root.current
    const footer = node?.closest('footer')
    if (!node || !footer || typeof window.matchMedia !== 'function') return
    const allowed = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    let frame = 0
    const lean = (x: number, y: number) => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        node.style.setProperty('--lean-x', x.toFixed(2))
        node.style.setProperty('--lean-y', y.toFixed(2))
      })
    }
    const onMove = (event: PointerEvent) => {
      if (!allowed.matches) return
      const box = footer.getBoundingClientRect()
      lean(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1)
    }
    const onLeave = () => lean(0, 0)
    footer.addEventListener('pointermove', onMove, { passive: true })
    footer.addEventListener('pointerleave', onLeave)
    return () => {
      footer.removeEventListener('pointermove', onMove)
      footer.removeEventListener('pointerleave', onLeave)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div ref={root} className={styles.decor} aria-hidden="true">
      <SiteScene anchor="top" from={1} to={0.35} settleAtEnd className={styles.backdrop}>
        {children}
        <div className={styles.stage}>
          <div className={styles.watermark}>
            <div className={styles.lean}>
              <Image src="/brand/hbee-mark-light.webp" alt="" width={473} height={450} unoptimized className={styles.mark} />
            </div>
          </div>
        </div>
      </SiteScene>
      {/* Tracks its own bottom edge, so it always finishes exactly at the end of the page. */}
      <SiteScene anchor="bottom" from={1.18} to={1} settleAtEnd className={styles.signature}>
        <span className={styles.word} />
        <span className={styles.word} />
      </SiteScene>
    </div>
  )
}
