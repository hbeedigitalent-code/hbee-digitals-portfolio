import { PackagePage, packagePageMetadata } from '@/components/site/pricing/PackagePage'
import { getFeaturedWork } from '@/lib/site/home-data'

/** The gallery is read from the published projects, so it follows the portfolio. */
export const revalidate = 300

export const metadata = packagePageMetadata('trust-and-creative-pack')

export default async function TrustAndCreativePackPage() {
  return <PackagePage slug="trust-and-creative-pack" gallery={await getFeaturedWork(24)} />
}
