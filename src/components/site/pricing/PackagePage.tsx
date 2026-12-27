import type { Metadata } from 'next'

import { cn } from '@/lib/cn'
import { PRICING_PATH, getPackage, packagePath } from '@/lib/pricing/packages'
import { packageJsonLd } from '@/lib/pricing/schema'
import type { FeaturedWork } from '@/lib/site/home-data'
import { pageJsonLd } from '@/lib/site/page-schema'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { GALLERY, PACKAGE_LABELS, PACKAGE_PAGES, type PackagePageSlug } from './package-pages-content'
import { PackageSample } from './PackageSamples'
import { PackageHero, PackageScope, SignsSection } from './PackageSections'
import { LAST } from './pricing-content'
import { PricingLast, PricingQuestions } from './PricingParts'
import { PricingSteps } from './PricingSections'
import shared from '../growth-support/growth-support.module.css'
import styles from './pricing.module.css'

export function packagePageMetadata(slug: PackagePageSlug): Metadata {
  const { title, description } = PACKAGE_PAGES[slug].meta
  return pageMetadata({
    absoluteTitle: title,
    description,
    path: packagePath(slug),
    socialImage: generatedSocialImage('page', slug, `${getPackage(slug).name} by Hbee Digitals.`, [title]),
  })
}

/** One package page: problem, signs, what you get, sample, how it works, questions and one button. */
export function PackagePage({ slug, gallery = [] }: { slug: PackagePageSlug; gallery?: FeaturedWork[] }) {
  const pkg = getPackage(slug)
  const copy = PACKAGE_PAGES[slug]
  const path = packagePath(slug)
  const location = slug.replace(/-/g, '_')
  const jsonLd = [
    ...pageJsonLd({ path, name: pkg.name, description: copy.meta.description, breadcrumb: pkg.name, trail: [{ name: 'Pricing', path: PRICING_PATH }] }),
    packageJsonLd(pkg, copy.meta.description),
  ]
  /* The four steps on /pricing describe a project (50% and 50%). The monthly plan's sample month shows its own rhythm. */
  const project = pkg.payment === 'halves'
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <PackageHero pkg={pkg} headline={copy.headline} text={copy.text} location={`${location}_hero`} />
      <SignsSection title={PACKAGE_LABELS.signs} signs={copy.signs} />
      <PackageScope
        pkg={pkg}
        getTitle={PACKAGE_LABELS.get}
        notTitle={copy.goodToKnow ? PACKAGE_LABELS.goodToKnow : PACKAGE_LABELS.not}
        note={copy.goodToKnow && <ul className={cn(shared.ticks, styles.bodyList)}>{copy.goodToKnow.map((item) => <li key={item}>{item}</li>)}</ul>}
      >
        <ul className={shared.profiles}>{copy.get.map((item) => <li key={item}>{item}</li>)}</ul>
        {copy.getNote && <p className={styles.body}>{copy.getNote}</p>}
      </PackageScope>
      <SiteSection tone="white" aria-labelledby="pk-sample-title">
        <SiteGrid className="items-center gap-y-8">
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <SiteDisplayHeading id="pk-sample-title">{copy.sample.headline}</SiteDisplayHeading>
            <SiteLede className="mt-4">{copy.sample.text}</SiteLede>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6">
            <PackageSample slug={slug} />
          </div>
        </SiteGrid>
      </SiteSection>
      <Gallery items={gallery} />
      {project && <PricingSteps />}
      <PricingQuestions keys={copy.questions} tone={project ? 'white' : 'mist'} />
      <PricingLast headline={LAST.headline} location={`${location}_last`} pricingLink />
    </>
  )
}

/** Real published projects with an image, described as store design. Nothing shows when none is published. */
function Gallery({ items }: { items: FeaturedWork[] }) {
  const shown = GALLERY.slugs.flatMap((slug) => items.find((item) => item.slug === slug && item.image) ?? [])
  if (!shown.length) return null
  return (
    <SiteSection tone="white" spacing="compact" aria-labelledby="pk-gallery-title">
      <SiteDisplayHeading id="pk-gallery-title">{GALLERY.headline}</SiteDisplayHeading>
      <SiteLede className="mt-4">{GALLERY.text}</SiteLede>
      <ul className={styles.gallery}>
        {shown.map((item) => (
          <li key={item.slug}>
            <div className={styles.shot}>
              <SiteImage src={item.image!.src} alt={item.image!.alt} sizes="(min-width: 1320px) 420px, (min-width: 768px) 32vw, 100vw" className="object-top" />
            </div>
            <h3 className={cn(shared.itemTitle, styles.galleryName)}>{item.client}</h3>
            <p className={styles.galleryKind}>{GALLERY.caption}</p>
            <SiteLinkArrow href={item.href} className={styles.cardLink}>See the {item.client} project</SiteLinkArrow>
          </li>
        ))}
      </ul>
    </SiteSection>
  )
}
