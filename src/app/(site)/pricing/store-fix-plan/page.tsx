import type { Metadata } from 'next'

import { PackageHero, PackageScope, SamplePlan } from '@/components/site/pricing/PackageSections'
import { LAST, META, PLAN } from '@/components/site/pricing/pricing-content'
import { PricingLast, PricingQuestions } from '@/components/site/pricing/PricingParts'
import { SiteLede } from '@/components/site/primitives/SiteTypography'
import { PRICING_PATH, getPackage, packagePath } from '@/lib/pricing/packages'
import { packageJsonLd } from '@/lib/pricing/schema'
import { pageJsonLd } from '@/lib/site/page-schema'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'

const pkg = getPackage('store-fix-plan')
const path = packagePath(pkg.slug)

export const metadata: Metadata = pageMetadata({
  absoluteTitle: META.plan.title,
  description: META.plan.description,
  path,
  socialImage: generatedSocialImage('page', pkg.slug, 'Store Fix Plan by Hbee Digitals.', [META.plan.title]),
})

export default function StoreFixPlanPage() {
  const jsonLd = [
    ...pageJsonLd({ path, name: pkg.name, description: META.plan.description, breadcrumb: pkg.name, trail: [{ name: 'Pricing', path: PRICING_PATH }] }),
    packageJsonLd(pkg, META.plan.description),
  ]
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <PackageHero pkg={pkg} headline={PLAN.headline} text={PLAN.text} location="store_fix_plan_hero" />
      <PackageScope pkg={pkg} getTitle={PLAN.getTitle} notTitle={PLAN.notTitle}><SiteLede className="mt-5">{PLAN.get}</SiteLede></PackageScope>
      <SamplePlan />
      <PricingQuestions keys={PLAN.questions} tone="mist" />
      <PricingLast headline={LAST.headline} location="store_fix_plan_last" pricingLink />
    </>
  )
}
