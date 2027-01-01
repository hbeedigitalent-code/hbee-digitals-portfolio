/**
 * 2027 Store Growth Programme (/growth-programme): the approved Concept B copy, word for word (implementation brief, 29 December
 * 2026). The programme is for Shopify stores. The number of places comes from lib/growth-programme/settings.ts and prices from
 * lib/pricing/packages.ts. Do not add promises, results or selection criteria here.
 */

import { GROWTH_PROGRAMME } from '../../../lib/growth-programme/settings'
import { PACKAGES, money, standardPrice } from '../../../lib/pricing/packages'
import { COMPANY } from '../../../lib/site/company'

const { places } = GROWTH_PROGRAMME
/** Small numbers are written as words in the approved copy. */
const placesWord = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][places] ?? String(places)

const projectPrices = PACKAGES.filter((pkg) => pkg.billing !== 'month').map((pkg) => pkg.standard)
const monthlyPlan = PACKAGES.find((pkg) => pkg.billing === 'month')
const priceRange =
  `Projects from ${money(Math.min(...projectPrices))} to ${money(Math.max(...projectPrices))}` + (monthlyPlan ? `, or ${standardPrice(monthlyPlan)}` : '')

export const APPLY_ID = 'apply'
/** Two places the phone Apply bar stays away from, besides the application itself. */
export const HERO_APPLY_ID = 'gp-hero-apply'
export const CLOSING_ID = 'gp-closing'
export const APPLY_BUTTON = `Apply for one of ${placesWord} places`
export const STICKY_BUTTON = 'Apply now'

export const META = {
  title: '2027 Store Growth Programme | Hbee Digitals',
  description: `We’re choosing ${placesWord} Shopify stores for 2027. Selected stores get an audit, a private growth discussion, a quarterly plan and quarterly reviews. Applying is free.`,
}

export const HERO = {
  tag: 'The 2027 Store Growth Programme',
  headline: 'People are visiting your store.',
  question: 'Why aren’t more of them buying?',
  text: `Our team finds the point where buyers give up, shows you why, and plans 2027 with you. We’re choosing ${placesWord} Shopify stores.`,
  small: 'Applying is free. Paid work starts only if you ask for it.',
}

/** The sample shopping visit in the hero: four moments. The thoughts arrive with the third and the fourth. */
export const VISIT = {
  image: { src: '/images/growth-programme/shopper-hero.webp', alt: 'A shopper looking at a phone' },
  steps: ['She opens a product she likes', 'She adds it to her cart', 'She looks for a delivery date', 'She leaves without buying'],
  product: { image: '/images/growth-programme/backpack-wide.webp', button: 'Add to cart' },
  thoughts: ['Will it arrive before Friday?', 'I’ll come back later.'],
  cart: {
    title: 'Your cart',
    count: '1 item',
    status: 'Left behind',
    product: 'City backpack',
    variant: 'Pink',
    price: '$48.00',
    delivery: { label: 'Delivery date', value: 'Not shown' },
    button: 'Check out',
  },
  note: 'An example visit, not real customer data',
}

export const BACKPACK = '/images/growth-programme/backpack-square.webp'

export const STORY = {
  headline: 'She wanted the backpack.',
  text: 'You paid to bring her here. She had one question, and your store didn’t answer it.',
  lines: ['“Will it arrive before Friday?”', '“What if it’s too small?”', '“Has anyone else bought this?”', '“I’ll come back later.”', 'She didn’t.'],
}

export const CHECK = {
  headline: 'Open your store like a stranger',
  text: 'See what she saw. Look at your best product on your phone. Can you answer these in ten seconds?',
  /** `doubt` is what a "No" leaves the buyer with. It names the feeling, not the fix: finding and fixing is the audit's job. */
  questions: [
    { question: 'When will it arrive?', doubt: 'Someone buying for a date has to guess.' },
    { question: 'What if I don’t like it?', doubt: 'Buying feels like a risk.' },
    { question: 'Is this a real store?', doubt: 'A new buyer isn’t sure they can trust you.' },
    { question: 'Why this one, and not a cheaper one?', doubt: 'Price is all they have to compare.' },
    { question: 'What will I pay in total?', doubt: 'They expect a surprise at checkout.' },
  ],
  start: { title: 'Be honest. Nobody else sees this.', text: 'Every “no” gives a ready buyer a reason to wait.' },
  note: 'A quick look at five basics, not an audit.',
}

export type CheckAnswer = 'Yes' | 'No' | null

/** What the result panel says for a set of answers. */
export function checkResult(answers: CheckAnswer[]): { title: string; text: string; doubts: string[] } {
  const doubts = CHECK.questions.filter((_, i) => answers[i] === 'No').map((item) => item.doubt)
  const done = answers.every(Boolean)
  if (!answers.some(Boolean)) return { ...CHECK.start, doubts }
  if (doubts.length > 0) {
    return {
      title: `${doubts.length} ${doubts.length === 1 ? 'reason' : 'reasons'} to leave${done ? '' : ' so far'}`,
      text: done
        ? 'Your buyers see these too, and they rarely tell you. We look for these gaps, and for the ones that are harder to see from the inside.'
        : 'Keep going. Your buyers have the same questions.',
      doubts,
    }
  }
  return done
    ? { title: 'Your basics are clear', text: 'Then the problem may be who’s visiting, how your offer compares, or what happens after the first order. That’s worth a closer look.', doubts }
    : { title: 'Good so far', text: 'Keep going.', doubts }
}

export const TRAFFIC = {
  headline: 'More traffic won’t fix a store that loses buyers.',
  text: 'Now imagine paying to send more people like her to the same page.',
  today: {
    button: 'Today',
    title: 'Today’s visitors',
    text: 'Most people leave before they buy.',
    alt: 'Illustration: most visitors leave on the product page or in the cart, and only a few buy.',
  },
  doubled: {
    button: 'Double the ads',
    title: 'Twice the visitors. The same leak.',
    text: 'You pay for more visitors, and more of them leave. The page hasn’t changed.',
    alt: 'Illustration: with twice the visitors, twice as many leave. The share who buy stays the same.',
  },
  stages: ['Product page', 'Cart', 'Order'],
  legend: ['Visiting', 'Left', 'Bought'],
  note: 'Illustration, not store data',
}

interface SampleDocument {
  label: string
  title?: string
  facts?: Array<{ term: string; text: string; flag?: boolean }>
  quarters?: Array<{ months: string; focus: string }>
}

export const GET: { headline: string; text: string; items: Array<{ title: string; text: string; sample: SampleDocument }> } = {
  headline: `What the ${placesWord} stores get`,
  text: 'You know your product too well to see your store like a stranger. We don’t.',
  items: [
    {
      title: 'A professional audit',
      text: 'We go through your store the way a buyer would and show you what’s getting in the way, with evidence.',
      sample: {
        label: 'Store audit',
        title: 'Buyers can’t see when an order will arrive',
        facts: [
          { term: 'Where', text: 'Product page and cart, on phones' },
          { term: 'What we saw', text: 'Delivery times only appear after the buyer enters an address.' },
          { term: 'Why it matters', text: 'Someone buying for a date has to guess. Many won’t.' },
          { term: 'Priority', text: 'High', flag: true },
        ],
      },
    },
    {
      title: 'A private growth discussion',
      text: 'We go through what we found, what you want from 2027, and what should come first.',
      sample: {
        label: 'Growth discussion',
        title: 'What we’ll cover',
        facts: [
          { term: 'First', text: 'What the audit found, in plain words' },
          { term: 'Then', text: 'What you want the store to do in 2027' },
          { term: 'Last', text: 'What comes first, and whether you want our help with it' },
        ],
      },
    },
    {
      title: 'A plan for 2027',
      text: 'One clear focus for each quarter, so you know what matters now and what can wait.',
      sample: {
        label: '2027 growth plan',
        quarters: [
          { months: 'Jan to Mar', focus: 'Product pages and cart' },
          { months: 'Apr to Jun', focus: 'Getting found in search' },
          { months: 'Jul to Sep', focus: 'Bringing buyers back' },
          { months: 'Oct to Dec', focus: 'The festive season' },
        ],
      },
    },
    {
      title: 'A review every quarter',
      text: `Four times in 2027, we look at the store again and agree what changes next. Only the ${placesWord} stores get this.`,
      sample: {
        label: 'Quarterly review',
        title: 'January to March',
        facts: [
          { term: 'What changed', text: 'Delivery times now show on every product page' },
          { term: 'What we’re watching', text: 'How many visitors add to cart, and how many finish' },
          { term: 'Next focus', text: 'Getting found in search' },
        ],
      },
    },
  ],
}

export const COST = {
  headline: 'The assessment is on us. The work is paid.',
  text: 'See what’s holding your store back before you spend anything. If you want our help after that, we agree the scope and price first.',
  free: { when: 'When you apply', price: 'Free', text: 'Five short steps. No card and no store access.' },
  onUs: {
    when: `If you’re one of the ${placesWord}`,
    price: 'On us',
    items: [
      'A professional store audit',
      'A private growth discussion',
      'A practical plan of what to work on each quarter',
      'A progress review every quarter you’re in the programme',
    ],
  },
  paid: { when: 'If you want us to do the work', price: 'Paid', text: `${priceRange}. We only suggest what your store needs.`, link: { label: 'See every price', href: '/pricing' } },
}

export const PROJECT = {
  headline: 'Same store. A better reason to buy.',
  text: 'Beautovia Essence looked like a standard template. It had few trust signals and little to set the brand apart.',
  changes: [
    { title: 'Homepage', text: 'Restructured, with new sections for benefits and trust' },
    { title: 'Menu', text: 'A simpler navigation structure' },
    { title: 'Products', text: 'Presented with a clearer story' },
    { title: 'Phones', text: 'Layout improved for small screens' },
  ],
  note: 'This shows design changes only, not sales results.',
  link: 'Read the case study',
}

export const TEAM = {
  headline: 'A real team reads your application',
  text: 'Brand, creative, marketing and growth, all looking at your store together. If we’re not the right help for you, we’ll tell you.',
  link: { label: 'Meet the team on our About page', href: '/about#team' },
}

export const APPLY = {
  headline: APPLY_BUTTON,
  text: 'Mostly taps. About three minutes. Our team reads every one.',
  next: [
    { when: 'Straight away:', text: 'a message to say our team has your application.' },
    { when: 'Within 24 hours:', text: 'a reply from our team with the next step.' },
    { when: 'If you’re chosen:', text: 'your audit, and a link to book your discussion.' },
  ],
  note: 'We work with people who talk to us. If you can’t take a call or reply to a message, please leave the place for someone who can.',
}

export const FORM = {
  button: 'Send my application',
  busy: 'Sending…',
  next: 'Continue',
  back: 'Back',
  success: (name: string, watch: string) => ({
    title: `We’ve got it, ${name}. Our team is reviewing your application.`,
    text: [
      `We’ll reply within 24 hours to tell you what happens next. Choosing the ${placesWord} stores and preparing an audit can take longer, and we’ll keep you posted.`,
      `If you’re chosen, you’ll get your audit and a link to book your discussion. Please keep an eye on your ${watch}.`,
    ],
  }),
  /** Followed by the WhatsApp number, as a link. */
  error: 'We couldn’t send your application. Your answers are still here. Please try again, or message us on WhatsApp at',
  /** Followed by a link to the Growth Review. */
  closed: { lead: `All ${places} places are taken. You can still get a`, link: 'free Growth Review' },
  privacy: 'We use these details only to review your store and reply about the programme.',
}

export const QUESTIONS = {
  headline: 'Fair questions',
  items: [
    {
      q: 'Who runs this?',
      a: `${COMPANY.brandName}, a Shopify and ecommerce growth studio in Abuja, Nigeria. We’re registered as ${COMPANY.legalName}, ${COMPANY.registrationNumber}. You can write to us at ${COMPANY.email}.`,
    },
    { q: 'Are you part of Shopify?', a: 'No. We’re an independent studio that works on Shopify stores.' },
    {
      q: 'What does it cost?',
      a: 'Applying costs nothing, and neither do the audit, discussion, plan and quarterly reviews if you’re chosen. Fixing and growing the store is paid work. You see the scope and price first, and you decide.',
    },
    {
      q: 'Will I get the exact fixes?',
      a: 'The audit shows what’s wrong, where, and why it matters. The plan sets what to work on each quarter, and in what order. Step-by-step fixes, and making them, are part of our paid work.',
    },
    {
      q: 'Do you need access to my store?',
      a: 'No. For the application and the audit, we look at the pages any shopper can see. We’d only ask for limited access if you hire us to work on the store.',
    },
    { q: 'How soon will I hear back?', a: 'Our team replies within 24 hours to tell you what happens next. The audit and the final choice of stores can take longer.' },
    {
      q: 'What if I’m not chosen?',
      a: 'We’ll tell you, and give you a reason. If there’s a paid starting point that suits your store, such as the Store Fix Plan, we’ll mention it. Buying it doesn’t reserve a place.',
    },
    {
      q: 'Can you promise more sales?',
      a: 'No, and be careful with anyone who does. We commit to the work we agree. Sales also depend on your product, prices and visitors.',
    },
  ],
}

export const CLOSING = {
  headline: 'Someone will open your store tonight',
  text: 'Will they find a reason to buy, or a reason to wait?',
}
