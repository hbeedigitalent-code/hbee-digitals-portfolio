import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { WorkDetailPage } from '@/components/site/work/WorkDetail'
import { getNextWork, getWorkDetail, getWorkSeo } from '@/lib/site/work-data'
import { getShowcase } from '@/lib/site/showcase-data'
import { pageMetadata } from '@/lib/site/seo'
import { generatedSocialImage } from '@/lib/site/social-image'
import { pageJsonLd } from '@/lib/site/page-schema'

/**
 * Case study (/work/[slug]). 404 for any slug that does not resolve to an
 * active, valid portfolio_items row (read with the public anon client).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const seo = await getWorkSeo(params.slug)
  if (!seo) return { title: 'Case study not found', robots: { index: false, follow: false } }
  return pageMetadata({
    title: seo.title,
    description: seo.description,
    path: `/work/${params.slug}`,
    // A generated 1200×630 card (project name + Hbee identity), not the raw hero image, whatever its ratio or weight.
    socialImage: generatedSocialImage('work', params.slug, `${seo.title} — a Hbee Digitals project`, [seo.title]),
  })
}

export default async function CaseStudyPage({ params }: { params: { slug: string } }) {
  const detail = await getWorkDetail(params.slug)
  if (!detail) notFound()
  // A Case Study has exactly one canonical page; never render a second copy here. Temporary, because the mark can be removed in
  // Admin; Beautovia Essence, whose address is settled, is redirected permanently in next.config.js.
  if (detail.creative?.caseStudy) redirect(`/case-studies/${params.slug}`)
  // Next-project navigation belongs to the creative experience only (flag on).
  const next = detail.creative ? await getNextWork(params.slug) : null
  const jsonLd = pageJsonLd({
    path: `/work/${params.slug}`,
    name: detail.headline,
    description: detail.summary ?? `${detail.client}: selected work by Hbee Digitals.`,
    breadcrumb: detail.client,
    trail: [{ name: 'Work', path: '/work' }],
  })
  return (
    <>
      {jsonLd.map((block, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: block }} />
      ))}
      <WorkDetailPage detail={detail} next={next} showcase={await getShowcase({ type: 'project', key: params.slug, slot: 'project_media' })} />
    </>
  )
}
