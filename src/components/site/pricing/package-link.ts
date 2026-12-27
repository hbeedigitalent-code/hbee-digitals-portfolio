import { PRICING_PATH, publishedPath, type PricingPackage } from '../../../lib/pricing/packages'
import { CAPABILITIES } from '../navigation'

/** Where a package leads: its own page once it is built, until then the service page it belongs to. Never a page that does not exist. */
export function packageLink(pkg: PricingPackage): { href: string; label: string; ownPage: boolean } {
  const page = publishedPath(pkg)
  if (page) return { href: page, label: 'See what’s included', ownPage: true }
  // A package that covers most of the services has no single service page.
  const service = pkg.services.length <= 2 ? CAPABILITIES.find((c) => c.href === `/services/${pkg.services[0]}`) : undefined
  return { href: service?.href ?? '/services', label: `See ${service?.label ?? 'all services'}`, ownPage: false }
}

/** From a service page: the package's own page, or its card on /pricing until that page is built. */
export function priceHref(pkg: PricingPackage): string {
  return publishedPath(pkg) ?? `${PRICING_PATH}#${pkg.slug}`
}

/** The same, for a page other than /pricing: a package without its own page or service page opens its card there. */
export function packageLinkFromSite(pkg: PricingPackage): { href: string; label: string } {
  const link = packageLink(pkg)
  return link.href === '/services' ? { href: `${PRICING_PATH}#${pkg.slug}`, label: 'See what’s included' } : link
}
