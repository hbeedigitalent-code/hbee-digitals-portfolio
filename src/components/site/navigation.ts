/**
 * Public-site navigation.
 *
 * Top menu: Services, Pricing, Work, How We Work, Insights, About and Contact, then
 * Client Portal and the booking button. The legacy
 * /portfolio, /blog, /process, /growth-readiness and /assessment routes
 * redirect to the current ones (next.config.js).
 *
 * Client Portal points at the existing /client-login, which hands off to
 * /client-portal.
 */

import { GROWTH_PROGRAMME } from '../../lib/growth-programme/settings'
import { COMPANY } from '../../lib/site/company'
import { INSIGHT_CAPABILITIES, insightCapabilityHref } from '../../lib/site/insight-capabilities'
import { BOOK_CALL_HREF } from '../../lib/site/routes'
import { SERVICE_GROUPS } from './services/services-content'

export interface SiteLink {
  label: string
  href: string
}

/** Shows Pricing in the top menu and the footer. If the page is ever withdrawn, set this to false and redirect /pricing again. */
export const PRICING_PUBLISHED = true
const PRICING: SiteLink[] = PRICING_PUBLISHED ? [{ label: 'Pricing', href: '/pricing' }] : []

export const PRIMARY_NAV: SiteLink[] = [
  { label: 'Services', href: '/services' },
  ...PRICING,
  { label: 'Work', href: '/work' },
  { label: 'How We Work', href: '/how-we-work' },
  { label: 'Insights', href: '/insights' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
]

export const UTILITY_NAV: SiteLink = { label: 'Client Portal', href: '/client-login' }

/** Routes that belong to a primary item without sitting beneath its path (Case Studies sit under Work). */
const NAV_ALIASES: Record<string, string[]> = { '/work': ['/case-studies'] }

/** Active state for a primary item: its own path, anything beneath it, or a declared sibling route. */
export function isNavActive(pathname: string, href: string) {
  return [href, ...(NAV_ALIASES[href] ?? [])].some((base) => pathname === base || pathname.startsWith(`${base}/`))
}

/** Case Studies exist publicly only in creative mode (the route is a 404 otherwise). The env value is inlined at build. */
function caseStudiesEnabled() {
  try {
    return process.env.NEXT_PUBLIC_PORTFOLIO_CREATIVE_ENABLED === 'true'
  } catch {
    return false
  }
}
const CASE_STUDIES_ENABLED = caseStudiesEnabled()

/** The Growth Review action used inside pages and menus. */
export const PRIMARY_CTA: SiteLink = { label: 'Start Growth Review', href: '/growth-review' }

/** The header's one button, and the footer's booking row. */
export const HEADER_CTA: SiteLink = { label: 'Book a free call', href: BOOK_CALL_HREF }
export const FOOTER_BOOKING = {
  lead: 'Bring your store link. We’ll tell you what we’d fix first.',
  label: 'Book a free 30-minute call',
  href: BOOK_CALL_HREF,
} as const

/* ── Mega-menus ──────────────────────────────────────────────────
   ONE navigation system, DIFFERENT content depths. Every primary item opens
   the same full-width panel; what goes inside — and therefore the panel's
   height — is set by this data, never by a fixed height.

   Shaped like the data a CMS loader would return, so Work and Insight
   categories (and later a real featured project/article) can be supplied
   dynamically without touching SiteDesktopNav / SiteNav. Capability entries
   use the existing detail routes; stage entries target overview anchors. */

export interface NavMenuLink extends SiteLink {
  description?: string
}

export interface NavMenuColumn {
  title?: string
  /**
   * stack  name + description, one per row        (Services)
   * grid   names only, two per row                (Work, Insight topics)
   * steps  numbered sequence across the panel     (How We Work)
   * lead   one prominent destination              (Latest insights)
   * topics capability icon + name, two per row    (Insight topics)
   * pages  name + description, side by side       (About)
   */
  layout: 'stack' | 'grid' | 'steps' | 'lead' | 'topics' | 'pages'
  /** Relative width inside the panel's primary area (default 1). */
  span?: number
  /** grid only: links per row (default 2). */
  perRow?: 2 | 3
  links: NavMenuLink[]
}

export interface NavMenuAside {
  title?: string
  text: string
  cta?: SiteLink & { variant: 'conversion' | 'secondary' }
  /**
   * branded  Mist plane: stem + Connection Gap, one orange Signal, Sweep (Services only)
   * node     quiet block marked with a single structural Node (Work)
   * quiet    hairline-separated editorial note
   */
  emphasis: 'branded' | 'node' | 'quiet'
}

export interface NavMenu {
  /** Content depth — sets vertical rhythm only; height stays content-driven. */
  depth: 'deep' | 'medium' | 'compact'
  columns: NavMenuColumn[]
  /** Section overview link, shown beneath the columns. */
  overview?: SiteLink
  aside?: NavMenuAside
  /**
   * Columns of the shared 12-column grid given to the primary area and the
   * aside (default 8 / 4). Short menus use a narrower primary area so content
   * doesn't leave a wide empty middle.
   */
  split?: { primary: number; aside: number }
}

export const NAV_MENUS: Record<string, NavMenu> = {
  '/services': {
    depth: 'deep',
    columns: [
      {
        title: 'Foundation',
        layout: 'stack',
        links: [
          { label: 'Brand & Positioning', href: '/services/brand-positioning', description: 'Who you are for, and why you.' },
          { label: 'Digital Systems & Analytics', href: '/services/digital-systems', description: 'The platform the business runs on.' },
        ],
      },
      {
        title: 'Activation',
        layout: 'stack',
        links: [
          { label: 'Creative & UGC', href: '/services/creative-ugc', description: 'Assets that earn attention and belief.' },
          { label: 'Traffic & Visibility', href: '/services/discovery-traffic', description: 'Reach the people most likely to buy.' },
        ],
      },
      {
        title: 'Growth',
        layout: 'stack',
        links: [
          { label: 'Website & Conversion', href: '/services/commerce-experience', description: 'Less friction between interest and purchase.' },
          { label: 'Retention & Customer Value', href: '/services/retention-growth', description: 'Value that lasts past the first order.' },
        ],
      },
    ],
    overview: { label: 'All services', href: '/services' },
    aside: {
      emphasis: 'branded',
      title: 'Not sure what you need?',
      text: 'Most growth problems span more than one capability. The Growth Review helps identify which one deserves attention first.',
      cta: { ...PRIMARY_CTA, variant: 'conversion' },
    },
  },
  '/work': {
    depth: 'medium',
    columns: [
      {
        title: 'Browse work',
        layout: 'grid',
        perRow: 2,
        // Only categories that exist in the published portfolio (Beauty, Beverage). The /work filter shows the live list.
        links: [
          { label: 'All Work', href: '/work' },
          ...(CASE_STUDIES_ENABLED ? [{ label: 'Case Studies', href: '/case-studies' }] : []),
          { label: 'Beauty', href: '/work?category=beauty' },
          { label: 'Beverage', href: '/work?category=beverage' },
        ],
      },
    ],
    aside: {
      emphasis: 'node',
      title: 'Selected work',
      text: 'Explore how Hbee approaches real business problems, from the first constraint to measurable progress.',
    },
  },
  '/how-we-work': {
    depth: 'compact',
    columns: [
      {
        title: 'How Hbee works',
        layout: 'steps',
        links: [
          { label: 'Assess', href: '/how-we-work#assess', description: 'Understand the business and current constraints.' },
          { label: 'Prioritize', href: '/how-we-work#prioritize', description: 'Identify what deserves attention first.' },
          { label: 'Build', href: '/how-we-work#build', description: 'Create the required systems, experiences or assets.' },
          { label: 'Activate', href: '/how-we-work#activate', description: 'Put the work into motion.' },
          { label: 'Optimize', href: '/how-we-work#optimize', description: 'Measure, learn and improve.' },
        ],
      },
    ],
    overview: { label: 'Explore How We Work', href: '/how-we-work' },
    aside: { emphasis: 'quiet', text: 'We start with the business, not the service.' },
    split: { primary: 9, aside: 3 },
  },
  '/insights': {
    depth: 'medium',
    columns: [
      {
        title: 'Latest',
        layout: 'lead',
        links: [{ label: 'Latest insights', href: '/insights', description: 'Every article, newest first.' }],
      },
      {
        title: 'By capability',
        layout: 'topics',
        span: 2,
        // Same capability keys the /insights hub filters on (one source: insight-capabilities).
        links: INSIGHT_CAPABILITIES.map((capability) => ({ label: capability.name, href: insightCapabilityHref(capability.slug) })),
      },
    ],
    aside: { emphasis: 'quiet', text: 'Ideas for building better digital businesses.' },
  },
  '/about': {
    depth: 'compact',
    columns: [
      {
        title: 'About Hbee',
        layout: 'pages',
        links: [
          { label: 'About Hbee', href: '/about', description: 'Who we are and the people behind the work.' },
          { label: 'Our approach', href: '/about#approach', description: 'Diagnose first. Then build.' },
          { label: 'Contact', href: '/contact', description: 'Send a message or find our details.' },
        ],
      },
    ],
    aside: {
      emphasis: 'quiet',
      text: 'Digital growth works better when brand, experience, technology, creative and growth systems connect.',
      cta: { label: 'Talk to Our Team', href: '/contact', variant: 'secondary' },
    },
  },
}

/** The six capabilities in their approved group order. */
export const CAPABILITIES: SiteLink[] = SERVICE_GROUPS.flatMap((group) =>
  group.capabilities.map((capability) => ({ label: capability.name, href: `/services/${capability.slug}` })),
)

export interface FooterColumn {
  title: string
  links: SiteLink[]
}

/** Short service names, in the approved footer order. */
export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: 'Services',
    links: [
      { label: 'Website & Conversion', href: '/services/commerce-experience' },
      { label: 'Traffic & Visibility', href: '/services/discovery-traffic' },
      { label: 'Systems & Analytics', href: '/services/digital-systems' },
      { label: 'Creative & UGC', href: '/services/creative-ugc' },
      { label: 'Retention', href: '/services/retention-growth' },
      { label: 'Brand & Positioning', href: '/services/brand-positioning' },
    ],
  },
  {
    title: 'Company',
    links: [
      ...PRICING,
      { label: 'Work', href: '/work' },
      { label: 'How We Work', href: '/how-we-work' },
      // Only while the programme takes applications (lib/growth-programme/settings.ts).
      ...(GROWTH_PROGRAMME.applicationsOpen ? [{ label: '2027 Store Growth Programme', href: GROWTH_PROGRAMME.path }] : []),
      { label: 'Insights', href: '/insights' },
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
    ],
  },
]

export const LEGAL_LINKS: SiteLink[] = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Cookies', href: '/cookies' },
]

/** The public contact address (one source: lib/site/company). */
export const CONTACT_EMAIL = COMPANY.email
