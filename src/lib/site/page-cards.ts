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
  services: 'Ecommerce growth services for Shopify brands',
}

export function pageCardTitle(slug: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(PAGE_CARD_TITLES, slug) ? PAGE_CARD_TITLES[slug] : undefined
}
