import type { CSSProperties } from 'react'
import { GROWTH_REVIEW_HREF } from '@/lib/site/routes'
import { getPackage } from '@/lib/pricing/packages'
import { PriceChoices } from '../pricing/PriceChoices'
import { packageLinkFromSite } from '../pricing/package-link'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { HERO, PICKER } from './home-page-content'
import styles from './home-conversion.module.css'

/**
 * 3. Problem picker. A radio group: the chosen problem shows its panel, beneath it on phones and beside the list on wide
 * screens. Works with touch, the arrow keys and no JavaScript. Prices come from lib/pricing/packages.ts.
 */
export function HomeProblemPicker() {
  return (
    <SiteSection tone="mist" spacing="compact" aria-labelledby="home-picker-title">
      <SiteReveal>
        <SiteDisplayHeading id="home-picker-title">{PICKER.headline}</SiteDisplayHeading>
        <SiteLede className="mt-4">{PICKER.text}</SiteLede>
      </SiteReveal>
      <div role="radiogroup" aria-labelledby="home-picker-title" className={styles.picker}>
        {PICKER.choices.map(({ problem, cause, pkg: slug }, i) => (
          <div key={problem} style={{ '--row': i + 1 } as CSSProperties} className={styles.choice}>
            <input type="radio" name="store-problem" id={`problem-${i + 1}`} defaultChecked={i === 0} className={styles.radio} />
            <label htmlFor={`problem-${i + 1}`} className={styles.choiceRow}>
              <span aria-hidden="true" className={styles.dot} />
              {problem}
            </label>
            <div role="region" aria-label={`${PICKER.packageLabel}: ${problem}`} className={styles.panel}>
              {slug ? <PackagePanel slug={slug} cause={cause} /> : (
                <>
                  <p className={styles.panelLabel}>{PICKER.packageLabel}</p>
                  <h3 className={styles.panelTitle}>{cause}</h3>
                  <SiteButton href={GROWTH_REVIEW_HREF} arrow className={styles.panelButton}>{HERO.second.label}</SiteButton>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </SiteSection>
  )
}

function PackagePanel({ slug, cause }: { slug: Parameters<typeof getPackage>[0]; cause: string }) {
  const pkg = getPackage(slug)
  const link = packageLinkFromSite(pkg)
  return (
    <>
      <p className={styles.panelLabel}>{PICKER.causeLabel}</p>
      <p className={styles.panelCause}>{cause}</p>
      <p className={styles.panelLabel}>{PICKER.packageLabel}</p>
      <h3 className={styles.panelTitle}>{pkg.name}</h3>
      <PriceChoices pkg={pkg} layout="card" />
      <SiteLinkArrow href={link.href} className="mt-4 min-h-[44px]">{link.label}</SiteLinkArrow>
    </>
  )
}
