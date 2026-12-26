import Link from 'next/link'
import type { FeaturedWork, ProofQuote } from '@/lib/site/home-data'
import type { WorkImage } from '@/lib/site/work-data'
import { SiteReveal } from '../motion/SiteReveal'
import { EXAMPLE } from '../pricing/pricing-content'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { TestimonialQuote } from '../proof/TestimonialQuote'
import { CompareSlider } from './CompareSlider'
import { PROOF } from './home-page-content'
import styles from './home-conversion.module.css'

interface HomeStoreProofProps {
  /** The example project's before and after images, when it is published with both. */
  pair?: [WorkImage, WorkImage]
  /** Other published projects. */
  work: FeaturedWork[]
  /** Active client testimonials. None are published today; the space for them stays connected to the admin. */
  quotes: ProofQuote[]
}

/** 6. Proof: real projects read from the portfolio. Design changes only, no sales claims. */
export function HomeStoreProof({ pair, work, quotes }: HomeStoreProofProps) {
  const others = work.filter((item) => item.slug !== EXAMPLE.slug).slice(0, 3)
  if (!pair && !others.length && !quotes.length) return null
  return (
    <SiteSection tone="night" aria-labelledby="home-proof-title">
      <SiteReveal>
        <SiteDisplayHeading id="home-proof-title">{PROOF.headline}</SiteDisplayHeading>
        {pair && <SiteLede className="mt-4">{PROOF.text}</SiteLede>}
      </SiteReveal>
      {pair && (
        <figure className="mt-8">
          <CompareSlider before={{ src: pair[0].src, alt: EXAMPLE.beforeAlt }} after={{ src: pair[1].src, alt: EXAMPLE.afterAlt }} />
          <figcaption className={styles.proofCaption}>
            {PROOF.caption}{' '}
            <SiteLinkArrow href={EXAMPLE.href} className="min-h-[44px]">{EXAMPLE.link}</SiteLinkArrow>
          </figcaption>
        </figure>
      )}
      {others.length > 0 && (
        <>
          <h3 className={styles.moreTitle}>{PROOF.more}</h3>
          <ul className={styles.projects}>
            {others.map((item) => (
              <li key={item.id} data-arrow-host="" className={styles.project}>
                <div className={styles.projectImage}>
                  {item.image && <SiteImage src={item.image.src} alt="" sizes="(min-width: 768px) 130px, 110px" />}
                </div>
                <div>
                  <h4 className={styles.projectName}><Link href={item.href}>{item.client}</Link></h4>
                  {item.industry && <p>{item.industry}</p>}
                </div>
                <SiteActionArrow className={styles.projectArrow} />
              </li>
            ))}
          </ul>
        </>
      )}
      {quotes.length > 0 && (
        <div className={styles.quotes}>
          {quotes.map((quote) => <TestimonialQuote key={quote.id} quote={quote} />)}
        </div>
      )}
    </SiteSection>
  )
}
