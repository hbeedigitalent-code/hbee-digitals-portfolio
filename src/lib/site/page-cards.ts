// src/lib/site/page-cards.ts
//
// Titles for the generated social-preview cards of key static pages (GET /og/page/{slug}).
// Only slugs listed here get a card; anything else is a 404, the same rule as articles and projects.
// Titles are fixed editorial text: no request data reaches the image.

export const PAGE_CARD_TITLES: Record<string, string> = {
  'growth-programme': '2027 Store Growth Programme',
  'growth-support': 'Growth Support Initiative: practical improvements for your store',
  'growth-review': 'Free Shopify Growth Review: find what to fix first',
  pricing: 'Shopify service pricing: know the price before you book a call',
  'conversion-fix-sprint': 'Conversion Fix Sprint: fix what stops visitors buying',
  'store-fix-plan': 'Store Fix Plan: know what to fix first, and why',
  'found-and-tracked-sprint': 'Found & Tracked Sprint: help buyers find you, and see what brings them in',
  'repeat-buyer-setup': 'Repeat Buyer Setup: give your customers a reason to come back',
  'trust-and-creative-pack': 'Trust & Creative Pack: show people what it’s like to own your product',
  'monthly-growth-plan': 'Monthly Growth Plan: one useful improvement after another, every month',
  services: 'Ecommerce growth services for Shopify brands',
}

export function pageCardTitle(slug: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(PAGE_CARD_TITLES, slug) ? PAGE_CARD_TITLES[slug] : undefined
}
