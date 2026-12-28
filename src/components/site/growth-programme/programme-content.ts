/**
 * 2027 Store Growth Programme (/growth-programme): the approved copy, word for word (implementation guide, chapter 7), plus the
 * programme's name above the headline, the example plan's note and two links beside the questions (December 2026).
 * The number of places always comes from lib/growth-programme/settings.ts. Do not add promises, prices or eligibility rules here.
 */

import { GROWTH_PROGRAMME } from '../../../lib/growth-programme/settings'
import { COMPANY } from '../../../lib/site/company'

const { places } = GROWTH_PROGRAMME

export const APPLY_ID = 'apply'

export const META = {
  title: '2027 Store Growth Programme | Hbee Digitals',
  description: `Free for ${places} online stores: a store review, a one-page 2027 growth plan, a 30-minute call and a check-in every quarter. Paid help is optional.`,
}

export const HERO = {
  eyebrow: '2027 Store Growth Programme',
  headline: `We’re choosing ${places} online stores to plan 2027 with`,
  text: 'The 2027 Store Growth Programme is run by Hbee Digitals. Each store we accept gets a free store review, a one-page growth plan and a check-in every quarter.',
  button: 'Apply for a place',
  small: 'Free to take part. Paid help is optional. The form takes about two minutes.',
}

export const STEPS = {
  headline: 'What each store gets, free',
  items: [
    {
      title: 'First, a store review.',
      text: 'We go through your store the way a first-time buyer would. You get the three things we’d fix first, and why.',
    },
    { title: 'Then, a one-page 2027 plan.', text: 'One clear focus for each quarter, based on what your store needs most.' },
    {
      title: 'After that, a 30-minute call.',
      text: 'We go through the plan together and answer your questions. You can do the work yourself.',
    },
    {
      title: 'Every quarter of 2027, a check-in.',
      text: 'We look at your store again, tell you what has improved and what to do next.',
    },
  ],
}

/** The sample year. It illustrates the plan's shape; it is not what every store will be told to do. */
export const EXAMPLE_PLAN = {
  label: 'Example plan',
  note: 'This is an example. Your plan follows what your store needs most.',
  quarters: [
    { name: 'Q1', months: 'January to March', focus: 'Product pages' },
    { name: 'Q2', months: 'April to June', focus: 'Search' },
    { name: 'Q3', months: 'July to September', focus: 'Emails' },
    { name: 'Q4', months: 'October to December', focus: 'The busy season' },
  ],
}

export const APPLY = {
  headline: `Apply for one of the ${places} places`,
  whoTitle: 'Who can apply',
  who: ['Your store is live and selling real products', 'You have a clear problem we can help with', 'You can act on the plan'],
  promise: `We reply to every application within 24 hours, including when the answer is no. When the ${places} places are taken, we’ll say so here.`,
}

export const FORM = {
  button: 'Send my application',
  busy: 'Sending…',
  success: (name: string, email: string) => ({
    title: 'Application received.',
    text: `Thank you, ${name}. We’ll look at your store and reply to ${email} within 24 hours.`,
  }),
  /** Followed by the WhatsApp number, as a link. */
  error: 'We couldn’t send your application. Your answers are still here. Please try again, or message us on WhatsApp at',
  /** Followed by a link to the Growth Review. */
  closed: { lead: `All ${places} places are taken. You can still get a`, link: 'free Growth Review' },
  privacy: 'We use these details only to review your store and reply about the programme.',
}

export const QUESTIONS = {
  headline: 'Programme questions',
  links: [
    { label: 'See packages and prices', href: '/pricing' },
    { label: 'Meet the team', href: '/about#team' },
  ],
  items: [
    {
      q: 'Why is it free?',
      a: 'If you’ve had enough of agency pitches, this lets you judge our work first. Some stores may choose to hire us later. You don’t have to, and you keep the review and plan either way.',
    },
    {
      q: 'What would I ever pay for?',
      a: 'Only work you ask us to do for you, such as fixing product pages or setting up emails. You’d see the scope and a fixed price in writing before deciding.',
    },
    {
      q: 'Do you guarantee more sales?',
      a: 'No, and nobody honestly can. We commit to the review, the plan, the call and the check-ins.',
    },
    {
      q: 'Do you need access to my store?',
      a: 'No. The review uses the pages any shopper can see. We’ll never ask for your password or card details.',
    },
    {
      q: 'Who is behind this?',
      a: `${COMPANY.brandName}, a Shopify and ecommerce growth studio in Abuja, Nigeria. We’re registered as ${COMPANY.legalName}, ${COMPANY.registrationNumber}.`,
    },
    {
      q: 'Do I have to use Shopify?',
      a: 'No. WooCommerce and other online stores can apply too. Your store does need to be live.',
    },
  ],
}
