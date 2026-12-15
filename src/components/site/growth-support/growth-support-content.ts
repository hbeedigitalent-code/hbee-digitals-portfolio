/**
 * Growth Support Initiative (/growth-support) — page copy.
 *
 * Commercial rules for edits: the only approved price is "selected small, clearly
 * defined implementation projects from $75 USD in total" (not a deposit, hourly
 * rate or application fee, and not the price of every service). No other prices,
 * named $75 packages, percentages, free-service claims, response times, slot
 * counts, closing dates, preferential terms or promised results unless the owner
 * has confirmed them. Capability names and routes come from capability-entities.ts;
 * the work listed against each one stays within what that capability's own page
 * publishes. Proof is limited to genuine published Hbee work, with no invented
 * outcomes, metrics or testimonials.
 *
 * Audience: merchants who received the outreach message "Your store has been
 * nominated for our Growth Support Initiative", and anyone who finds the page
 * through search. The page must make sense to both.
 *
 * One primary action ("Discuss Your Store") is used on every CTA and the submit button.
 */

import type { CapabilitySlug } from '../services/capability-entities'

export const APPLY_ID = 'apply'
export const HOW_ID = 'how-it-works'

/** The Hbee WhatsApp number already published on /contact and in the floating button. */
export const WHATSAPP_HREF =
  'https://wa.me/2348153153827?text=' +
  encodeURIComponent('Hello Hbee Digitals, my store was nominated for the Growth Support Initiative and I would like to talk about it.')

export const PRIMARY_CTA = 'Continue Your Nomination'

/** Values of the non-personal cta_location parameter on growth_support_cta_clicked. */
export type CtaLocation = 'hero' | 'nomination' | 'capabilities' | 'investment' | 'portfolio' | 'faq' | 'mobile_sticky'

export const NOMINATION_ID = 'nomination'

export const HERO = {
  eyebrow: 'Q1 2027 Growth Support',
  headline: 'Your Store Has Been Nominated',
  subheadline: 'Now, Let’s Build What’s Next.',
  lede: 'A tailored opportunity to strengthen your brand, website and growth systems.',
  price: 'Suitable, clearly defined projects start from $75 USD.',
  primaryCta: PRIMARY_CTA,
  secondaryCta: 'Explore Growth Support',
  whatsappCta: 'Message us on WhatsApp',
  visualLabel: 'The six Hbee capabilities connected as one system around the Hbee mark.',
}

export const NOMINATION = {
  eyebrow: 'The nomination',
  headline: 'What your nomination means.',
  copy: 'Hbee invites selected new and growing ecommerce businesses to explore practical improvements. It is where a conversation starts.',
  isTitle: 'It is',
  is: ['An invitation to explore improvements with Hbee', 'A possible start to a paid project, if it fits'],
  notTitle: 'It is not',
  not: ['A grant or a scholarship', 'A guaranteed award or automatic acceptance', 'A free service'],
}

export const AREAS = {
  eyebrow: 'What we can improve',
  headline: 'Practical improvements, shaped around your store.',
  copy: 'Most projects focus on one area. You do not need all six.',
}

export const CAPABILITY_SUPPORT: Record<CapabilitySlug, { work: string[] }> = {
  'brand-positioning': { work: ['Clearer store messaging', 'Value proposition and positioning', 'Brand direction for a new store'] },
  'digital-systems': { work: ['Analytics and tracking setup', 'Tracking repairs and funnel measurement', 'Integrations and automation'] },
  'creative-ugc': { work: ['Product video and UGC-style creative', 'Promotional graphics and campaign assets', 'Ad and landing-page creative'] },
  'discovery-traffic': { work: ['Google and Bing setup, including Search Console', 'Foundational SEO', 'Product and collection optimization'] },
  'commerce-experience': { work: ['Basic Shopify setup and theme configuration', 'Homepage, product-page and collection improvements', 'Mobile experience refinement'] },
  'retention-growth': { work: ['Email platform setup', 'Welcome and abandoned-cart flows', 'Post-purchase communication'] },
}

export const EXAMPLES = {
  title: 'Starter projects might include',
  items: ['Refining one important page', 'Search setup', 'Analytics check and repair', 'One essential email flow', 'A focused creative asset'],
}

export const INVESTMENT = {
  eyebrow: 'Investment',
  headline: 'Suitable projects start from $75 USD.',
  paragraphs: [
    'It applies to small, clearly defined pieces of work, not to every service. Larger or more complex requirements are scoped and priced separately.',
    'Before any work begins, you receive the scope, deliverables, price, timeline and terms in writing, and you decide whether to go ahead.',
  ],
  totalNote:
    'For a qualifying starter scope, the agreed amount is the total Hbee implementation fee for the defined work, not a deposit, hourly rate or application fee. Any taxes or third-party costs are disclosed separately before you decide.',
}

export const PROCESS = {
  eyebrow: 'How it works',
  headline: 'Four steps to a project you have agreed to.',
  steps: [
    { name: 'Continue your nomination', text: 'Share your store and what you would like to improve.' },
    { name: 'We talk it through', text: 'Where there is a good fit and we have capacity, we contact you by email.' },
    { name: 'Agree the scope', text: 'If a project makes sense, we send scope, price, timeline and terms. You can say no.' },
    { name: 'Pay and implement', text: 'Once you approve and payment arrangements are complete, work begins.' },
  ],
  after:
    'Afterwards we ask for your feedback. A case study is only ever published with your permission.',
  frameworkLink: 'See how Hbee works',
}

export const PROOF = {
  eyebrow: 'Genuine work',
  headline: 'Published Hbee projects.',
  copy: 'Shopify design and optimization work you can look at first.',
  items: [
    {
      name: 'Beautovia Essence',
      text: 'A Shopify store redesigned from a generic template into a premium beauty and wellness shopping experience.',
      href: '/case-studies/beautovia-essence-transformation',
      label: 'Read the case study',
    },
    {
      name: 'Zappyo',
      text: 'Shopify ecommerce design and conversion optimization.',
      href: '/work/zappyo',
      label: 'View the project',
    },
    {
      name: 'Seed To Surf',
      text: 'Shopify ecommerce design and conversion optimization.',
      href: '/work/seed-to-surf',
      label: 'View the project',
    },
    {
      name: 'Free Pour Jennys',
      text: 'Shopify ecommerce design and optimization.',
      href: '/work/free-pour-jennys',
      label: 'View the project',
    },
  ],
  note: 'We only describe results we can verify, and we share client work with permission.',
}

export const FAQ = {
  eyebrow: 'Questions',
  headline: 'Straight answers.',
  items: [
    {
      q: 'What does it mean that my store was nominated?',
      a: 'Hbee selects ecommerce businesses it believes could benefit from practical improvements and invites them to talk. A nomination is an invitation to a conversation. It is not an approval, an award or a commitment from either side.',
    },
    {
      q: 'Is this a free service or a grant?',
      a: 'No. Growth Support is paid implementation work. It is not a cash grant, a scholarship or a free service. Suitable, clearly defined projects start from $75 USD.',
    },
    {
      q: 'What can I receive from the initiative?',
      a: 'Practical implementation work in one or more of the six areas above, agreed as a defined project with its own deliverables. Reviews, advice and ongoing support are included only when the agreed scope says so.',
    },
    {
      q: 'What does the $75 starting price cover?',
      a: 'For a qualifying starter scope, $75 USD is the total Hbee implementation fee for that defined work. It is not a deposit, an hourly rate or an application fee, and it is not the price of every service. Larger or more complex work is scoped and priced separately.',
    },
    {
      q: 'Can I request only one type of improvement?',
      a: 'Yes. Most projects focus on one area. You do not need to use all six capabilities.',
    },
    {
      q: 'Can a new Shopify store take part?',
      a: 'Yes. Newer live stores are welcome, and we look at the opportunity and your readiness rather than size or revenue. If you have not launched yet, tell us where you are and we will say honestly whether the initiative fits.',
    },
    {
      q: 'What happens after I express interest?',
      a: 'We review what you send. Where there seems to be a good fit and we have capacity, we contact you by email to talk through your store and priorities.',
    },
    {
      q: 'Will I receive a project proposal automatically?',
      a: 'No. A proposal follows only if, after talking, we both see a suitable, well-defined project. It sets out the scope, deliverables, price, timeline and terms.',
    },
    {
      q: 'Do I have to go ahead after we discuss my requirements?',
      a: 'No. Expressing interest and talking it through commits you to nothing. Nothing is purchased or authorized until you approve a written scope and the payment arrangements are complete.',
    },
    {
      q: 'How long does implementation take?',
      a: 'It depends on the scope, so we do not promise fixed timelines in advance. The timeline is agreed with you in the proposal, before you decide.',
    },
  ],
}

export const FORM_COPY = {
  eyebrow: 'Continue your nomination',
  headline: 'Tell us about your store.',
  copy: 'A few details so we can look at your nomination.',
  afterTitle: 'What happens next',
  points: [
    'We review your details. If there is a suitable next step, we reply by email.',
    'Sending this form buys nothing and commits you to nothing.',
    'Any paid work is agreed in writing, with scope, price and timeline, before you decide.',
  ],
  timingNote: 'Not a confirmed start date. Scheduling depends on scope and available capacity.',
  budgetNote: 'These ranges help us understand likely scope. They are not quotes, and choosing one commits you to nothing.',
  submit: 'Submit your details',
  busy: 'Sending…',
  privacy: 'By submitting, you agree that Hbee Digitals may use these details to review your nomination and contact you about it.',
  successTitle: 'We have your details.',
  successBody:
    'Thank you. We will look at your store and reply by email if there is a next step. Nothing has been purchased or committed.',
  closedTitle: 'This initiative is not taking new enquiries.',
  closedBody: 'You can still contact the Hbee team about a project.',
}

export const FINAL = {
  headline: 'Your nomination is waiting.',
  copy: 'Share a few details about your store. There is no obligation, and nothing begins until a scope is agreed.',
  cta: PRIMARY_CTA,
  note: 'Suitable projects are selected based on fit and available capacity.',
}
