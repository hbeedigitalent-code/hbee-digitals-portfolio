import type { Metadata } from 'next'

import { META, LAST, QUESTIONS, type QuestionKey } from '@/components/site/pricing/pricing-content'
import { PricingLast, PricingQuestions } from '@/components/site/pricing/PricingParts'
import { PackageCards, PricingHero, PricingSteps, PricingTerms } from '@/components/site/pricing/PricingSections'
import { PRICING_PATH } from '@/lib/pricing/packages'
import { pricingJsonLd } from '@/lib/pricing/schema'
import { pageJsonLd } from '@/lib/site/page-schema'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'

/** Pricing. Every price, limit and term comes from lib/pricing/packages.ts. */
export const metadata: Metadata = pageMetadata({
  absoluteTitle: META.pricing.title,
  description: META.pricing.description,
  path: PRICING_PATH,
  socialImage: generatedSocialImage('page', 'pricing', 'Hbee Digitals service pricing.', [META.pricing.title]),
})

export default function PricingPage() {
  const jsonLd = [...pageJsonLd({ path: PRICING_PATH, name: 'Shopify Service Pricing', description: META.pricing.description, breadcrumb: 'Pricing' }), pricingJsonLd()]
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <PricingHero />
      <PackageCards />
      <PricingTerms />
      <PricingSteps />
      <PricingQuestions keys={Object.keys(QUESTIONS.items) as QuestionKey[]} tone="white" />
      <PricingLast headline={LAST.headline} location="pricing_last" />
    </>
  )
}
