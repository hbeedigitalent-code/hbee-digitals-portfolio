import type { Metadata } from 'next'

import { pageMetadata } from '@/lib/site/seo'
import { pageCard } from '@/lib/site/page-cards'
import { getInsightsData } from '@/lib/site/insights-data'
import { getCapabilityWork } from '@/lib/site/portfolio-creative-data'
import { CapabilityDetailPage } from '@/components/site/capability/CapabilityDetailPage'
import { CAPABILITY_DETAILS, capabilityIdentity } from '@/components/site/capability/capability-content'
import { SERVICE_PAGES } from '@/components/site/capability/service-page-content'
import type { CapabilitySlug } from '@/components/site/services/capability-entities'
import { SITE_URL } from '@/lib/blog-utils'
import { getFeaturedWork } from '@/lib/site/home-data'
import { getShowcase } from '@/lib/site/showcase-data'

/**
 * Capability detail pages (/services/[capability]). Only slugs with a content
 * object are built (dynamicParams = false); every other slug is a 404.
 */
export const dynamicParams = false
export const revalidate = 300

export function generateStaticParams() {
  return Object.keys(CAPABILITY_DETAILS).map((capability) => ({ capability }))
}

export function generateMetadata({ params }: { params: { capability: string } }): Metadata {
  const name = capabilityIdentity(params.capability)?.capability.name
  const detail = CAPABILITY_DETAILS[params.capability]
  if (!name || !detail) return { title: 'Capability not found', robots: { index: false, follow: false } }
  return pageMetadata({
    title: detail.seo.title,
    description: detail.seo.description,
    path: `/services/${params.capability}`,
    socialImage: pageCard(params.capability),
  })
}

/** Insight slugs referenced by editorial links in a capability's semantic content. */
function semanticInsightSlugs(detail: (typeof CAPABILITY_DETAILS)[string] | undefined): string[] {
  const s = detail?.semantic
  if (!s) return []
  const areas = [s.serviceArea, ...(s.moreServiceAreas ?? [])]
  const links = [...areas.flatMap((area) => [area?.connection.link, ...(area?.links ?? [])]), ...s.questions.items.flatMap((q) => q.links ?? [])]
  const slugs = links.flatMap((link) => (link?.href.startsWith('/insights/') ? [link.href.slice('/insights/'.length)] : []))
  return Array.from(new Set(slugs))
}

export default async function CapabilityPage({ params }: { params: { capability: string } }) {
  const detail = CAPABILITY_DETAILS[params.capability]
  const name = capabilityIdentity(params.capability)?.capability.name
  /* Editorial links inside the semantic content are only rendered when the Insight is
     currently published, so an unpublished or renamed article never becomes a dead link. */
  const linkedInsightSlugs = semanticInsightSlugs(detail)
  const [work, insightData, showcase] = await Promise.all([
    getCapabilityWork(params.capability),
    detail?.insightSlugs.length || linkedInsightSlugs.length ? getInsightsData() : Promise.resolve({ items: [], topics: [] }),
    detail ? getShowcase({ type: 'service', key: params.capability, slot: 'showcase' }) : Promise.resolve([]),
  ])
  /* slug → the published post's real title (used as the link label). Unpublished slugs are absent. */
  const insightTitles: Record<string, string> = {}
  for (const slug of linkedInsightSlugs) {
    const post = insightData.items.find((item) => item.slug === slug)
    if (post?.title) insightTitles[slug] = post.title
  }
  const insightOrder = new Map(detail?.insightSlugs.map((slug, index) => [slug, index]) ?? [])
  const insights = insightData.items
    .filter((item) => insightOrder.has(item.slug))
    .sort((a, b) => insightOrder.get(a.slug)! - insightOrder.get(b.slug)!)
  /* The chosen project: one assigned to this service in the admin if possible, otherwise any published project. */
  const chosen = SERVICE_PAGES[params.capability as CapabilitySlug]
  const example =
    work.find((item) => item.slug === chosen?.project.slug) ?? work[0] ?? (chosen && (await getFeaturedWork(24)).find((item) => item.slug === chosen.project.slug))
  const reading = (chosen?.reading ?? []).flatMap((slug) => insightData.items.find((item) => item.slug === slug) ?? [])
  const url = `${SITE_URL}/services/${params.capability}`
  const ldJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

  return (
    <>
      {detail && name && (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: ldJson({
                '@context': 'https://schema.org',
                '@type': 'Service',
                '@id': `${url}#service`,
                name,
                description: detail.seo.description,
                url,
                provider: { '@id': `${SITE_URL}#organization` },
                // Only for capabilities whose page states its service type and audience in visible text.
                ...(detail.semantic
                  ? { serviceType: detail.semantic.serviceType, audience: { '@type': 'Audience', audienceType: 'Shopify and ecommerce brands' } }
                  : {}),
              }),
            }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: ldJson({
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
                  { '@type': 'ListItem', position: 2, name: 'Services', item: `${SITE_URL}/services` },
                  { '@type': 'ListItem', position: 3, name, item: url },
                ],
              }),
            }}
          />
        </>
      )}
      <CapabilityDetailPage slug={params.capability} work={work} insights={insights} insightTitles={insightTitles} showcase={showcase} example={example} reading={reading} />
    </>
  )
}
