/**
 * Service pages: opening sentences, sample visuals, price pitches, project examples and reading (owner approved, guide
 * chapter 2). The longer copy stays in capability-content.ts. Prices, package names and delivery come from
 * lib/pricing/packages.ts: a pitch receives them, it never types them. Relative imports only: offline tests load it.
 */
import { standardPrice, type PricingPackage } from '../../../lib/pricing/packages'
import type { CapabilitySlug } from '../services/capability-entities'

export interface SamplePoint {
  question: string
  answer: string
}

export interface ServicePageContent {
  opening: string
  sample: { legend: string; hint: string; points: SamplePoint[] }
  pitch: { problem: string; offer: (pkg: PricingPackage) => string }
  /** Preferred published project, and what its case study records. A project assigned in the admin shows when this one is not published. */
  project: { slug: string; text: string }
  /** Two published articles. One that is not published is left out. */
  reading: [string, string]
  related: CapabilitySlug
}

const BEAUTOVIA = 'beautovia-essence-transformation'

export const SERVICE_PAGES: Record<CapabilitySlug, ServicePageContent> = {
  'commerce-experience': {
    opening: 'Your visitors have questions before they buy. We help your store answer them and make checkout easier.',
    /* The homepage's sample product page: its points are LEAKS in home-page-content.ts. */
    sample: { legend: 'What helps or stops a buyer on a product page', hint: 'Tap a point to see what stops a buyer, and what helps.', points: [] },
    pitch: { problem: 'Visitors not buying?', offer: (pkg) => `We’ll fix up to 8 agreed issues in ${pkg.delivery}. ${standardPrice(pkg)} fixed.` },
    project: { slug: BEAUTOVIA, text: 'We restructured the homepage, made navigation simpler and improved how products are shown on phones and desktops.' },
    reading: ['identify-shopify-conversion-friction', 'how-to-build-product-pages-that-answer-buying-questions'],
    related: 'brand-positioning',
  },
  'discovery-traffic': {
    opening: 'Help the right buyers find your products when they are already looking.',
    sample: {
      legend: 'Which page should answer each search',
      hint: 'Choose a buyer’s search to see which page should answer it.',
      points: [
        { question: '“canvas day bag”', answer: 'The product page. They know what they want, so show the bag, its price and the button.' },
        { question: '“bags for work and gym”', answer: 'A collection page. They are still comparing, so show every bag that fits both.' },
        { question: '“how to clean a canvas bag”', answer: 'A short guide. Answer the question first, then link to the bag.' },
        { question: '“can I return a bag”', answer: 'The returns page. Say how long they have and what to do.' },
      ],
    },
    pitch: { problem: 'Hard to find in search?', offer: (pkg) => `Get your top pages fixed and your tracking working. ${standardPrice(pkg)} fixed.` },
    project: { slug: BEAUTOVIA, text: 'We made navigation simpler and gave key products a clearer place on the homepage, so visitors can find them.' },
    reading: ['why-shopify-store-not-appearing-google', 'how-to-build-product-pages-that-answer-buying-questions'],
    related: 'commerce-experience',
  },
  'digital-systems': {
    opening: 'Know which visits become orders, so you can stop guessing what to fix.',
    sample: {
      legend: 'One sample order, from ad click to report',
      hint: 'Follow one order and find the missing event.',
      points: [
        { question: 'Ad click', answer: 'A shopper clicks an ad. The visit arrives with its source, so this step is counted.' },
        { question: 'Added to cart', answer: 'The bag goes in the cart and the event is received.' },
        { question: 'Order placed', answer: 'The store has the order, but the purchase event never fires. This is the missing event.' },
        { question: 'Report', answer: 'It shows one click and no orders. A good ad looks like a bad one.' },
      ],
    },
    pitch: { problem: 'Don’t trust your numbers?', offer: (pkg) => `We’ll set up and test your tracking. ${standardPrice(pkg)} fixed.` },
    project: { slug: BEAUTOVIA, text: 'We built custom Shopify sections and a layout that works on phones as well as desktops.' },
    reading: ['identify-shopify-conversion-friction', 'klaviyo-flows-shopify-store-needs-first'],
    related: 'commerce-experience',
  },
  'creative-ugc': {
    opening: 'Show shoppers what your product is like to use, before they own it.',
    sample: {
      legend: 'The same product shown three ways',
      hint: 'Switch the picture to see what each one tells a shopper.',
      points: [
        { question: 'Plain photo', answer: 'Shows the shape and color. It doesn’t show the size or what fits inside.' },
        { question: 'Demonstration', answer: 'Shows a laptop and a bottle going in, so shoppers can judge the size.' },
        { question: 'Customer-style clip', answer: 'Shows someone carrying it on an ordinary day, in their own words.' },
      ],
    },
    pitch: { problem: 'Need better product content?', offer: (pkg) => `Four edited videos, six edited images and one trust section. ${standardPrice(pkg)} fixed.` },
    project: { slug: BEAUTOVIA, text: 'We added sections that show product benefits and build trust. This is store design work, not a UGC video project.' },
    reading: ['types-of-ugc-ecommerce-brand-needs', 'how-to-build-product-pages-that-answer-buying-questions'],
    related: 'discovery-traffic',
  },
  'retention-growth': {
    opening: 'Give first-time customers a useful reason to come back.',
    sample: {
      legend: 'The email a customer gets at each point',
      hint: 'Move along the timeline to preview each email. Timings are examples.',
      points: [
        { question: 'An hour after leaving the cart', answer: '“Your bag is still here.” Reminds them what they chose and answers a likely doubt, such as returns.' },
        { question: 'Right after ordering', answer: '“Thanks. Here’s what happens next.” Says when it ships and how to follow it.' },
        { question: 'A week after delivery', answer: '“How to look after your bag.” Helps them get more from what they bought.' },
        { question: 'A month later', answer: '“A pouch that fits inside.” Suggests one product that goes with the first.' },
      ],
    },
    pitch: { problem: 'Customers buying once?', offer: (pkg) => `Get your cart and post-purchase emails set up. ${standardPrice(pkg)} fixed.` },
    project: { slug: 'free-pour-jennys', text: 'We designed and improved this Shopify store. This is store design work, not an email setup.' },
    reading: ['klaviyo-flows-shopify-store-needs-first', 'first-five-things-customers-should-understand-about-your-brand'],
    related: 'commerce-experience',
  },
  'brand-positioning': {
    opening: 'Make it clear who your product is for and why it’s worth choosing.',
    sample: {
      legend: 'The same sample store with two headlines',
      hint: 'Compare the two headlines on the same store.',
      points: [
        { question: 'Vague: “Quality you can trust”', answer: 'Any store could say this. It doesn’t say who the bag is for or why to choose it.' },
        { question: 'Clear: “One bag for work and the gym”', answer: 'Says who it is for and why it’s useful, before they scroll.' },
      ],
    },
    pitch: {
      problem: 'Not clear why people should choose you?',
      offer: (pkg) => `Start with a ${pkg.name}, ${standardPrice(pkg)}. Larger brand projects are priced after a call.`,
    },
    project: { slug: BEAUTOVIA, text: 'The store looked like a generic template. We gave it its own visual direction for beauty and wellness shoppers.' },
    reading: ['first-five-things-customers-should-understand-about-your-brand', 'how-to-write-clear-ecommerce-value-proposition'],
    related: 'commerce-experience',
  },
}
