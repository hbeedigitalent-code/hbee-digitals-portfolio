// src/lib/site/page-cards.ts
//
// Titles for the generated social-preview cards of key static pages (GET /og/page/{slug}).
// Only slugs listed here get a card; anything else is a 404, the same rule as articles and projects.
// Titles are fixed editorial text: no request data reaches the image.

import { generatedSocialImage, type SocialImage } from '@/lib/site/social-image'

export const PAGE_CARD_TITLES: Record<string, string> = {
  'growth-programme': '2027 Store Growth Programme',
  'growth-support': 'A smaller way to improve your store',
  'growth-review': 'Free Shopify Growth Review: find what to fix first',
  pricing: 'Shopify service pricing: know the price before you book a call',
  'conversion-fix-sprint': 'Conversion Fix Sprint: fix what stops visitors buying',
  'store-fix-plan': 'Store Fix Plan: know what to fix first, and why',
  'found-and-tracked-sprint': 'Found & Tracked Sprint: help buyers find you, and see what brings them in',
  'repeat-buyer-setup': 'Repeat Buyer Setup: give your customers a reason to come back',
  'trust-and-creative-pack': 'Trust & Creative Pack: show people what it’s like to own your product',
  'monthly-growth-plan': 'Monthly Growth Plan: one useful improvement after another, every month',
  services: 'Ecommerce growth services for Shopify brands',
  'brand-positioning': 'Brand & Positioning: make it clear who your product is for',
  'digital-systems': 'Digital Systems & Analytics: know which visits become orders',
  'creative-ugc': 'Creative & UGC: show shoppers what your product is like to use',
  'discovery-traffic': 'Traffic & Visibility: help the right buyers find your products',
  'commerce-experience': 'Website & Conversion: help your store answer buyers’ questions',
  'retention-growth': 'Retention & Customer Value: give customers a reason to come back',
  about: 'About Hbee Digitals: ecommerce growth studio in Abuja',
  contact: 'Contact Hbee Digitals: we reply within 24 hours',
  'book-a-call': 'Book your free 30-minute call',
  'how-we-work': 'How Hbee approaches ecommerce growth',
  work: 'Ecommerce work and case studies',
  'case-studies': 'Ecommerce case studies',
  insights: 'Ecommerce growth insights for Shopify brands',
  'bfcm-readiness-checklist': '15-point BFCM readiness checklist',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  cookies: 'Cookie Policy',
}

/** The share image of a static page: its own card, versioned by its title. */
export function pageCard(slug: keyof typeof PAGE_CARD_TITLES): SocialImage {
  const title = PAGE_CARD_TITLES[slug]
  if (!title) throw new Error(`No share card title for "${slug}"`)
  return generatedSocialImage('page', slug, `${title}. Hbee Digitals.`, [title])
}

export function pageCardTitle(slug: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(PAGE_CARD_TITLES, slug) ? PAGE_CARD_TITLES[slug] : undefined
}
