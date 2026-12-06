/**
 * Growth Support Initiative (/growth-support) — page copy.
 *
 * Commercial rules for edits: the only approved price is "selected small, clearly
 * defined implementation projects from $75 USD in total" (not a deposit, hourly
 * rate or application fee, and not the price of every service). No other prices,
 * named $75 packages, percentages, free-service claims, response times, slot
 * counts, closing dates or promised results unless the owner has confirmed them. Capability names and routes come from
 * capability-entities.ts; the work listed against each one stays within what
 * that capability's own page publishes.
 *
 * Seasonal: HERO.lede, WHY_NOW and TIMINGS (lib/growth-support/application.ts)
 * refer to holiday trading and December 2026. Review them in early January.
 */

import type { CapabilitySlug } from '../services/capability-entities'

export const APPLY_ID = 'apply'
export const HOW_ID = 'how-it-works'

export const HERO = {
  eyebrow: 'Hbee Digitals · Growth Support Initiative',
  headline: '2027 Starts Now',
  subheadline: 'Build a stronger ecommerce business with the right support.',
  lede:
    'We’re selecting ecommerce businesses for practical improvements designed to strengthen their websites, customer experiences and foundations for acquisition, conversion and retention in 2027.',
  price: 'Selected implementation projects from $75 USD.',
  priceDetail:
    'Small, clearly defined implementation projects can start from $75. Larger or more complex requirements are scoped and priced according to the work involved.',
  primaryCta: 'Apply for Growth Support',
  secondaryCta: 'See How It Works',
  facts: ['Paid implementation projects', 'Applications reviewed based on fit and available capacity'],
  visualLabel: 'The six Hbee capabilities connected as one system around the Hbee mark.',
}

export const WHY_NOW = {
  eyebrow: 'Why now',
  headline: 'You do not need to wait for January to start.',
  copy:
    'The rest of the holiday trading period can show where a store helps shoppers and where it may get in their way. Acting on what you learn can give the first quarter of 2027 a clearer starting point.',
  stages: [
    { when: 'Now', title: 'Holiday trading', text: 'Real traffic can show which pages, questions and steps may cause hesitation.' },
    { when: 'January', title: 'Prioritize', text: 'Decide what to improve first while the evidence is still fresh.' },
    { when: 'Q1 2027', title: 'Build and activate', text: 'Put the agreed improvements to work before the next growth cycle.' },
  ],
  situationsTitle: 'Situations worth addressing',
  situations: [
    { name: 'Product pages', text: 'Shoppers open them but cannot find what they need to decide.' },
    { name: 'Collections', text: 'Products are hard to compare or find because the grouping does not guide anyone.' },
    { name: 'Shopping journey', text: 'Navigation, mobile layout or checkout adds friction between interest and purchase.' },
    { name: 'Traffic', text: 'Too few of the right people arrive, or visits do not match likely buyers.' },
    { name: 'Product communication', text: 'The content looks good but does not explain why the product is worth buying.' },
    { name: 'Analytics', text: 'The numbers do not agree, or do not help you decide what to do next.' },
    { name: 'After the order', text: 'First-time buyers hear little afterwards and have no timely reason to return.' },
  ],
}

export const AREAS = {
  eyebrow: 'The six areas of support',
  headline: 'Support where your business needs it.',
  copy:
    'These are Hbee’s six capabilities. Most businesses do not need all of them: the scope is shaped around the priorities identified when we review your application.',
}

export const CAPABILITY_SUPPORT: Record<CapabilitySlug, { challenge: string; work: string[]; value: string }> = {
  'brand-positioning': {
    challenge: 'Shoppers cannot tell why to choose you, and the message changes from page to page.',
    work: ['Audience and positioning', 'Value proposition and messaging', 'Brand identity direction'],
    value: 'Helps your store, creative and campaigns carry a clearer, more consistent message.',
  },
  'digital-systems': {
    challenge: 'Performance data is incomplete or hard to trust, and tools do not work together.',
    work: ['Tracking audit and setup', 'Funnel measurement and reporting', 'Integrations and automation'],
    value: 'Supports better-informed decisions about what to improve.',
  },
  'creative-ugc': {
    challenge: 'Product content does not hold attention or show why the product matters.',
    work: ['UGC-style and product video', 'Ad and landing-page creative', 'Hooks, briefs and creative testing direction'],
    value: 'Helps shoppers see the product in use and understand it before they decide.',
  },
  'discovery-traffic': {
    challenge: 'The store is hard to find, or the people arriving are not likely buyers.',
    work: ['Ecommerce SEO for products and collections', 'Content that leads shoppers to products', 'Channel fit and landing-page alignment'],
    value: 'Strengthens the foundations for more relevant discovery of what you sell.',
  },
  'commerce-experience': {
    challenge: 'Unclear product information, weak page structure or confusing navigation make buying harder.',
    work: ['Journey and conversion review', 'Product and collection page improvements', 'Mobile, trust and checkout friction'],
    value: 'Helps create a clearer product presentation and a more considered shopping experience.',
  },
  'retention-growth': {
    challenge: 'Customers buy once and do not return, and key moments go unused.',
    work: ['Welcome, abandonment and post-purchase flows', 'Klaviyo and lifecycle email, segmentation', 'Repeat-purchase planning'],
    value: 'Helps give existing customers timely, relevant reasons to return.',
  },
}

export const EXAMPLES = {
  eyebrow: 'In practice',
  headline: 'What practical implementation could look like.',
  copy: 'Examples of the kind of work a project may contain. They are not a fixed package, and not every example belongs in every project.',
  items: [
    {
      from: 'A store that has grown messy',
      title: 'Shopify refinement or restructuring',
      work: ['Clearer navigation and collection structure', 'Targeted page changes, or a redesign where the structure itself is the problem'],
    },
    {
      from: 'Product pages that leave questions open',
      title: 'Conversion-focused product presentation',
      work: ['Images, video and copy ordered around buying questions', 'Offer, delivery and returns information shown where the decision is made'],
    },
    {
      from: 'Products that are hard to discover',
      title: 'Search visibility work',
      work: ['Product and collection page targeting and metadata', 'Internal linking and content that supports discovery'],
    },
    {
      from: 'Content that does not explain the product',
      title: 'Creative and UGC-style assets',
      work: ['Product demonstrations and creator-style video', 'Ad and landing-page creative to prepare campaigns'],
    },
    {
      from: 'Reports nobody fully believes',
      title: 'Analytics and measurement',
      work: ['Check and repair key tracking', 'A view of the funnel your team can act on'],
    },
    {
      from: 'Little contact after checkout',
      title: 'Email and customer automation',
      work: ['Abandoned-cart and post-purchase communication', 'Welcome flows, segmentation and repeat-purchase campaigns'],
    },
  ],
  note: 'Campaign support means preparation: creative, landing pages and measurement. It is not a promise of media buying or daily ad management.',
}

export const INVESTMENT = {
  eyebrow: 'Investment',
  headline: 'Your next improvement could start from $75.',
  paragraphs: [
    'You don’t have to approach every business improvement as a large-scale project. Sometimes the right first step is to address one important area of your store.',
    'Through the Hbee Digitals Growth Support Initiative, selected merchants can access small, clearly defined implementation projects starting from $75 USD.',
    'Every project has an agreed scope and deliverables. More extensive or multi-part requirements are assessed and priced separately.',
    'The proposed investment and deliverables will be communicated before an engagement begins.',
  ],
  totalNote:
    'For a qualifying starter scope, the agreed amount is the total Hbee implementation fee for the defined work—not a deposit, hourly rate or application fee. Not every service or project is available at this price. Any applicable taxes or third-party costs will be disclosed separately before you decide whether to proceed.',
  termsTitle: 'Preferential engagement terms',
  terms:
    'Selected merchants may be considered for preferential engagement terms on suitable paid implementation projects. Any applicable terms will depend on the project scope and will be confirmed in writing before an engagement begins.',
}

export const RECEIVE = {
  eyebrow: 'For selected merchants',
  headline: 'How support is structured.',
  copy: 'This is a paid implementation opportunity. Submitting an application is separate from purchasing implementation.',
  items: [
    { name: 'Application screening', text: 'A suitability review of your application. It is not a free store audit, a detailed consultation or a bespoke strategy plan.' },
    { name: 'Possible next steps', text: 'If Hbee decides to proceed and capacity is available, we may contact you about potential next steps.' },
    { name: 'Agreed before commitment', text: 'Any paid project has its scope, deliverables, investment and timing agreed before you commit.' },
    { name: 'Implementation within scope', text: 'Implementation covers the agreed scope only.' },
    {
      name: 'Advice, reviews and ongoing support',
      text: 'Detailed recommendations and paid advisory work are not automatically included. Follow-up reviews and ongoing support are included only when expressly stated in the agreed project scope.',
    },
  ],
  notTitle: 'What the initiative is not',
  not: [
    'A free service or a blanket discount',
    'A package containing every Hbee service',
    'A guarantee of sales, traffic or revenue',
    'Automatic selection for everyone who applies',
  ],
}

export const WHO = {
  eyebrow: 'Who should apply',
  headline: 'Fit matters more than size.',
  copy: 'Newer live stores are welcome. We look at the opportunity and your readiness to act on it, not only company size or revenue.',
  profiles: [
    'Newer live Shopify stores that need stronger foundations',
    'Growing ecommerce businesses struggling with acquisition or conversion',
    'Merchants with products and traffic but an underperforming customer experience',
    'Brands that need better creative and product communication',
    'Businesses seeking stronger search visibility',
    'Merchants who want better retention and email marketing',
    'Businesses preparing for a more structured growth phase in 2027',
  ],
  criteriaTitle: 'A suitable applicant has',
  criteria: [
    'A real, live business',
    'A relevant challenge or improvement opportunity',
    'Willingness to share information and take part',
    'Readiness to implement suitable recommendations',
    'The ability to undertake an agreed paid project',
  ],
  reviewNote: 'Applications are reviewed based on business fit, priorities, implementation readiness and available capacity.',
}

export const PROCESS = {
  eyebrow: 'How it works',
  headline: 'Five steps from application to implementation.',
  steps: [
    { name: 'Apply', text: 'Tell us about your business and where support may be useful.' },
    { name: 'Review', text: 'Hbee reviews your application to determine whether your business and priorities may be a suitable fit.' },
    { name: 'Discuss', text: 'If there appears to be a suitable opportunity and capacity is available, we may contact you to discuss potential next steps.' },
    { name: 'Scope', text: 'Where we decide to proceed, we outline the proposed scope, deliverables, investment and timeline for your consideration.' },
    { name: 'Implement', text: 'Once you approve the proposal and the agreed payment arrangements are complete, work begins.' },
  ],
  frameworkTitle: 'Delivery follows the Hbee growth framework',
  frameworkCopy: 'Assess, Prioritize, Build, Activate and Optimize, applied within the agreed scope and bringing in only the capabilities the work requires.',
  frameworkLink: 'See how Hbee works',
}

export const FORM_COPY = {
  eyebrow: 'Application',
  headline: 'Apply for Growth Support.',
  copy: 'A few questions about your business, so we can judge whether a paid implementation project could be a good fit.',
  points: [
    'No account is needed.',
    'Submitting an application does not purchase a project or authorize implementation.',
    'Submitting an application does not guarantee selection, a consultation or a project proposal.',
    'Any paid work, including advisory work, has its scope, price and terms communicated before you commit.',
  ],
  timingNote:
    'Your preferred timing is not a confirmed start date. Scheduling depends on project scope, readiness and available implementation capacity.',
  budgetNote: 'These ranges help us understand likely scope. They are not quotes, and choosing one does not commit you to anything.',
  submit: 'Submit application',
  busy: 'Sending…',
  privacy: 'By submitting, you agree that Hbee Digitals may use these details to review your application and contact you about it.',
  successTitle: 'Your application is in.',
  successBody:
    'Thank you. We will review it based on business fit, priorities, implementation readiness and available capacity, and reply by email if there is a next step to discuss.',
  closedTitle: 'Applications are closed.',
  closedBody: 'This initiative is not taking new applications. You can still contact the Hbee team about a project.',
}

export const FINAL = {
  headline: 'The next stage of your business starts with the right improvements.',
  copy: 'If your store has opportunities worth addressing before the next growth cycle, this may be the right time to explore them.',
  cta: 'Apply for Growth Support',
  note: 'Applications are reviewed and suitable projects are selected based on fit and available capacity.',
}
