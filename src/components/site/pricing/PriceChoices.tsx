import { cn } from '@/lib/cn'
import { PRICING_RULES, PRICING_SETTINGS, caseStudyPrice, caseStudyTransition, money, standardPrice, type PricingPackage } from '@/lib/pricing/packages'
import styles from './pricing.module.css'

/** "$770 a month" with the period set smaller. The text stays whole for screen readers and search. */
export function Amount({ value }: { value: string }) {
  const [amount, ...rest] = value.split(' ')
  return (
    <span className={styles.amount}>
      {amount}
      {rest.length > 0 && <>{' '}<small>{rest.join(' ')}</small></>}
    </span>
  )
}

function CaseStudyAmount({ pkg }: { pkg: PricingPackage }) {
  return (
    <>
      {PRICING_SETTINGS.showStrikethrough && <s className={styles.was}>{money(pkg.standard)}</s>}
      <Amount value={caseStudyPrice(pkg)!} />
      {PRICING_SETTINGS.showStrikethrough && <span className={styles.off}> ({PRICING_SETTINGS.caseStudyPercent}% off)</span>}
    </>
  )
}

/**
 * Both prices are real choices for the same work.
 *   card  case study price under the standard price, with the first line of the condition
 *   page  the two side by side (stacked on phones), with the condition in full beneath
 * A package without a case study price shows its one price.
 */
export function PriceChoices({ pkg, layout }: { pkg: PricingPackage; layout: 'card' | 'page' }) {
  const lower = caseStudyPrice(pkg)
  const transition = caseStudyTransition(pkg)
  return (
    <div className={cn(styles.prices, layout === 'page' && lower && styles.pricesPage)}>
      <div className={styles.price}>
        <p className={styles.priceLabel}>Standard</p>
        <p><Amount value={standardPrice(pkg)} /></p>
      </div>
      {lower ? (
        <div className={cn(styles.price, styles.caseStudy)}>
          <p className={styles.priceLabel}>{PRICING_RULES.caseStudyLabel}</p>
          <p><CaseStudyAmount pkg={pkg} /></p>
          {transition && <p className={styles.priceNote}>{transition}</p>}
          {layout === 'card' && <p className={styles.priceNote}>{PRICING_RULES.caseStudyShort}</p>}
        </div>
      ) : (
        <p className={styles.priceNote}>{PRICING_RULES.storeFixPlanFixed}</p>
      )}
      {lower && layout === 'page' && <p className={styles.condition}>{PRICING_RULES.caseStudyCondition}</p>}
    </div>
  )
}
