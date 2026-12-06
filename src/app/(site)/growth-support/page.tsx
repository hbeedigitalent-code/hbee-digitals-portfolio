import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/site/seo'
import { pageJsonLd } from '@/lib/site/page-schema'
import { GROWTH_SUPPORT_CAMPAIGN } from '@/lib/growth-support/application'

import {
  Application,
  FinalCta,
  GrowthSupportHero,
  HowItWorks,
  ImplementationExamples,
  Investment,
  SelectedReceive,
  SupportAreas,
  WhoShouldApply,
  WhyNow,
} from '@/components/site/growth-support/GrowthSupportSections'

/**
 * Growth Support Initiative (/growth-support): the commercial campaign page for
 * selective, paid implementation support. Applications go to
 * POST /api/growth-support-application → contact_submissions. It is separate from
 * the Growth Review (/growth-review) and its assessment. Statically rendered:
 * campaign utm_* parameters are read in the browser. Page-level JSON-LD is
 * WebPage + BreadcrumbList only (no Offer, rating or review claims).
 */
const TITLE = 'Ecommerce Growth Support Initiative 2027 | Hbee Digitals'
const DESCRIPTION =
  'Paid ecommerce growth support for selected Shopify and online brands: website, creative, visibility and retention improvements. Apply for the 2027 initiative.'

export const metadata: Metadata = pageMetadata({ absoluteTitle: TITLE, description: DESCRIPTION, path: GROWTH_SUPPORT_CAMPAIGN.path })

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
      <WhyNow />
      <SupportAreas />
      <ImplementationExamples />
      <Investment />
      <SelectedReceive />
      <WhoShouldApply />
      <HowItWorks />
      <Application />
      <FinalCta />
    </>
  )
}
