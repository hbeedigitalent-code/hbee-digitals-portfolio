import styles from './site-footer.module.css'

/**
 * The footer's top edge: a slow swell carrying a tapered orange ribbon, the way a brush stroke thickens and thins.
 *
 * Every profile is a sum of whole sine cycles over one PERIOD, so a one-period drift loops with no seam. Each drawing holds
 * two periods. The ribbon and the footer blue in front of it travel together (the ribbon can never close up); a translucent
 * electric swell behind them moves the other way for depth. The front fill is the footer's own colour: no seam below.
 *
 * Inline SVG, moved by CSS transforms only, no script. Decorative; the parent is aria-hidden.
 */
const PERIOD = 1000
const STEP = 50
const TURN = (Math.PI * 2) / PERIOD

type Profile = (angle: number) => number
const ribbon: Profile = (a) => 38 + 21 * Math.sin(a - 0.6) + 8 * Math.sin(2 * a + 0.9)
const front: Profile = (a) => ribbon(a) + 10 + 7 * Math.sin(a + 1.1)
const swell: Profile = (a) => 36 + 19 * Math.sin(a + 2.4) + 7 * Math.sin(2 * a + 0.3)

/** Two periods as cubic curves through sampled points (slopes taken from the profile), closed along the bottom. */
function surface(profile: Profile) {
  const y = (x: number) => profile(x * TURN)
  const slope = (x: number) => (y(x + 1) - y(x - 1)) / 2
  const r = (value: number) => value.toFixed(1)
  let path = `M0 ${r(y(0))}`
  for (let x = 0; x < PERIOD * 2; x += STEP) {
    const end = x + STEP
    path += `C${r(x + STEP / 3)} ${r(y(x) + (slope(x) * STEP) / 3)} ${r(end - STEP / 3)} ${r(y(end) - (slope(end) * STEP) / 3)} ${end} ${r(y(end))}`
  }
  return `${path}V101H0Z`
}

export function FooterCrest() {
  const drawing = { viewBox: `0 0 ${PERIOD * 2} 100`, preserveAspectRatio: 'none', focusable: 'false' as const }
  return (
    <div className={styles.crest}>
      <svg {...drawing} className={`${styles.crestLayer} ${styles.crestBack}`}>
        <path d={surface(swell)} className={styles.crestSwell} />
      </svg>
      <svg {...drawing} className={styles.crestLayer}>
        <path d={surface(ribbon)} className={styles.crestOrange} />
        <path d={surface(front)} className={styles.crestBlue} />
      </svg>
    </div>
  )
}
