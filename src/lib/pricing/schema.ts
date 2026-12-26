/**
 * Page data for Google: Service + Offer. STANDARD PRICES ONLY. The case study price needs an agreement, so it is not a general
 * sale price and never appears here. No ratings, reviews, price expiry or FAQ data.
 */
import { SITE_URL } from '../blog-utils'
import { PACKAGES, PRICING_PATH, PRICING_SETTINGS, publishedPath, type PricingPackage } from './packages'

const PROVIDER = { '@id': `${SITE_URL}#organization` }
const safe = (value: unknown) => JSON.stringify(value).split('<').join('\\u003c')

/** The address of a package: its page, or its card on /pricing while the page has not been built. */
const packageUrl = (pkg: PricingPackage) => `${SITE_URL}${publishedPath(pkg) ?? `${PRICING_PATH}#${pkg.slug}`}`

function offer(pkg: PricingPackage) {
  const price = pkg.standard.toFixed(2)
  const priceCurrency = PRICING_SETTINGS.currency
  return {
    '@type': 'Offer',
    price,
    priceCurrency,
    url: packageUrl(pkg),
    ...(pkg.billing === 'month'
      ? { priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency, referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }
      : {}),
  }
}

export function packageJsonLd(pkg: PricingPackage, description: string): string {
  const url = packageUrl(pkg)
  return safe({
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${url}#service`,
    name: pkg.name,
    description,
    url,
    provider: PROVIDER,
    offers: offer(pkg),
  })
}

/** /pricing: all six packages at their standard prices. */
export function pricingJsonLd(): string {
  return safe({
    '@context': 'https://schema.org',
    '@type': 'OfferCatalog',
    '@id': `${SITE_URL}${PRICING_PATH}#packages`,
    name: 'Hbee Digitals packages',
    url: `${SITE_URL}${PRICING_PATH}`,
    itemListElement: PACKAGES.map((pkg) => ({
      ...offer(pkg),
      itemOffered: { '@type': 'Service', name: pkg.name, description: `${pkg.includes.join('. ')}. ${pkg.limit}.`, provider: PROVIDER },
    })),
  })
}
