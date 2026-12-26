import type { Metadata } from 'next'

import { PackageHero, PackageScope, SprintExample, SprintGet, SprintSigns, SprintTimeline } from '@/components/site/pricing/PackageSections'
import { EXAMPLE, META, SPRINT } from '@/components/site/pricing/pricing-content'
import { PricingLast, PricingQuestions } from '@/components/site/pricing/PricingParts'
import { PRICING_PATH, getPackage, packagePath } from '@/lib/pricing/packages'
import { packageJsonLd } from '@/lib/pricing/schema'
import { pageJsonLd } from '@/lib/site/page-schema'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'
import { getWorkDetail } from '@/lib/site/work-data'

/** The example images are read from the published project, so they follow the case study. */
export const revalidate = 300

const pkg = getPackage('conversion-fix-sprint')
const path = packagePath(pkg.slug)

export const metadata: Metadata = pageMetadata({
  absoluteTitle: META.sprint.title,
  description: META.sprint.description,
  path,
  socialImage: generatedSocialImage('page', pkg.slug, 'Conversion Fix Sprint by Hbee Digitals.', [META.sprint.title]),
})

export default async function ConversionFixSprintPage() {
  const project = await getWorkDetail(EXAMPLE.slug)
  const jsonLd = [
    ...pageJsonLd({ path, name: pkg.name, description: META.sprint.description, breadcrumb: pkg.name, trail: [{ name: 'Pricing', path: PRICING_PATH }] }),
    packageJsonLd(pkg, META.sprint.description),
  ]
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <PackageHero pkg={pkg} headline={SPRINT.headline} text={SPRINT.text} location="conversion_fix_sprint_hero" />
      <SprintSigns />
      <PackageScope pkg={pkg} getTitle={SPRINT.getTitle} notTitle={SPRINT.notTitle}><SprintGet /></PackageScope>
      <SprintTimeline />
      <SprintExample pair={project?.beforeAfter} />
      <PricingQuestions keys={SPRINT.questions} tone="white" />
      <PricingLast headline={SPRINT.last} location="conversion_fix_sprint_last" pricingLink />
    </>
  )
}
