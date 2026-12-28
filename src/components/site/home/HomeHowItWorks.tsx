import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading } from '../primitives/SiteTypography'
import { HOW } from './home-page-content'
import { SamplePhone } from './SamplePhone'
import swipe from '../motion/swipe-row.module.css'
import styles from './home-conversion.module.css'

/**
 * 4. How it works. Wide screens show one sample page that changes with the chosen step (a radio group); phones show the three
 * pictures one under another. All three descriptions are always on the page.
 */
export function HomeHowItWorks() {
  return (
    <SiteSection tone="white" spacing="compact" aria-labelledby="home-how-title">
      <SiteReveal>
        <SiteDisplayHeading id="home-how-title">{HOW.headline.join(' ')}</SiteDisplayHeading>
      </SiteReveal>
      <div role="radiogroup" aria-label="The three steps" className={cn(styles.how, swipe.row)}>
        {HOW.steps.map((step, i) => (
          <div key={step.stage} style={{ '--row': i + 1 } as CSSProperties} className={styles.step}>
            <input type="radio" name="how-step" id={`how-${step.stage}`} defaultChecked={i === 0} aria-labelledby={`how-${step.stage}-t`} aria-describedby={`how-${step.stage}-d`} className={styles.radio} />
            <div className={styles.stepRow}>
              <h3 id={`how-${step.stage}-t`} className={styles.stepTitle}>{step.title}</h3>
              <p id={`how-${step.stage}-d`} className={styles.stepText}>{step.text}</p>
            </div>
            <figure className={styles.stepFigure}>
              <SamplePhone stage={step.stage} />
              <figcaption>
                <span className={styles.sampleLabel}>{HOW.sample}</span>
                {step.caption}
              </figcaption>
            </figure>
          </div>
        ))}
      </div>
      <SiteLinkArrow href={HOW.link.href} className="mt-8 min-h-[44px]">{HOW.link.label}</SiteLinkArrow>
    </SiteSection>
  )
}
