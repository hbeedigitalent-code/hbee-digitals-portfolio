import type { Metadata } from 'next'

import { HomeFit, HomeLastCall, HomeOffers, HomePeople } from '@/components/site/home/HomeClosing'
import { HomeFirstScreen, HomePromoStrip } from '@/components/site/home/HomeFirstScreen'
import { HomeHowItWorks } from '@/components/site/home/HomeHowItWorks'
import { HomeProblemPicker } from '@/components/site/home/HomeProblemPicker'
import { HomeStoreProof } from '@/components/site/home/HomeStoreProof'
import { HomeTrustedBrands } from '@/components/site/home/HomeTrustedBrands'
import { HOME_META, READING_SLUGS } from '@/components/site/home/home-page-content'
import { EXAMPLE } from '@/components/site/pricing/pricing-content'
import { getAboutData } from '@/lib/site/about-data'
import { getFeaturedWork, getHomepageProof, getInsightsBySlug } from '@/lib/site/home-data'
import { homeJsonLd } from '@/lib/site/home-schema'
import { pageMetadata } from '@/lib/site/seo'
import { getHomepageBrands } from '@/lib/site/trusted-brands-data'
import { getWorkDetail } from '@/lib/site/work-data'

/**
 * The homepage (/): the buyer's problem, the next step, the price and the proof, in nine short sections.
 *
 * Server component: all public CMS data is read here and passed down. The leak finder, problem picker, steps and questions are
 * native HTML controls; the before and after slider is the only section that needs JavaScript.
 */
export const revalidate = 300

export const metadata: Metadata = pageMetadata({ absoluteTitle: HOME_META.title, description: HOME_META.description, path: '/' })

export default async function HomePage() {
  const [brands, project, work, quotes, about, reading] = await Promise.all([
    getHomepageBrands(),
    getWorkDetail(EXAMPLE.slug),
    getFeaturedWork(4),
    getHomepageProof(3),
    getAboutData(),
    getInsightsBySlug(READING_SLUGS),
  ])

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: homeJsonLd(HOME_META.title, HOME_META.description) }} />
      <HomePromoStrip />
      <HomeFirstScreen />
      <HomeTrustedBrands brands={brands} />
      <HomeProblemPicker />
      <HomeHowItWorks />
      <HomeOffers />
      <HomeStoreProof pair={project?.beforeAfter} work={work} quotes={quotes} />
      <HomeFit />
      <HomePeople team={about.team} reading={reading} />
      <HomeLastCall />
    </>
  )
}
