import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/site/seo'
import { pageJsonLd } from '@/lib/site/page-schema'
import { generatedSocialImage } from '@/lib/site/social-image'
import { GROWTH_SUPPORT_CAMPAIGN } from '@/lib/growth-support/application'

import {
  Application,
  FinalCta,
  GenuineWork,
  GrowthSupportFaq,
  GrowthSupportHero,
  HowItWorks,
  ImplementationExamples,
  Investment,
  NominationExplained,
  SupportAreas,
} from '@/components/site/growth-support/GrowthSupportSections'

/**
 * Growth Support Initiative (/growth-support): the commercial campaign page for
 * selective, paid implementation support. Enquiries go to
 * POST /api/growth-support-application → contact_submissions. It is separate from
 * the Growth Review (/growth-review) and its assessment. Statically rendered:
 * campaign utm_* parameters are read in the browser. Page-level JSON-LD is
 * WebPage + BreadcrumbList only (no Offer, rating or review claims).
 */
const TITLE = 'Growth Support Initiative for Shopify Stores | Hbee Digitals'
const DESCRIPTION =
  'Nominated for Hbee Growth Support? Explore practical Shopify and ecommerce improvements. Suitable, clearly defined projects start from $75 USD.'

export const metadata: Metadata = pageMetadata({
  absoluteTitle: TITLE,
  description: DESCRIPTION,
  path: GROWTH_SUPPORT_CAMPAIGN.path,
  socialImage: generatedSocialImage('page', 'growth-support', 'Hbee Digitals Growth Support Initiative: practical improvements for your store.', [TITLE]),
})

export default function GrowthSupportPage() {
  const jsonLd = pageJsonLd({
    path: GROWTH_SUPPORT_CAMPAIGN.path,
    name: 'Hbee Digitals Growth Support Initiative',
    description: DESCRIPTION,
    breadcrumb: 'Growth Support Initiative',
  })
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <GrowthSupportHero />
      <NominationExplained />
      <SupportAreas />
      <ImplementationExamples />
      <Investment />
      <HowItWorks />
      <GenuineWork />
      <GrowthSupportFaq />
      <Application />
      <FinalCta />
    </>
  )
}
