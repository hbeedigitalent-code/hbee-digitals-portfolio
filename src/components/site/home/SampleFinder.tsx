import type { ReactNode } from 'react'
import { SAMPLE_POINTS, pointPosition } from './SamplePhone'
import styles from './home-conversion.module.css'

interface SampleFinderProps {
  /** Ids become `${id}-1`, `${id}-1-q`, `${id}-1-a` … */
  id: string
  legend: string
  label: string
  hint: string
  /** Up to four. Each has a drawing group marked data-fix="n" that shows while the point is open. */
  points: readonly { readonly question: string; readonly answer: string }[]
  /** Put numbered tap targets on the drawing too (the sample product page). */
  markers?: boolean
  /** The decorative drawing: everything it says is also written in the answers. */
  children: ReactNode
}

/**
 * A labelled sample with a list of points. One radio group drives it, so exactly one point is open, the arrow keys move
 * between them, and it all works before (and without) JavaScript. Points on the drawing are second labels for the same
 * radios; screen readers use the list.
 */
export function SampleFinder({ id, legend, label, hint, points, markers = false, children }: SampleFinderProps) {
  return (
    <fieldset className={styles.finder}>
      <legend className="sr-only">{legend}</legend>
      <div className={styles.finderPhone}>
        {children}
        {markers && points.map((point, i) => (
          <label key={point.question} htmlFor={`${id}-${i + 1}`} aria-hidden="true" data-point={i + 1} className={styles.point} style={pointPosition(SAMPLE_POINTS[i])}>
            <span>{i + 1}</span>
          </label>
        ))}
      </div>
      <div>
        <p className={styles.finderHint}>
          <span className={styles.sampleLabel}>{label}</span> {hint}
        </p>
        <ol className={styles.leaks}>
          {points.map((point, i) => (
            <li key={point.question} className={styles.leak}>
              <input
                type="radio"
                name={`store-${id}`}
                id={`${id}-${i + 1}`}
                data-leak={i + 1}
                defaultChecked={i === 0}
                aria-labelledby={`${id}-${i + 1}-q`}
                aria-describedby={`${id}-${i + 1}-a`}
                className={styles.radio}
              />
              <span className={styles.leakRow}>
                <span aria-hidden="true" className={styles.leakNumber}>{i + 1}</span>
                <span id={`${id}-${i + 1}-q`} className={styles.leakQuestion}>{point.question}</span>
              </span>
              <p id={`${id}-${i + 1}-a`} className={styles.leakAnswer}>{point.answer}</p>
            </li>
          ))}
        </ol>
      </div>
    </fieldset>
  )
}
