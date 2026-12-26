/**
 * The homepage's WebPage node. The global Organization and WebSite nodes (StructuredData.tsx) are referenced by @id, never
 * redefined, and there is no BreadcrumbList: the homepage is the first step of every other page's trail.
 */
import { SITE_URL } from '../blog-utils'
import { WEBSITE_ID } from './page-schema'

export function homeJsonLd(name: string, description: string): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${SITE_URL}#webpage`,
    url: SITE_URL,
    name,
    description,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': `${SITE_URL}#organization` },
    publisher: { '@id': `${SITE_URL}#organization` },
  }).replace(/</g, '\\u003c')
}
