import type { Metadata } from 'next'
import { UNLISTED, pageMetadata } from '@/lib/site/seo'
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
  Overview,
  SupportAreas,
  type ProofImages,
} from '@/components/site/growth-support/GrowthSupportSections'
import { StickyApplyCta } from '@/components/site/growth-support/GrowthSupportLinks'
import { PROOF } from '@/components/site/growth-support/growth-support-content'
import { getWorkData } from '@/lib/site/work-data'

export const revalidate = 300

/**
 * Small store projects (/growth-support). Live but unlisted: for people the team sends here. Nothing on the site links to it,
 * it is out of the sitemap and it carries noindex, follow. Keep it out of robots.txt: Google must open it to see that tag.
 * Enquiries go to
 * POST /api/growth-support-application → contact_submissions. It is separate from
 * the Growth Review (/growth-review) and its assessment. Revalidated every five minutes (project images
 * come from the CMS): campaign utm_* parameters are read in the browser. Page-level JSON-LD is
 * WebPage + BreadcrumbList only (no Offer, rating or review claims).
 */
const TITLE = 'Small Store Projects From $75 | Hbee Digitals'
const DESCRIPTION =
  'If a full package isn’t right for your budget, we can fix one small, clearly defined thing. You’ll see the scope and price before you decide.'

export const metadata: Metadata = {
  ...UNLISTED,
  ...pageMetadata({
  absoluteTitle: TITLE,
  description: DESCRIPTION,
  path: GROWTH_SUPPORT_CAMPAIGN.path,
  socialImage: generatedSocialImage('page', 'growth-support', 'Small store projects by Hbee Digitals.', [TITLE]),
  }),
}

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
    name: 'Small Store Projects by Hbee Digitals',
    description: DESCRIPTION,
    breadcrumb: 'Small store projects',
  })
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <GrowthSupportHero />
      <Overview />
      <SupportAreas />
      <Investment />
      <Application />
      <GenuineWork images={images} />
      <HowItWorks />
      <GrowthSupportFaq />
      <FinalCta />
      <StickyApplyCta />
    </>
  )
}
