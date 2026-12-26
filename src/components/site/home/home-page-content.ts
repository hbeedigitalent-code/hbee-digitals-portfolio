/**
 * Homepage copy (owner approved, guide chapter 2). Prices are not written here: they come from lib/pricing/packages.ts.
 * home-content.ts holds the earlier growth-system copy: How We Work uses its six conditions.
 */
import { COMPANY, COMPANY_COPY } from '../../../lib/site/company'
import { GROWTH_PROGRAMME } from '../../../lib/growth-programme/settings'
import { BOOK_CALL_HREF, GROWTH_REVIEW_HREF } from '../../../lib/site/routes'
import type { PackageSlug } from '../../../lib/pricing/packages'

export const HOME_META = {
  title: 'Shopify & Ecommerce Conversion Studio | Hbee Digitals',
  description:
    'Getting store visitors but not enough sales? We find where your Shopify or ecommerce store loses buyers and fix it, with a fixed scope and price.',
} as const

export const BOOK = { label: 'Book a free 30-minute call', href: BOOK_CALL_HREF } as const

/** Shown only while GROWTH_PROGRAMME.applicationsOpen is true (lib/growth-programme/settings.ts). */
export const PROMO = {
  name: '2027 Store Growth Programme:',
  text: `apply for one of ${GROWTH_PROGRAMME.places} places.`,
  href: GROWTH_PROGRAMME.path,
} as const

export const HERO = {
  question: 'Getting visitors but not enough sales?',
  promise: 'Let’s find where your store loses them.',
  text: 'We help founder-led Shopify and ecommerce stores fix the pages and steps that stop people buying. You get a clear diagnosis, a fixed price and the work done.',
  second: { label: 'Get a free Growth Review', href: GROWTH_REVIEW_HREF },
} as const

/** The sample product page's four points. `fix` is what appears on the drawing when the point is open. */
export const LEAKS = {
  label: 'Sample store',
  hint: 'Tap a point to see what a buyer asks.',
  points: [
    { question: 'Is this for me?', answer: 'The first screen should say who the product is for.', fix: 'For work, gym and weekends' },
    { question: 'What will delivery cost?', answer: 'Show it before the cart, not after.', fix: 'Delivery $5, 3 to 5 days' },
    { question: 'Can I trust this store?', answer: 'Put reviews near the button.', fix: 'Read the reviews' },
    { question: 'What if it doesn’t fit?', answer: 'Make returns easy to find.', fix: 'Easy returns for 30 days' },
  ],
} as const

export const PICKER = {
  headline: 'What is happening in your store?',
  text: 'Pick the closest answer. We’ll show you where to start.',
  causeLabel: 'Likely cause',
  packageLabel: 'Where to start',
  choices: [
    { problem: 'People visit but don’t buy.', cause: 'The page may not answer their questions.', pkg: 'conversion-fix-sprint' },
    { problem: 'Buyers can’t find us.', cause: 'Your main pages may not match what people search for.', pkg: 'found-and-tracked-sprint' },
    { problem: 'Customers buy once.', cause: 'Nothing brings them back after the first order.', pkg: 'repeat-buyer-setup' },
    { problem: 'The product looks better in person.', cause: 'Your images and proof may not do it justice.', pkg: 'trust-and-creative-pack' },
    { problem: 'I’m not sure.', cause: 'Start with a free Growth Review.', pkg: null },
  ] as { problem: string; cause: string; pkg: PackageSlug | null }[],
}

export const HOW = {
  headline: ['Find the leak.', 'Fix it.', 'Check what changed.'],
  sample: 'Sample store, for illustration',
  steps: [
    { stage: 'find', title: 'Find', text: 'We go through your store on a phone, like a first-time buyer, and rank what gets in the way.', caption: 'Four things a buyer can’t find, in order' },
    { stage: 'fix', title: 'Fix', text: 'We agree the scope and price, then make the changes on a copy of your theme.', caption: 'The answers added on a copy of the theme' },
    { stage: 'check', title: 'Check', text: 'You get before and after screenshots, a list of every change and the numbers to watch.', caption: 'Every change checked and listed' },
  ],
  link: { label: 'See how we work', href: '/how-we-work' },
} as const

export const OFFERS = { link: 'See all packages and prices' } as const

export const PROOF = {
  headline: 'See how we improve a store',
  text: 'Drag to compare the store before and after our work.',
  /** What the two images show, and nothing more: no sales result has been supplied for this project. */
  caption: 'Beautovia Essence. The new first screen says what the products are for, shows them and lists three benefits. This shows the design changes only, not sales results.',
  more: 'Other projects',
} as const

export const FIT = {
  headline: 'A good fit if',
  points: [
    'Your store is live and has had real orders.',
    'You make the decisions and can give us access when we start.',
    'You want one problem fixed properly.',
  ],
  small: 'We’re not the right choice if you haven’t launched yet or need a guaranteed sales number.',
} as const

export const PEOPLE = {
  headline: 'You’ll know who is working on your store',
  text: 'I’m Habeeb, founder of Hbee Digitals. My team covers brand, creative, marketing and growth. If we’re not the right help for your store, I’ll tell you.',
  founder: 'Habeeb',
  link: { label: 'Meet the team', href: '/about' },
  questionsTitle: 'Questions store owners ask',
  questions: [
    { q: 'Will you guarantee more sales?', a: 'No. We commit to the work we agree and show you what changed. Sales also depend on your product, prices and traffic.' },
    { q: 'Will my live store be affected?', a: 'We work on a copy of your theme and publish after you approve it.' },
    { q: 'How do I pay?', a: 'Projects are 50% to start and 50% on delivery.' },
    { q: 'What if I don’t know what’s wrong?', a: 'That’s what the call and the Growth Review are for.' },
  ],
  readingTitle: 'Useful reading',
} as const

/** Evergreen articles on conversion, product pages and email. One that is not published is left out. */
export const READING_SLUGS = [
  'identify-shopify-conversion-friction',
  'how-to-build-product-pages-that-answer-buying-questions',
  'klaviyo-flows-shopify-store-needs-first',
]

export const LAST = {
  headline: 'Bring your store link. We’ll tell you what we’d fix first.',
  small: `${COMPANY_COPY.replyTime} Registered company, ${COMPANY.registrationNumber}.`,
}
