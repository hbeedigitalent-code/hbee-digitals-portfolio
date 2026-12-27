/**
 * The six packages: the ONE place their prices, limits, scope, delivery and payment terms are written (owner approved, guide
 * chapters 5 and 6). Pages, page data for Google and the sitemap all read from here; never type a price into a component.
 *
 * Pure module with relative imports only: server, client and offline tests load it.
 */

export const PRICING_PATH = '/pricing'

export const PRICING_SETTINGS = {
  /**
   * Shows the standard price struck through beside the case study price ($990 $742.50 (25% off)). Keep it off until the owner
   * asks for it: clients must have been paying the standard prices first.
   */
  showStrikethrough: false as boolean,
  currency: 'USD',
  /** How much less the case study agreement costs. The amounts below are written out; scripts/test-pricing.cjs checks they agree. */
  caseStudyPercent: 25,
  /** Store Fix Plan credit: this many days to book a sprint. */
  creditDays: 7,
} as const

export type PackageSlug =
  | 'store-fix-plan'
  | 'conversion-fix-sprint'
  | 'found-and-tracked-sprint'
  | 'repeat-buyer-setup'
  | 'trust-and-creative-pack'
  | 'monthly-growth-plan'

export type PaymentTerms = 'full' | 'halves' | 'monthly'

export const PAYMENT_TERMS: Record<PaymentTerms, string> = {
  full: 'Paid in full before work starts',
  halves: '50% to start and 50% on delivery',
  monthly: 'Paid at the start of each month',
}

export interface PricingPackage {
  slug: PackageSlug
  name: string
  /** Its own page exists. While false nothing links to it and it stays out of the sitemap. */
  published: boolean
  /** Standard price in US dollars; per month for the monthly plan. */
  standard: number
  /** Price with a case study agreement, or null when it is not available. */
  caseStudy: number | null
  billing: 'once' | 'month'
  /** Monthly plan only: the case study price covers this many months, then the standard price applies. */
  caseStudyMonths?: number
  delivery: string
  /** What the buyer says when this is the right package. */
  problem: string
  includes: string[]
  limit: string
  /** null where the owner has not written one. */
  notIncluded: string | null
  payment: PaymentTerms
  /** Service pages (/services/[slug]) this package belongs to; the first is the main one. */
  services: string[]
}

export const PACKAGES: PricingPackage[] = [
  {
    slug: 'store-fix-plan',
    name: 'Store Fix Plan',
    published: true,
    standard: 165,
    caseStudy: null,
    billing: 'once',
    delivery: '3 working days',
    problem: 'You want to know what to fix before paying for the work',
    includes: ['A ranked list of problems with screenshots, reasons and how to fix each one'],
    limit: 'Up to 10 fixes',
    notIncluded: 'Making the changes.',
    payment: 'full',
    services: ['brand-positioning'],
  },
  {
    slug: 'conversion-fix-sprint',
    name: 'Conversion Fix Sprint',
    published: true,
    standard: 990,
    caseStudy: 742.5,
    billing: 'once',
    delivery: '5 to 7 days',
    problem: 'People visit but don’t buy',
    includes: ['Review of product page, cart and checkout path', 'Agreed fixes', 'Before and after screenshots', 'List of changes'],
    limit: 'Up to 8 fixes on the current theme',
    notIncluded: 'A full redesign, a new theme, ads, product photography, paid apps, or a promise of a sales number.',
    payment: 'halves',
    services: ['commerce-experience'],
  },
  {
    slug: 'found-and-tracked-sprint',
    name: 'Found & Tracked Sprint',
    published: false,
    standard: 800,
    caseStudy: 600,
    billing: 'once',
    delivery: '5 to 7 days',
    problem: 'Buyers can’t find you, or you can’t trust your numbers',
    includes: ['Search titles, descriptions and headings', 'Basic indexing checks', 'GA4 and Meta tracking', 'One test order and one report'],
    limit: 'Up to 10 priority pages',
    notIncluded: 'A promise of rankings or traffic. Search changes usually take weeks to show.',
    payment: 'halves',
    services: ['discovery-traffic', 'digital-systems'],
  },
  {
    slug: 'repeat-buyer-setup',
    name: 'Repeat Buyer Setup',
    published: false,
    standard: 1000,
    caseStudy: 750,
    billing: 'once',
    delivery: '7 to 10 days',
    problem: 'Customers buy once and don’t come back',
    includes: ['Abandoned cart and post-purchase flows', 'Copy, design and testing', 'A short guide'],
    limit: '2 flows, 6 emails in total',
    notIncluded: 'Your email tool subscription, SMS, or ongoing campaigns.',
    payment: 'halves',
    services: ['retention-growth'],
  },
  {
    slug: 'trust-and-creative-pack',
    name: 'Trust & Creative Pack',
    published: false,
    standard: 1200,
    caseStudy: 900,
    billing: 'once',
    delivery: '7 to 14 days',
    problem: 'Your product looks better in person than online',
    includes: ['Creative brief and shot list', 'Edited videos and images from your footage', 'A trust section'],
    limit: '4 videos of up to 30 seconds, 6 images, 1 trust section',
    notIncluded: 'Creator fees and product shipping, which are charged at cost.',
    payment: 'halves',
    services: ['creative-ugc'],
  },
  {
    slug: 'monthly-growth-plan',
    name: 'Monthly Growth Plan',
    published: false,
    standard: 770,
    caseStudy: 577.5,
    billing: 'month',
    caseStudyMonths: 3,
    delivery: '3-month minimum',
    problem: 'You want steady improvements every month',
    includes: ['A monthly priority call', 'The agreed work', 'A short report'],
    limit: 'Up to 10 hours a month. Unused hours do not roll over',
    notIncluded: null,
    payment: 'monthly',
    services: ['commerce-experience', 'discovery-traffic', 'retention-growth', 'creative-ugc'],
  },
]

export function getPackage(slug: PackageSlug): PricingPackage {
  return PACKAGES.find((pkg) => pkg.slug === slug)!
}

/** The package shown on a service page and its card on /services: the first in the list above that belongs to the service. */
export function servicePackage(service: string): PricingPackage {
  return PACKAGES.find((pkg) => pkg.services.includes(service))!
}

export function packagePath(slug: PackageSlug): string {
  return `${PRICING_PATH}/${slug}`
}

/** The package's own page, or null while it has not been built. The only way pages should link to a package. */
export function publishedPath(pkg: PricingPackage): string | null {
  return pkg.published ? packagePath(pkg.slug) : null
}

/** 990 → $990, 742.5 → $742.50, 1200 → $1,200 */
export function money(amount: number): string {
  return `$${amount.toLocaleString('en-US', Number.isInteger(amount) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const perMonth = (pkg: PricingPackage) => (pkg.billing === 'month' ? ' a month' : '')

/** "$990", "$770 a month" */
export function standardPrice(pkg: PricingPackage): string {
  return `${money(pkg.standard)}${perMonth(pkg)}`
}

/** "$742.50", "$577.50 a month", or null when there is no case study price. */
export function caseStudyPrice(pkg: PricingPackage): string | null {
  return pkg.caseStudy === null ? null : `${money(pkg.caseStudy)}${perMonth(pkg)}`
}

/** Monthly plan: what happens after the lower price ends. Null for one-off packages. */
export function caseStudyTransition(pkg: PricingPackage): string | null {
  return pkg.caseStudyMonths ? `The lower price covers your first ${pkg.caseStudyMonths} months. After that, the plan is ${standardPrice(pkg)}.` : null
}

const STORE_FIX_PRICE = money(getPackage('store-fix-plan').standard)

export const PRICING_RULES = {
  caseStudyLabel: `With case study agreement: ${PRICING_SETTINGS.caseStudyPercent}% less`,
  /** The condition in full: always shown beside the prices on a package page and once on /pricing. */
  caseStudyCondition: `Pay ${PRICING_SETTINGS.caseStudyPercent}% less if you agree to let us document the project. We’ll ask for your separate written approval before we publish your name, screenshots, words or results. Confidential information stays private.`,
  /** Its first sentence, for the package cards. */
  caseStudyShort: `Pay ${PRICING_SETTINGS.caseStudyPercent}% less if you agree to let us document the project.`,
  storeFixPlanFixed: `The Store Fix Plan is always ${STORE_FIX_PRICE}.`,
  credit: `If you book a sprint within ${PRICING_SETTINGS.creditDays} days, the ${STORE_FIX_PRICE} comes off its standard price.`,
  creditLimit: 'It cannot be combined with the case study price.',
} as const
