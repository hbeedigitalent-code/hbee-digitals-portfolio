'use client'

import { useState, type CSSProperties } from 'react'
import { SiteImage } from '../primitives/SiteImage'
import styles from './home-conversion.module.css'

/**
 * Before and after, one over the other. The handle is a native range input: it drags with a mouse or finger, leaves vertical
 * scrolling alone, and answers the arrow, Page, Home and End keys. Without JavaScript the two pictures stand side by side.
 */
export function CompareSlider({ before, after }: { before: { src: string; alt: string }; after: { src: string; alt: string } }) {
  const [shown, setShown] = useState(50)
  return (
    <div className={styles.compare} style={{ '--shown': `${shown}%` } as CSSProperties}>
      <div className={styles.compareFrame}>
        <div className={styles.compareSide} data-side="after">
          <div className={styles.shotAfter}><SiteImage src={after.src} alt={after.alt} sizes="(min-width: 1400px) 1330px, (min-width: 768px) 100vw, 160vw" /></div>
          <span className={styles.compareLabel}>After</span>
        </div>
        <div className={styles.compareSide} data-side="before">
          <div className={styles.shotBefore}><SiteImage src={before.src} alt={before.alt} sizes="(min-width: 1400px) 1330px, (min-width: 768px) 100vw, 160vw" /></div>
          <span className={styles.compareLabel}>Before</span>
        </div>
      </div>
      <span aria-hidden="true" className={styles.compareLine}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
        </svg>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={shown}
        onChange={(event) => setShown(Number(event.target.value))}
        aria-label="Compare the store before and after"
        aria-valuetext={`${shown}% before, ${100 - shown}% after`}
        className={styles.compareRange}
      />
    </div>
  )
}
