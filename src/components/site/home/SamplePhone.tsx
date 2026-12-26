import { cn } from '@/lib/cn'
import { LEAKS } from './home-page-content'
import styles from './home-conversion.module.css'

export type SampleStage = 'finder' | 'find' | 'fix' | 'check'

/** The four gaps on the page, in drawing units (280 × 452). The finder's tap targets sit on the same spots. */
export const SAMPLE_POINTS = [68, 258, 304, 384]
const WIDTH = 280
const HEIGHT = 452
export const pointPosition = (y: number) => ({ left: `${(244 / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` })

const NOTE: Partial<Record<SampleStage, string>> = { fix: 'Copy of your theme', check: 'Checked and published' }

/**
 * The invented product page behind the leak finder and the three steps. Decorative: the words that matter are beside it.
 *   finder  gaps, each filled in while its question is open
 *   find    gaps, numbered in order    fix  the gaps filled in    check  the same, ticked
 */
export function SamplePhone({ stage, className }: { stage: SampleStage; className?: string }) {
  const done = stage === 'fix' || stage === 'check'
  const note = NOTE[stage]
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true" focusable="false" className={cn(styles.phone, className)}>
      <rect width="280" height="452" rx="32" fill="var(--hb-night)" />
      <rect x="8" y="8" width="264" height="436" rx="25" fill="var(--hb-white)" />
      <text x="26" y="33" className={styles.phoneStore}>{note ?? LEAKS.label}</text>
      <path d="M236 23h14l2 13h-18z M239 23a4 4 0 0 1 8 0" fill="none" stroke="var(--hb-night)" strokeWidth="1.75" strokeLinejoin="round" />
      <rect x="8" y="46" width="264" height="140" fill="var(--hb-mist)" />
      {/* The product: a day bag. */}
      <path d="M116 118c0-34 48-34 48 0" fill="none" stroke="var(--hb-deep-blue)" strokeWidth="6" strokeLinecap="round" />
      <path d="M98 114h84l7 58a6 6 0 0 1-6 7H97a6 6 0 0 1-6-7z" fill="var(--hb-blue)" />
      <path d="M118 138h44v26h-44z" fill="var(--hb-deep-blue)" />
      <rect x="135" y="134" width="10" height="9" rx="2" fill="var(--hb-ice)" />
      <text x="26" y="213" className={styles.phoneTitle}>Canvas day bag</text>
      <text x="26" y="236" className={styles.phonePrice}>$48</text>
      <rect x="26" y="324" width="228" height="42" rx="10" fill="var(--hb-night)" />
      <text x="140" y="350" className={styles.phoneButton}>Add to cart</text>
      <rect x="26" y="410" width="228" height="6" rx="3" fill="var(--hb-border-soft)" />
      <rect x="26" y="423" width="150" height="6" rx="3" fill="var(--hb-border-soft)" />
      {SAMPLE_POINTS.map((y, i) => (
        <g key={y}>
          {!done && (
            <g data-gap={i + 1}>
              <rect x="26" y={y - 12} width="196" height="24" rx="6" fill="var(--hb-white)" fillOpacity="0.6" stroke="var(--hb-slate)" strokeWidth="1.25" strokeDasharray="4 4" />
            </g>
          )}
          {stage !== 'find' && (
            <g data-fix={i + 1}>
              <rect x="26" y={y - 12} width="196" height="24" rx="6" fill="var(--hb-ice)" />
              <text x="36" y={y + 4.5} className={styles.phoneFix}>{LEAKS.points[i].fix}</text>
            </g>
          )}
          {stage === 'find' && (
            <>
              <circle cx="244" cy={y} r="13" fill="var(--hb-orange)" />
              <text x="244" y={y + 5} className={styles.phoneNumber}>{i + 1}</text>
            </>
          )}
          {stage === 'check' && (
            <>
              <circle cx="244" cy={y} r="12" fill="var(--hb-success)" />
              <path d={`M238.5 ${y + 0.5}l4 4 7-8`} fill="none" stroke="var(--hb-white)" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
        </g>
      ))}
    </svg>
  )
}
