import type { Metadata } from 'next'

import {
  ProgrammeApplication,
  ProgrammeCheck,
  ProgrammeClosing,
  ProgrammeCost,
  ProgrammeGet,
  ProgrammeHero,
  ProgrammeProject,
  ProgrammeQuestions,
  ProgrammeStickyApply,
  ProgrammeStory,
  ProgrammeTeam,
  ProgrammeTraffic,
} from '@/components/site/growth-programme/ProgrammeSections'
import { META } from '@/components/site/growth-programme/programme-content'
import { EXAMPLE } from '@/components/site/pricing/pricing-content'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import { getAboutData } from '@/lib/site/about-data'
import { pageJsonLd } from '@/lib/site/page-schema'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'
import { getWorkDetail } from '@/lib/site/work-data'

/** The project images and the team come from their CMS records, as on the homepage and the About page. */
export const revalidate = 300

/**
 * 2027 Store Growth Programme. Applications go to POST /api/growth-programme-application → contact_submissions.
 * The number of places and whether the form is open: lib/growth-programme/settings.ts.
 * Page data is WebPage + BreadcrumbList only: the programme is not a priced offer, and it has no ratings.
 */
export const metadata: Metadata = pageMetadata({
  absoluteTitle: META.title,
  description: META.description,
  path: GROWTH_PROGRAMME.path,
  socialImage: generatedSocialImage('page', 'growth-programme', '2027 Store Growth Programme, run by Hbee Digitals.', [META.title]),
})

export default async function GrowthProgrammePage() {
  const [project, about] = await Promise.all([getWorkDetail(EXAMPLE.slug), getAboutData()])
  const jsonLd = pageJsonLd({
    path: GROWTH_PROGRAMME.path,
    name: '2027 Store Growth Programme',
    description: META.description,
    breadcrumb: '2027 Store Growth Programme',
  })
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <ProgrammeHero />
      <ProgrammeStory />
      <ProgrammeCheck />
      <ProgrammeTraffic />
      <ProgrammeGet />
      <ProgrammeCost />
      <ProgrammeProject pair={project?.beforeAfter} />
      <ProgrammeTeam team={about.team} />
      <ProgrammeApplication />
      <ProgrammeQuestions />
      <ProgrammeClosing />
      <ProgrammeStickyApply />
    </>
  )
}
