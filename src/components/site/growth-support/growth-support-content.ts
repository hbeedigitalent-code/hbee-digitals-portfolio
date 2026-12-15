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

export const PRIMARY_CTA = 'Discuss Your Store'

export const HERO = {
  eyebrow: 'Hbee Digitals · Growth Support Initiative',
  headline: 'Your Store Has Been Nominated for Growth Support',
  subheadline: 'An invitation to explore practical improvements.',
  lede:
    'Hbee Digitals is inviting selected new and growing ecommerce businesses to explore practical improvements to their websites, customer experience, visibility and creative. Nomination is where the conversation starts.',
  price: 'Suitable, clearly defined projects start from $75 USD.',
  priceDetail:
    'Larger or more complex requirements are scoped and priced separately. Nothing begins until the scope, price and terms are agreed.',
  primaryCta: PRIMARY_CTA,
  secondaryCta: 'See How It Works',
  whatsappCta: 'Message us on WhatsApp',
  facts: ['Paid implementation projects', 'No obligation after we talk'],
  visualLabel: 'The six Hbee capabilities connected as one system around the Hbee mark.',
}

export const NOMINATION = {
  eyebrow: 'The initiative',
  headline: 'What your nomination means.',
  copy:
    'Hbee created the Growth Support Initiative to make practical digital improvements more accessible to new and growing ecommerce businesses. A nomination means we think your store could benefit from a conversation about suitable improvements. Found this page without a message from us? You are welcome to start the same conversation.',
  isTitle: 'It is',
  is: [
    'An invitation to talk through your store with Hbee',
    'A way to explore suitable, clearly scoped improvements',
    'A possible start to a paid implementation project, if it is a good fit',
  ],
  notTitle: 'It is not',
  not: [
    'A cash grant or a scholarship',
    'A guaranteed award or automatic acceptance',
    'A promise of free services, or of sales, traffic or revenue',
  ],
}

export const AREAS = {
  eyebrow: 'What we can improve',
  headline: 'Practical improvements, shaped around your store.',
  copy:
    'These are Hbee’s six capabilities. You do not need all of them: the project is built around what your business actually needs, often just one.',
}

export const CAPABILITY_SUPPORT: Record<CapabilitySlug, { challenge: string; work: string[] }> = {
  'brand-positioning': {
    challenge: 'Shoppers cannot tell why to choose you, and the message changes from page to page.',
    work: ['Clearer store messaging and value proposition', 'Product and audience positioning', 'Brand direction for a new store'],
  },
  'digital-systems': {
    challenge: 'Performance data is incomplete or hard to trust, and tools do not work together.',
    work: ['Analytics and tracking setup', 'Tracking repairs and funnel measurement', 'Integrations and automation'],
  },
  'creative-ugc': {
    challenge: 'Product content does not show why the product is worth buying.',
    work: ['Product video and UGC-style creative', 'Promotional graphics and campaign assets', 'Ad and landing-page creative'],
  },
  'discovery-traffic': {
    challenge: 'The store is hard to find on Google or Bing, or the wrong people arrive.',
    work: ['Google and Bing setup, including Search Console', 'Foundational SEO', 'Product and collection page optimization'],
  },
  'commerce-experience': {
    challenge: 'Unclear pages, confusing navigation or a weak mobile experience make buying harder.',
    work: ['Basic Shopify setup and theme configuration', 'Homepage, product-page and collection improvements', 'Mobile experience refinement'],
  },
  'retention-growth': {
    challenge: 'Customers buy once and hear little afterwards.',
    work: ['Email platform setup', 'Welcome and abandoned-cart flows', 'Post-purchase communication'],
  },
}

export const EXAMPLES = {
  eyebrow: 'Starter projects',
  headline: 'The kind of project that can start small.',
  copy:
    'Examples of work that may suit a smaller, clearly defined project. They are not fixed packages or fixed prices, and whether a project fits the $75 starting price depends on its scope.',
  items: [
    {
      from: 'A product page that leaves buyers with questions',
      title: 'Refine one important page',
      work: ['Reorder images, copy and key information around buying questions'],
    },
    {
      from: 'A store that cannot be found on Google or Bing',
      title: 'Search setup',
      work: ['Connect Search Console and Bing, submit the sitemap, check the basics'],
    },
    {
      from: 'Reports nobody fully trusts',
      title: 'Analytics check and repair',
      work: ['Check key tracking and fix what is broken or missing'],
    },
    {
      from: 'No emails after checkout',
      title: 'One essential email flow',
      work: ['Set up a welcome or abandoned-cart flow'],
    },
    {
      from: 'Content that does not explain the product',
      title: 'A focused creative asset',
      work: ['A product video or promotional graphic for one product or campaign'],
    },
  ],
  note: 'Larger work, such as a full store build or a multi-part redesign, is scoped and priced separately.',
}

export const INVESTMENT = {
  eyebrow: 'Investment',
  headline: 'Suitable projects start from $75 USD.',
  paragraphs: [
    'Suitable, clearly defined implementation projects start from $75 USD. Larger or more complex requirements are scoped and priced separately.',
    '$75 is a starting point, not a flat rate. It applies to small, well-defined pieces of work, not to every service.',
    'Before any work begins, you receive the scope, deliverables, price, timeline and terms in writing. You decide whether to go ahead.',
  ],
  totalNote:
    'For a qualifying starter scope, the agreed amount is the total Hbee implementation fee for the defined work. It is not a deposit, hourly rate or application fee. Any applicable taxes or third-party costs will be disclosed separately before you decide.',
}

export const PROCESS = {
  eyebrow: 'How it works',
  headline: 'From nomination to a project you have agreed to.',
  steps: [
    { name: 'Tell us about your store', text: 'Share your store and what you would like to improve. It takes a few minutes.' },
    { name: 'We talk it through', text: 'Where there seems to be a good fit and we have capacity, we contact you by email to discuss your priorities.' },
    { name: 'Agree the scope', text: 'If a project makes sense, we send the scope, deliverables, price, timeline and terms. You are free to say no.' },
    { name: 'Pay and implement', text: 'Once you approve and the payment arrangements are complete, work begins within the agreed scope.' },
  ],
  after:
    'Afterwards we ask for your feedback. A case study is only ever published with your permission.',
  frameworkLink: 'See how Hbee works',
}

export const PROOF = {
  eyebrow: 'Genuine work',
  headline: 'See the work before you talk to us.',
  copy: 'Hbee designs and optimizes Shopify stores. These are published projects you can look at.',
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
  eyebrow: 'Start the conversation',
  headline: 'Discuss your store.',
  copy: 'Tell us a little about your store and what you would like to improve. If there is a next step, we reply by email.',
  points: [
    'No account is needed.',
    'Sending this form does not buy a project, authorize any work or guarantee a proposal.',
    'Any paid work has its scope, price and terms agreed before you commit.',
  ],
  timingNote: 'Not a confirmed start date. Scheduling depends on scope and available capacity.',
  budgetNote: 'These ranges help us understand likely scope. They are not quotes, and choosing one commits you to nothing.',
  submit: PRIMARY_CTA,
  busy: 'Sending…',
  privacy: 'By submitting, you agree that Hbee Digitals may use these details to review your enquiry and contact you about it.',
  successTitle: 'We have your details.',
  successBody:
    'Thank you. We will look at your store and reply by email if there is a next step to discuss. Nothing has been purchased or committed.',
  closedTitle: 'This initiative is not taking new enquiries.',
  closedBody: 'You can still contact the Hbee team about a project.',
}

export const FINAL = {
  headline: 'Ready to talk about your store?',
  copy: 'If your store has opportunities worth addressing, start with a conversation. There is no obligation, and nothing begins until a scope is agreed.',
  cta: PRIMARY_CTA,
  note: 'Suitable projects are selected based on fit and available capacity.',
}
