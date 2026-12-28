'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Starts the reach map once it is properly on screen, and rests its small continuous motion while it is not. Everything
 * else is CSS. Without this component, under reduced motion or after a slow start, the map is simply complete.
 */
export function ReachStage({ className, children }: { className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return node?.setAttribute('data-play', '')
    const watch = new IntersectionObserver(([entry]) => {
      // A visitor who jumps past the map finds it complete on the way back.
      if (entry.intersectionRatio >= 0.4 || entry.boundingClientRect.bottom < 0) node.setAttribute('data-play', '')
      node.toggleAttribute('data-rest', !entry.isIntersecting)
    }, { threshold: [0, 0.4] })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  return <div ref={root} className={className}>{children}</div>
}
