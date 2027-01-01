// src/lib/growth-programme/application.ts
//
// The 2027 Store Growth Programme application: questions, choices, limits, messages, validation and the stored formats, shared by
// the public five-step form, POST /api/growth-programme-application, both emails and the Admin inbox, so they cannot drift apart.
// Pure: no React, no server imports. It holds no selection criteria: the team decides, and nothing here scores an answer.

import { EMAIL_RE } from '../contact/enquiry'
import { ATTRIBUTION_MARKER, normaliseStoreUrl, pickAttribution, storeHostname, type Attribution } from '../validators/growth-request-payload'

/** `service` value on the contact_submissions row; the Admin inbox shows it as the badge. */
export const PROGRAMME_SERVICE = '2027 Store Growth Programme application'

export const FIRST_ORDER = ['Yes', 'Not yet'] as const
export const SALES = ['Under $1,000', '$1,000 to $5,000', '$5,000 to $20,000', 'Over $20,000'] as const
export const FREQUENCY = ['Every day', 'Most weeks', 'Now and then'] as const
export const VISITORS = ['Under 500', '500 to 2,000', '2,000 to 10,000', 'Over 10,000', 'I don’t know'] as const
export const SOURCES = ['Instagram or TikTok', 'Paid ads', 'Google', 'Email', 'Word of mouth', 'I don’t know'] as const
export const PROBLEMS = ['Visitors don’t buy', 'Not enough visitors', 'Buyers don’t come back', 'People don’t trust us yet', 'I’m not sure'] as const
export const TRIED = ['Ads', 'A redesign', 'Discounts', 'An agency or freelancer', 'Email', 'Nothing yet'] as const
export const READINESS = ['Yes, soon', 'Yes, within 3 months', 'I’d need to see them first', 'Not in 2027'] as const
export const CONTACT = ['WhatsApp', 'Phone', 'Email'] as const

/** An answer that cannot stand beside another one in the same question. */
const ALONE: readonly string[] = ['I don’t know', 'Nothing yet']

export const LIMITS = { store: 500, shop: 80, name: 80, email: 320, phone: 32, goal: 400, source: 120 } as const

export interface ProgrammeAnswers {
  store: string
  shop: string
  /** 'Yes' once the applicant confirms the store runs on Shopify. */
  shopify: string
  firstOrder: string
  sales: string
  frequency: string
  visitors: string
  sources: string[]
  problem: string
  tried: string[]
  readiness: string
  name: string
  email: string
  contact: string
  phone: string
  goal: string
}

export type ProgrammeField = keyof ProgrammeAnswers

export const EMPTY_ANSWERS: ProgrammeAnswers = {
  store: '', shop: '', shopify: '', firstOrder: '', sales: '', frequency: '', visitors: '', sources: [], problem: '', tried: [], readiness: '',
  name: '', email: '', contact: '', phone: '', goal: '',
}

/** The five steps, each with its questions in on-screen order (which also decides where focus goes when something is missing). */
export const STEPS: ReadonlyArray<{ title: string; fields: readonly ProgrammeField[] }> = [
  { title: 'Your store', fields: ['store', 'shop', 'shopify'] },
  { title: 'Your sales', fields: ['firstOrder', 'sales', 'frequency'] },
  { title: 'Your visitors', fields: ['visitors', 'sources'] },
  { title: 'Your challenge', fields: ['problem', 'tried', 'readiness'] },
  { title: 'You', fields: ['name', 'email', 'contact', 'phone', 'goal'] },
]

export const FIELD_ORDER: ProgrammeField[] = STEPS.flatMap((step) => [...step.fields])

export const QUESTION: Record<ProgrammeField, string> = {
  store: 'Your store’s web address',
  shop: 'Store name',
  shopify: 'My store runs on Shopify',
  firstOrder: 'Have you had your first order?',
  sales: 'What does the store sell in a normal month?',
  frequency: 'How often do orders come in?',
  visitors: 'About how many people visit each month?',
  sources: 'Where do they come from?',
  problem: 'What’s your biggest problem right now?',
  tried: 'What have you tried?',
  readiness: 'If the findings make sense, could you invest in fixing them?',
  name: 'Your name',
  email: 'Email',
  contact: 'How should we reach you if you’re chosen?',
  phone: 'Number, with country code',
  goal: 'What would make 2027 a great year for the store?',
}

export const OPTIONS = {
  firstOrder: FIRST_ORDER, sales: SALES, frequency: FREQUENCY, visitors: VISITORS, sources: SOURCES, problem: PROBLEMS, tried: TRIED, readiness: READINESS, contact: CONTACT,
} as const

const CHOOSE = 'Please choose an answer.'
export const FIELD_MESSAGES: Record<ProgrammeField, string> = {
  store: 'Please check the web address, for example yourstore.com.',
  shop: `Keep the store name to ${LIMITS.shop} characters or fewer.`,
  shopify: 'The programme is for Shopify stores. Please confirm yours is one.',
  firstOrder: CHOOSE,
  sales: CHOOSE,
  frequency: CHOOSE,
  visitors: CHOOSE,
  sources: 'Please choose at least one answer.',
  problem: CHOOSE,
  tried: 'Please choose at least one answer.',
  readiness: CHOOSE,
  name: `Please enter your name, up to ${LIMITS.name} characters.`,
  email: 'Please check the email address.',
  contact: CHOOSE,
  phone: 'Please check the number. Start with the country code, for example +44 7700 900123.',
  goal: `Keep this to ${LIMITS.goal} characters or fewer.`,
}

/** Sales questions follow a first order; a number is needed only to call or message. A question not asked is never stored. */
export function isAsked(field: ProgrammeField, a: Pick<ProgrammeAnswers, 'firstOrder' | 'contact'>): boolean {
  if (field === 'sales' || field === 'frequency') return a.firstOrder === 'Yes'
  if (field === 'phone') return a.contact === 'WhatsApp' || a.contact === 'Phone'
  return true
}

/** Tick or untick one choice. "I don’t know" and "Nothing yet" replace the others, and any other choice replaces them. */
export function toggleChoice(current: readonly string[], option: string): string[] {
  if (current.includes(option)) return current.filter((o) => o !== option)
  return ALONE.includes(option) ? [option] : [...current.filter((o) => !ALONE.includes(o)), option]
}

/** "+234 (0) 815-315" style typing → "+234815315…", or null when it has no country code or an impossible length. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.trim().replace(/\(0\)/g, '').replace(/[\s().-]/g, '').replace(/^00/, '+')
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null
}

/** One plain address only: it becomes the reply-to of the team email, so list and header characters are refused. */
function isEmail(raw: string): boolean {
  const email = raw.trim()
  return email.length <= LIMITS.email && EMAIL_RE.test(email) && !/[,;:<>"()[\]\\]/.test(email)
}

const oneOf = (list: readonly string[], value: string) => list.includes(value)
const someOf = (list: readonly string[], values: readonly string[]) =>
  values.length > 0 && new Set(values).size === values.length && values.every((v) => list.includes(v)) && (values.length === 1 || !values.some((v) => ALONE.includes(v)))

export function fieldError(field: ProgrammeField, a: ProgrammeAnswers): string | null {
  if (!isAsked(field, a)) return null
  const ok = (() => {
    switch (field) {
      case 'store':
        return normaliseStoreUrl(a.store) !== null
      case 'shop':
        return a.shop.trim().length <= LIMITS.shop
      case 'shopify':
        return a.shopify === 'Yes'
      case 'sources':
      case 'tried':
        return someOf(OPTIONS[field], a[field])
      case 'name':
        return a.name.trim().length > 0 && a.name.trim().length <= LIMITS.name
      case 'email':
        return isEmail(a.email)
      case 'phone':
        return normalisePhone(a.phone) !== null
      case 'goal':
        return a.goal.trim().length <= LIMITS.goal
      default:
        return oneOf(OPTIONS[field], a[field])
    }
  })()
  return ok ? null : FIELD_MESSAGES[field]
}

export function answerErrors(a: ProgrammeAnswers, fields: readonly ProgrammeField[] = FIELD_ORDER): Partial<Record<ProgrammeField, string>> {
  const errors: Partial<Record<ProgrammeField, string>> = {}
  for (const field of fields) {
    const message = fieldError(field, a)
    if (message) errors[field] = message
  }
  return errors
}

/** Control characters out; line breaks kept only where `multiline`. */
function clean(value: unknown, multiline = false): string {
  if (typeof value !== 'string') return ''
  const text = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n')
  return (multiline ? text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ')).trim()
}

/** Where the application came from: the link's ref, otherwise its utm_source. */
export function sourceFromSearch(search: string): string {
  const params = new URLSearchParams(search)
  return (clean(params.get('ref')) || clean(params.get('utm_source'))).slice(0, LIMITS.source)
}

/** contact_submissions.application_answers. Snake case, and only ever this shape; null where a question was not asked or answered. */
export interface StoredAnswers {
  form: 'growth-programme-2027'
  version: 1
  store_name: string | null
  runs_on_shopify: true
  first_order: string
  monthly_sales: string | null
  order_frequency: string | null
  monthly_visitors: string
  traffic_sources: string[]
  biggest_problem: string
  already_tried: string[]
  readiness: string
  contact_method: string
  goal_2027: string | null
  source: string | null
}

export interface ValidatedApplication {
  name: string
  /** Normalised http(s) address. */
  store: string
  /** Host only, for example "yourstore.com": the [store] of the approved messages. */
  storeName: string
  email: string
  phone: string | null
  answers: StoredAnswers
  attribution: Attribution
}

/** Server-side: the payload is rebuilt from known keys, so nothing else (the Turnstile token included) reaches a column. */
export function validateProgrammeApplication(
  input: Record<string, unknown>,
): { ok: true; value: ValidatedApplication } | { ok: false; field: ProgrammeField; error: string } {
  const list = (value: unknown) => (Array.isArray(value) ? value.slice(0, 20).map((v) => clean(v)) : [])
  const a: ProgrammeAnswers = {
    store: clean(input.store),
    shop: clean(input.shop),
    shopify: clean(input.shopify),
    firstOrder: clean(input.firstOrder),
    sales: clean(input.sales),
    frequency: clean(input.frequency),
    visitors: clean(input.visitors),
    sources: list(input.sources),
    problem: clean(input.problem),
    tried: list(input.tried),
    readiness: clean(input.readiness),
    name: clean(input.name),
    email: clean(input.email).toLowerCase(),
    contact: clean(input.contact),
    phone: clean(input.phone),
    goal: clean(input.goal, true),
  }
  for (const field of FIELD_ORDER) {
    const error = fieldError(field, a)
    if (error) return { ok: false, field, error }
  }
  const store = normaliseStoreUrl(a.store) as string
  const attribution = pickAttribution(input)
  const asked = (field: 'sales' | 'frequency') => (isAsked(field, a) ? a[field] : null)
  return {
    ok: true,
    value: {
      name: a.name,
      store,
      storeName: storeHostname(store),
      email: a.email,
      phone: isAsked('phone', a) ? normalisePhone(a.phone) : null,
      answers: {
        form: 'growth-programme-2027',
        version: 1,
        store_name: a.shop || null,
        runs_on_shopify: true,
        first_order: a.firstOrder,
        monthly_sales: asked('sales'),
        order_frequency: asked('frequency'),
        monthly_visitors: a.visitors,
        traffic_sources: a.sources,
        biggest_problem: a.problem,
        already_tried: a.tried,
        readiness: a.readiness,
        contact_method: a.contact,
        goal_2027: a.goal || null,
        source: clean(input.source).slice(0, LIMITS.source) || attribution.utm_source || null,
      },
      attribution,
    },
  }
}

export interface AnswerSection {
  title: string
  rows: Array<{ label: string; value: string }>
}

/**
 * The stored answers as titled groups, for the team email, the stored message and the Admin inbox. Takes anything: a row from
 * another form, an older application (null) or a damaged value gives null, and the caller falls back to the plain message.
 */
export function answerSections(stored: unknown): AnswerSection[] | null {
  if (!stored || typeof stored !== 'object' || (stored as { form?: unknown }).form !== 'growth-programme-2027') return null
  const s = stored as Record<string, unknown>
  const text = (key: keyof StoredAnswers, empty = 'Not given') => {
    const value = s[key]
    if (Array.isArray(value)) return value.filter((v) => typeof v === 'string').join(', ') || empty
    return typeof value === 'string' && value ? value : empty
  }
  const noOrders = s.first_order === 'Not yet' ? 'No orders yet' : 'Not given'
  return [
    { title: 'Store', rows: [{ label: 'Store name', value: text('store_name') }, { label: 'Runs on Shopify', value: s.runs_on_shopify === true ? 'Yes, confirmed' : 'Not confirmed' }] },
    {
      title: 'Sales and orders',
      rows: [
        { label: 'First order', value: text('first_order') },
        { label: 'Monthly sales', value: text('monthly_sales', noOrders) },
        { label: 'How often orders come in', value: text('order_frequency', noOrders) },
      ],
    },
    { title: 'Visitors', rows: [{ label: 'Monthly visitors', value: text('monthly_visitors') }, { label: 'Where they come from', value: text('traffic_sources') }] },
    {
      title: 'Challenge and readiness',
      rows: [
        { label: 'Biggest problem', value: text('biggest_problem') },
        { label: 'Already tried', value: text('already_tried') },
        { label: 'Could invest in fixes', value: text('readiness') },
      ],
    },
    { title: 'Contact and goal', rows: [{ label: 'Best way to reach them', value: text('contact_method') }, { label: 'A great 2027 would be', value: text('goal_2027') }, { label: 'Source', value: text('source', 'Not recorded') }] },
  ]
}

const ATTRIBUTION_ORDER = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer', 'cta'] as const

/** The `message` column: every answer as plain text, then the source block the other campaign forms use. */
export function buildProgrammeMessage(v: ValidatedApplication): string {
  const answers = (answerSections(v.answers) as AnswerSection[])
    .map((section) => [section.title, ...section.rows.filter((row) => row.label !== 'Source').map((row) => `${row.label}: ${row.value}`)].join('\n'))
    .join('\n\n')
    // The applicant's own text must not be able to imitate the source block.
    .split(ATTRIBUTION_MARKER)
    .join('')
  const rows = [
    ...(v.answers.source ? [`source: ${v.answers.source}`] : []),
    ...ATTRIBUTION_ORDER.filter((k) => v.attribution[k]).map((k) => `${k}: ${v.attribution[k]}`),
  ]
  return rows.length ? `${answers}\n\n${ATTRIBUTION_MARKER}\n${rows.join('\n')}` : answers
}

/** Where a chosen applicant should watch for us, in the words of the success message and the confirmation email. */
export function watchFor(contact: string): string {
  return contact === 'WhatsApp' ? 'email and WhatsApp' : contact === 'Phone' ? 'email and phone' : 'email'
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''
