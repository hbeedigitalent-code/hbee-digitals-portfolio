import type { Metadata } from 'next'

import { HomeBridge } from '@/components/site/home/HomeBridge'
import { HomeCapabilities } from '@/components/site/home/HomeCapabilities'
import { HomeFit, HomeLastCall, HomeOffers, HomePeople } from '@/components/site/home/HomeClosing'
import { HomeGrowthSystem } from '@/components/site/home/HomeGrowthSystem'
import { HomeHero } from '@/components/site/home/HomeHero'
import { HomeHowItWorks } from '@/components/site/home/HomeHowItWorks'
import { HomeProblem } from '@/components/site/home/HomeProblem'
import { HomeProblemPicker } from '@/components/site/home/HomeProblemPicker'
import { HomeInsights, HomePrinciples } from '@/components/site/home/HomeSections'
import { HomeSelectedWork } from '@/components/site/home/HomeSelectedWork'
import { HomePromoStrip, HomeStoreProblem } from '@/components/site/home/HomeStoreProblem'
import { HomeStoreProof } from '@/components/site/home/HomeStoreProof'
import { HomeTrustedBrands } from '@/components/site/home/HomeTrustedBrands'
import { HOME_META } from '@/components/site/home/home-page-content'
import { EXAMPLE } from '@/components/site/pricing/pricing-content'
import { getAboutData } from '@/lib/site/about-data'
import { getFeaturedWork, getHomepageInsights, getHomepageProof } from '@/lib/site/home-data'
import { homeJsonLd } from '@/lib/site/home-schema'
import { pageMetadata } from '@/lib/site/seo'
import { getHomepageBrands } from '@/lib/site/trusted-brands-data'
import { getWorkDetail } from '@/lib/site/work-data'

/**
 * The homepage (/), in two halves.
 *   1. Who Hbee is: the hero and its module system, the connected growth story, the five-stage method, the six capabilities,
 *      the principles and the work. The method, the capabilities and the work are sideways sequences (motion/SiteJourney);
 *      the principles stand still between them so the page has a rest.
 *   2. The store: the buyer's problem, the next step, the price, the proof, the people and the latest articles.
 *
 * Server component: all public CMS data is read here and passed down. The leak finder, problem picker, steps and questions are
 * native HTML controls; the before and after slider needs JavaScript, and without it the sequences are ordinary rows of cards.
 */
export const revalidate = 300

export const metadata: Metadata = pageMetadata({ absoluteTitle: HOME_META.title, description: HOME_META.description, path: '/' })

export default async function HomePage() {
  const [brands, project, work, quotes, about, posts] = await Promise.all([
    getHomepageBrands(),
    getWorkDetail(EXAMPLE.slug),
    getFeaturedWork(6),
    getHomepageProof(3),
    getAboutData(),
    getHomepageInsights(3),
  ])

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: homeJsonLd(HOME_META.title, HOME_META.description) }} />
      <HomePromoStrip />
      <HomeHero />
      <HomeBridge />
      <HomeTrustedBrands brands={brands} />
      <HomeProblem />
      <HomeGrowthSystem />
      <HomeCapabilities />
      <HomePrinciples />
      <HomeSelectedWork work={work} />
      <HomeStoreProblem />
      <HomeProblemPicker />
      <HomeHowItWorks />
      <HomeOffers />
      <HomeStoreProof pair={project?.beforeAfter} quotes={quotes} />
      <HomeFit />
      <HomePeople team={about.team} />
      <HomeInsights posts={posts} />
      <HomeLastCall />
    </>
  )
}
