import { LEAKS } from './home-page-content'
import { SAMPLE_POINTS, SamplePhone, pointPosition } from './SamplePhone'
import styles from './home-conversion.module.css'

/**
 * Store leak finder: a sample product page with four points. One radio group drives it, so exactly one question is open, the
 * arrow keys move between them, and it all works before (and without) JavaScript. The points on the phone are second labels
 * for the same radios; screen readers use the list.
 */
export function StoreLeakFinder() {
  return (
    <fieldset className={styles.finder}>
      <legend className="sr-only">Four questions a buyer asks on a product page</legend>
      <div className={styles.finderPhone}>
        <SamplePhone stage="finder" />
        {LEAKS.points.map((point, i) => (
          <label key={point.question} htmlFor={`leak-${i + 1}`} aria-hidden="true" data-point={i + 1} className={styles.point} style={pointPosition(SAMPLE_POINTS[i])}>
            <span>{i + 1}</span>
          </label>
        ))}
      </div>
      <div>
        <p className={styles.finderHint}>
          <span className={styles.sampleLabel}>{LEAKS.label}</span> {LEAKS.hint}
        </p>
        <ol className={styles.leaks}>
          {LEAKS.points.map((point, i) => (
            <li key={point.question} className={styles.leak}>
              <input
                type="radio"
                name="store-leak"
                id={`leak-${i + 1}`}
                data-leak={i + 1}
                defaultChecked={i === 0}
                aria-labelledby={`leak-${i + 1}-q`}
                aria-describedby={`leak-${i + 1}-a`}
                className={styles.radio}
              />
              <span className={styles.leakRow}>
                <span aria-hidden="true" className={styles.leakNumber}>{i + 1}</span>
                <span id={`leak-${i + 1}-q`} className={styles.leakQuestion}>{point.question}</span>
              </span>
              <p id={`leak-${i + 1}-a`} className={styles.leakAnswer}>{point.answer}</p>
            </li>
          ))}
        </ol>
      </div>
    </fieldset>
  )
}
