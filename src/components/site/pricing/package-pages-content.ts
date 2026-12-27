/**
 * Copy for the four package pages after the first two (owner approved, guide chapters 6 and 8). Prices, limits, delivery and
 * payment terms come from lib/pricing/packages.ts and are never typed here. The signs are the ones already published on the
 * matching service pages. Everything in a `sample` is made for the page and labelled as a sample on it.
 */
import { caseStudyPrice, getPackage, standardPrice, type PackageSlug, type PricingPackage } from '../../../lib/pricing/packages'
import { CREATIVE_UGC_SEMANTIC } from '../capability/creative-ugc-semantic'
import { DIGITAL_SYSTEMS_SEMANTIC } from '../capability/digital-systems-semantic'
import { DISCOVERY_TRAFFIC_SEMANTIC } from '../capability/discovery-traffic-semantic'
import { RETENTION_GROWTH_SEMANTIC } from '../capability/retention-growth-semantic'
import type { SamplePoint } from '../capability/service-page-content'
import type { QuestionKey } from './pricing-content'

export type PackagePageSlug = Exclude<PackageSlug, 'store-fix-plan' | 'conversion-fix-sprint'>

export interface PackagePageCopy {
  meta: { title: string; description: string }
  headline: string
  text: string
  signs: string[]
  get: string[]
  getNote?: string
  /** In place of "Not included" where the owner wrote none. */
  goodToKnow?: string[]
  sample: { headline: string; text: string; label: string; legend: string; hint: string; points: SamplePoint[] }
  questions: QuestionKey[]
}

const either = (pkg: PricingPackage) => `${standardPrice(pkg)}, or ${caseStudyPrice(pkg)} with a case study agreement.`
const sign = (from: { symptoms: { items: { name: string }[] } }, index: number) => `${from.symptoms.items[index].name}.`

const found = getPackage('found-and-tracked-sprint')
const repeat = getPackage('repeat-buyer-setup')
const creative = getPackage('trust-and-creative-pack')
const monthly = getPackage('monthly-growth-plan')

export const PACKAGE_PAGES: Record<PackagePageSlug, PackagePageCopy> = {
  'found-and-tracked-sprint': {
    meta: {
      title: 'Shopify SEO and Tracking Setup | Hbee Digitals',
      description: 'Fix the search basics on your top Shopify pages and set up GA4 and Meta tracking you can trust. Fixed scope, tested and explained in 5 to 7 days.',
    },
    headline: 'Help buyers find you, and see what brings them in',
    text: `Your best products should be easy to find in search, and your numbers should match your real orders. We work on both in 5 to 7 days. ${either(found)}`,
    signs: [sign(DISCOVERY_TRAFFIC_SEMANTIC, 0), sign(DISCOVERY_TRAFFIC_SEMANTIC, 2), sign(DIGITAL_SYSTEMS_SEMANTIC, 0)],
    get: [
      'Titles, descriptions and headings fixed on up to 10 priority pages.',
      'Basic indexing checks.',
      'GA4 and Meta tracking set up and checked with one test order.',
      'One simple report.',
    ],
    sample: {
      headline: 'From unclear to clear',
      text: 'The same bag in a search result, beside a simple report of where the orders came from.',
      label: 'Sample store',
      legend: 'A search result before and after, and the orders report',
      hint: 'Switch the search result, then read the report. The numbers are made up.',
      points: [
        { question: 'Unclear search result', answer: '“Home | Sample Store” doesn’t say what the store sells, so a buyer has no reason to choose it.' },
        { question: 'Clear search result', answer: 'The title names the product and what it’s for. The line below answers the next question.' },
        { question: 'A simple orders report', answer: 'It shows what brought each order in, and the total matches the orders in the store.' },
      ],
    },
    questions: ['sales', 'wrong', 'parts', 'reply'],
  },
  'repeat-buyer-setup': {
    meta: {
      title: 'Shopify Email Flow Setup | Hbee Digitals',
      description: 'Get abandoned cart and post-purchase emails written, designed and tested for your Shopify store, with a short guide to reading the results.',
    },
    headline: 'Give your customers a reason to come back',
    text: `You’ve already paid to win the first order. We set up the emails that follow an abandoned cart and a first purchase, so more of that effort can turn into a second one. ${either(repeat)}`,
    signs: [sign(RETENTION_GROWTH_SEMANTIC, 0), sign(RETENTION_GROWTH_SEMANTIC, 2), sign(RETENTION_GROWTH_SEMANTIC, 3)],
    get: [
      'An abandoned cart flow and a post-purchase flow, with 6 emails in total.',
      'Every email written, designed and tested in your email tool.',
      'A short guide to reading the results.',
    ],
    sample: {
      headline: 'From cart to delivery, one email at a time',
      text: 'Six example emails for a sample store. We agree yours with you.',
      label: 'Sample emails',
      legend: 'The email a customer gets at each point, from cart to delivery',
      hint: 'Move along the timeline to preview each email. Timings are examples.',
      points: [
        { question: 'An hour after leaving the cart', answer: '“Your bag is still here.” Reminds them what they chose.' },
        { question: 'The next day', answer: '“Will it fit your laptop?” Answers a likely doubt.' },
        { question: 'Two days later', answer: '“Questions before you order?” Makes it easy to ask.' },
        { question: 'Right after ordering', answer: '“Thanks. Here’s what happens next.” Says when it ships and how to follow it.' },
        { question: 'When it’s delivered', answer: '“How to look after your bag.” Helps them get more from what they bought.' },
        { question: 'A month later', answer: '“A pouch that fits inside.” Suggests one product that goes with the first.' },
      ],
    },
    questions: ['sales', 'wrong', 'parts', 'reply'],
  },
  'trust-and-creative-pack': {
    meta: {
      title: 'UGC and Product Creative for Shopify | Hbee Digitals',
      description: 'Product videos and images planned and edited for your Shopify store and ads, with a trust section placed where shoppers hesitate before buying.',
    },
    headline: 'Show people what it’s like to own your product',
    text: `Shoppers can’t pick it up and try it. Good creative helps them imagine it. We plan and edit product videos and images for your store and ads, and place proof where buyers hesitate. ${either(creative)}`,
    signs: [sign(CREATIVE_UGC_SEMANTIC, 2), sign(CREATIVE_UGC_SEMANTIC, 4), sign(CREATIVE_UGC_SEMANTIC, 5)],
    get: ['A creative brief and shot list.', '4 edited videos of up to 30 seconds.', '6 edited images.', 'One trust section.'],
    getNote: 'We work from your footage and photos.',
    /* The drawing and its three points are the ones on the Creative & UGC service page. */
    sample: {
      headline: 'What each picture tells a shopper',
      text: 'The same product shown three ways. This is a drawn example, not client work.',
      label: 'Sample store',
      legend: 'The same product shown three ways',
      hint: 'Switch the picture to see what each one tells a shopper.',
      points: [],
    },
    questions: ['sales', 'wrong', 'parts', 'reply'],
  },
  'monthly-growth-plan': {
    meta: {
      title: 'Monthly Shopify Growth Plan | Hbee Digitals',
      description: 'Up to 10 hours of Shopify improvements each month across your website, search, emails and creative, with one clear priority agreed at the start.',
    },
    headline: 'One useful improvement after another, every month',
    text: 'Your store keeps changing, and so do your customers. You get up to 10 hours of work a month across your website, search, emails and creative. We agree the priority together each month.',
    signs: ['You want steady improvements every month.', 'Your store keeps changing, and so do your customers.', 'You’ve finished a sprint, so we already know your store.'],
    get: ['A monthly priority call.', 'The agreed work.', 'A short report on what changed and what comes next.'],
    goodToKnow: [
      `${standardPrice(monthly)}, or ${caseStudyPrice(monthly)} for the first ${monthly.caseStudyMonths} months with a case study agreement.`,
      `${monthly.delivery}.`,
      'Unused hours do not roll over.',
      'The plan works best after a sprint, when we already know your store.',
    ],
    sample: {
      headline: 'What a month can look like',
      text: 'One priority, from the first call to the report.',
      label: 'Sample month',
      legend: 'A sample month: priority, work, check and report',
      hint: 'Follow one improvement through the month.',
      points: [
        { question: 'Priority', answer: 'On the call, we agree what matters most. In this example, buyers can’t see the delivery cost early enough.' },
        { question: 'Work', answer: 'We make the change. Here, the delivery cost and time go under the price.' },
        { question: 'Check', answer: 'We test the change before you get the report. Here, that means a phone, a computer and one test order.' },
        { question: 'Report', answer: 'You get a short note on what changed and what comes next.' },
      ],
    },
    questions: ['sales', 'wrong', 'parts', 'share'],
  },
}

export const PACKAGE_LABELS = {
  signs: 'This is for you if',
  get: 'You get',
  not: 'Not included',
  goodToKnow: 'Good to know',
} as const

/** Published store design projects, shown on the Trust & Creative Pack page. One that is not published is left out. */
export const GALLERY = {
  slugs: ['beautovia-essence-transformation', 'free-pour-jennys', 'seed-to-surf'],
  headline: 'Real work: store design',
  text: 'These are published Shopify store projects, not videos or UGC. They show the design work we delivered, not sales results.',
  caption: 'Store design',
}
