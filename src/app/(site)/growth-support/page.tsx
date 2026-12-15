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
  Investment,
  NominationExplained,
  SupportAreas,
  type ProofImages,
} from '@/components/site/growth-support/GrowthSupportSections'
import { StickyNominationCta } from '@/components/site/growth-support/GrowthSupportLinks'
import { PROOF } from '@/components/site/growth-support/growth-support-content'
import { getWorkData } from '@/lib/site/work-data'

export const revalidate = 300

/**
 * Growth Support Initiative (/growth-support): the commercial campaign page for
 * selective, paid implementation support. Enquiries go to
 * POST /api/growth-support-application → contact_submissions. It is separate from
 * the Growth Review (/growth-review) and its assessment. Revalidated every five minutes (project images
 * come from the CMS): campaign utm_* parameters are read in the browser. Page-level JSON-LD is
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

/** Real project images from the CMS, matched to the four published projects by their page path. Missing images simply leave a text card. */
async function proofImages(): Promise<ProofImages> {
  const { items } = await getWorkData()
  const images: ProofImages = {}
  for (const proof of PROOF.items) {
    const match = items.find((item) => item.href === proof.href)
    if (match?.image) images[proof.href] = match.image
  }
  return images
}

export default async function GrowthSupportPage() {
  const images = await proofImages()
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
      <Investment />
      <Application />
      <GenuineWork images={images} />
      <HowItWorks />
      <GrowthSupportFaq />
      <FinalCta />
      <StickyNominationCta />
    </>
  )
}
