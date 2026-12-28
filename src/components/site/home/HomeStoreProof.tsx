import type { ProofQuote } from '@/lib/site/home-data'
import type { WorkImage } from '@/lib/site/work-data'
import { SiteReveal } from '../motion/SiteReveal'
import { EXAMPLE } from '../pricing/pricing-content'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { TestimonialQuote } from '../proof/TestimonialQuote'
import { CompareSlider } from './CompareSlider'
import { PROOF } from './home-page-content'
import styles from './home-conversion.module.css'

interface HomeStoreProofProps {
  /** The example project's before and after images, when it is published with both. */
  pair?: [WorkImage, WorkImage]
  /** Active client testimonials. None are published today; the space for them stays connected to the admin. */
  quotes: ProofQuote[]
}

/** 6. Proof: one real project, before and after. The other projects are in Selected work. Design changes only, no sales claims. */
export function HomeStoreProof({ pair, quotes }: HomeStoreProofProps) {
  if (!pair && !quotes.length) return null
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
      {quotes.length > 0 && (
        <div className={styles.quotes}>
          {quotes.map((quote) => <TestimonialQuote key={quote.id} quote={quote} />)}
        </div>
      )}
    </SiteSection>
  )
}
