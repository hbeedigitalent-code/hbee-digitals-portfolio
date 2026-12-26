/**
 * Copy for /pricing and its package pages (owner approved, guide chapter 6). Prices, limits, delivery and payment terms are not
 * written here: they come from lib/pricing/packages.ts.
 */
import { COMPANY } from '../../../lib/site/company'
import { BOOK_CALL_HREF, GROWTH_REVIEW_HREF } from '../../../lib/site/routes'
import { PRICING_RULES, caseStudyPrice, getPackage, standardPrice, type PackageSlug } from '../../../lib/pricing/packages'

const sprint = getPackage('conversion-fix-sprint')

export const META = {
  pricing: {
    title: 'Shopify Service Pricing | Hbee Digitals',
    description: 'Fixed prices for Shopify conversion fixes, SEO and tracking, email flows and monthly support. See what each package includes and what it costs.',
  },
  sprint: {
    title: 'Shopify Conversion Fix Sprint | Hbee Digitals',
    description: 'We find what stops visitors buying from your Shopify store and fix the agreed issues in 5 to 7 days. Fixed scope and price, with no sales promises.',
  },
  plan: {
    title: 'Shopify Store Audit and Fix Plan | Hbee Digitals',
    description: 'Get a written list of what to fix first in your Shopify store, why it matters and how to do it. Use it yourself or give it to your developer.',
  },
} as const

export const BOOK = { label: 'Book a free 30-minute call', href: BOOK_CALL_HREF } as const
export const REVIEW = { lead: 'Not sure what you need?', label: 'Start with a free Growth Review', href: GROWTH_REVIEW_HREF } as const

/* ── /pricing ── */

export const HERO = {
  headline: 'Know the price before you book a call',
  text: 'Every package has a fixed scope and a fixed price, agreed in writing before work starts. Pick the problem that sounds like your store.',
}

/** The order of the hero's problem list. */
export const PROBLEM_ORDER: PackageSlug[] = [
  'conversion-fix-sprint',
  'found-and-tracked-sprint',
  'repeat-buyer-setup',
  'trust-and-creative-pack',
  'monthly-growth-plan',
  'store-fix-plan',
]

export const CARDS = {
  headline: 'Pick the step that fits',
  detailsLink: 'See what’s included',
  /** The three main choices, with their approved captions and one-line summaries. The other three follow. */
  main: [
    { slug: 'store-fix-plan', caption: 'Know what to fix', summary: 'Up to 10 fixes, in order' },
    { slug: 'conversion-fix-sprint', caption: 'Start here if you already have visitors', summary: 'Up to 8 agreed fixes in 5 to 7 days', lead: true },
    { slug: 'monthly-growth-plan', caption: 'Keep improving', summary: 'Up to 10 hours of work each month' },
  ] as { slug: PackageSlug; caption: string; summary: string; lead?: boolean }[],
  others: ['found-and-tracked-sprint', 'repeat-buyer-setup', 'trust-and-creative-pack'] as PackageSlug[],
}

export const CASE_STUDY = { headline: 'Pay less if we can show the work' }

export const EVERY_PROJECT = {
  headline: 'Every project includes',
  items: [
    'A written scope, price and start date.',
    'Changes made on a copy of your theme, published after you approve them.',
    'A list of changes with before and after screenshots.',
  ],
  extraTitle: 'Costs extra',
  extra: 'Paid apps, ad spend, creators, stock images and themes are charged at cost, and only after you say yes.',
}

export const HOW = {
  headline: 'How it works',
  steps: [
    { title: 'Talk', text: 'Book a free call, or send a Growth Review if you’d rather write.' },
    { title: 'Agree', text: 'Within one working day of the call, you get a one-page proposal.' },
    { title: 'Start', text: 'You pay 50% and give us access. We save your current numbers.' },
    { title: 'Finish', text: 'You review the work, we publish it, and you pay the other 50%.' },
  ],
}

export const LAST = {
  headline: 'Bring your store link. We’ll tell you which package fits, or if none do.',
  small: `Registered company, ${COMPANY.registrationNumber}. Written scope, fixed price and a proper invoice on every project.`,
}

export const QUESTIONS = {
  headline: 'Pricing questions',
  items: {
    sales: { q: 'Do you guarantee more sales?', a: 'No. We guarantee the work we agreed. Sales also depend on your product, prices and traffic.' },
    review: {
      q: 'What’s the difference between the Growth Review and the Store Fix Plan?',
      a: 'The free review tells you which area to look at first. The plan is a written list of exact fixes, in order, that anyone can carry out.',
    },
    wrong: { q: 'What if I choose the wrong package?', a: 'We’ll tell you on the call, before you pay for anything.' },
    parts: {
      q: 'Can I pay in parts?',
      a: 'Projects are 50% to start and 50% on delivery. Monthly support is paid at the start of each month. The Store Fix Plan is paid in full before we start.',
    },
    share: { q: 'Do you take a share of sales instead?', a: 'No. Fixed prices keep it clear for both of us.' },
    redesign: { q: 'Do you do full redesigns?', a: 'Yes, priced after a call, because the size varies a lot from store to store.' },
    reply: { q: 'How fast will you reply?', a: 'Within 24 hours.' },
  },
}
export type QuestionKey = keyof typeof QUESTIONS.items

/* ── Conversion Fix Sprint ── */

export const SPRINT = {
  headline: 'Your visitors are interested. Let’s fix what stops them buying.',
  text: `In 5 to 7 days, we go through your product page, cart and path to checkout, agree the fixes that matter most, and make them. ${standardPrice(sprint)}, or ${caseStudyPrice(sprint)} with a case study agreement.`,
  signsTitle: 'This is for you if',
  signs: [
    'People reach your product pages but few add to cart.',
    'Carts fill up, but orders don’t follow.',
    'You’ve paid for ads or a new theme and sales haven’t moved.',
  ],
  getTitle: 'You get',
  get: [
    'A review of the product page, cart and checkout path on a phone and a computer, with the issues ranked.',
    'Up to 8 agreed fixes on your current theme: page layout and wording, delivery and returns information, trust signals and buttons.',
    'Before and after screenshots and a one-page list of changes.',
    'The numbers to watch over the next 30 days, and what they mean.',
  ],
  notTitle: 'Not included',
  timelineTitle: 'Timeline',
  timeline: [
    { day: 'Day 1', text: 'You give us access. We save your numbers and review the store.' },
    { day: 'Day 2', text: 'You see the ranked issues and approve what we fix.' },
    { day: 'Days 3 to 5', text: 'We make the changes on a copy of your theme.' },
    { day: 'Day 6', text: 'You check them on your phone.' },
    { day: 'Day 7', text: 'We publish, and you get the list of changes.' },
  ],
  needTitle: 'We need',
  need: 'Staff access, one person who can approve changes, and replies within a day.',
  last: 'Before you pay for more visitors, make the most of the ones you have.',
  questions: ['sales', 'wrong', 'parts', 'redesign'] as QuestionKey[],
}

/** The published project whose before and after images the sprint page shows (read from the portfolio, never copied). */
export const EXAMPLE = {
  slug: 'beautovia-essence-transformation',
  href: '/case-studies/beautovia-essence-transformation',
  headline: 'Example: Beautovia Essence',
  text: 'The store before and after our design work. These images show the design changes only, not sales results.',
  link: 'View the case study',
  beforeAlt: 'Beautovia Essence store before the design work',
  afterAlt: 'Beautovia Essence store after the design work',
}

/* ── Store Fix Plan ── */

export const PLAN = {
  headline: 'Know what to fix first, and why',
  text: `We go through your store the way a first-time buyer would and write you a list of what to fix, in order. Do it yourself, hand it to your developer, or ask us. ${PRICING_RULES.credit}`,
  getTitle: 'You get',
  get: 'Up to 10 ranked problems with screenshots, why each one matters, how to fix it, and what to leave alone for now.',
  notTitle: 'Not included',
  questions: ['review', 'wrong', 'parts', 'reply'] as QuestionKey[],
}

/** Made for the page, and labelled as a sample on it. General advice only: no store, results or numbers. */
export const SAMPLE = {
  headline: 'What a page of the plan looks like',
  label: 'Sample page. Not a real store.',
  hint: 'Tap a problem to see its reason and fix.',
  whyLabel: 'Why it matters',
  fixLabel: 'How to fix it',
  problems: [
    {
      title: 'The delivery cost only appears at checkout',
      why: 'Buyers who expected a lower total stop to think again, and some leave.',
      fix: 'Show the delivery cost and time under the price on every product page.',
    },
    {
      title: 'On a phone, “Add to cart” is far down the page',
      why: 'Someone who is ready to buy has to look for the button.',
      fix: 'Move the long description into rows that open below the button.',
    },
    {
      title: 'The photos don’t show the size',
      why: 'Buyers can’t pick the product up, so they guess, or don’t buy.',
      fix: 'Add one photo of the product in someone’s hand.',
    },
    {
      title: 'The returns policy is hard to find',
      why: 'A first-time buyer wants to know what happens if it isn’t right.',
      fix: 'Add one line about returns beside the button, with a link to the full policy.',
    },
  ],
  leaveLabel: 'Leave alone for now',
  leave: 'The logo and colours. They’re clear, and changing them won’t solve the problems above.',
}
