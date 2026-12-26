// src/lib/growth-programme/application.ts
//
// The 2027 Store Growth Programme application: options, limits, messages, validation and the stored-message format, shared by
// the public form and POST /api/growth-programme-application so they cannot drift apart. Pure: no React, no server imports.

import { EMAIL_RE } from '../contact/enquiry'
import { ATTRIBUTION_MARKER, normaliseStoreUrl, pickAttribution, storeHostname, type Attribution } from '../validators/growth-request-payload'

/** `service` value on the contact_submissions row; the Admin inbox shows it as the badge. */
export const PROGRAMME_SERVICE = '2027 Store Growth Programme application'

export const PROBLEMS = [
  'Not enough visitors',
  'Visitors don’t buy',
  'Customers don’t come back',
  'People don’t trust the store yet',
  'I’m not sure',
] as const

export const MONTHLY_ORDERS = ['None yet', '1 to 20', '21 to 100', '101 to 500', 'More than 500'] as const

export const LIMITS = { name: 80, store: 500, email: 320, whatsapp: 32, tried: 600, source: 120 } as const

export const FIELD_MESSAGES = {
  name: 'Enter your name, up to 80 characters.',
  store: 'Enter your store website, for example yourstore.com.',
  email: 'Enter a valid email address.',
  whatsapp: 'Start with the country code, for example +44 7700 900123, or leave this empty.',
  problem: 'Choose what is holding your store back most.',
  orders: 'Choose your orders in a normal month.',
  tried: 'Keep this to 600 characters or fewer.',
} as const

export interface ProgrammeAnswers {
  name: string
  store: string
  email: string
  whatsapp: string
  problem: string
  orders: string
  tried: string
}

export type ProgrammeField = keyof ProgrammeAnswers

export const EMPTY_ANSWERS: ProgrammeAnswers = { name: '', store: '', email: '', whatsapp: '', problem: '', orders: '', tried: '' }

/** On-screen order: drives focus to the first invalid field. */
export const FIELD_ORDER: ProgrammeField[] = ['name', 'store', 'email', 'whatsapp', 'problem', 'orders', 'tried']

/** "+234 (0) 815-315" style typing → "+234815315…", or null when it has no country code or an impossible length. */
export function normaliseWhatsApp(raw: string): string | null {
  const digits = raw.trim().replace(/\(0\)/g, '').replace(/[\s().-]/g, '').replace(/^00/, '+')
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null
}

/** One plain address only: it becomes the reply-to of the team email, so list and header characters are refused. */
function isEmail(raw: string): boolean {
  const email = raw.trim()
  return email.length <= LIMITS.email && EMAIL_RE.test(email) && !/[,;:<>"()[\]\\]/.test(email)
}

const has = (list: readonly string[], value: string) => list.includes(value)

export function fieldError(field: ProgrammeField, a: ProgrammeAnswers): string | null {
  const ok = (() => {
    switch (field) {
      case 'name':
        return a.name.trim().length > 0 && a.name.trim().length <= LIMITS.name
      case 'store':
        return normaliseStoreUrl(a.store) !== null
      case 'email':
        return isEmail(a.email)
      case 'whatsapp':
        return !a.whatsapp.trim() || normaliseWhatsApp(a.whatsapp) !== null
      case 'problem':
        return has(PROBLEMS, a.problem)
      case 'orders':
        return has(MONTHLY_ORDERS, a.orders)
      case 'tried':
        return a.tried.trim().length <= LIMITS.tried
    }
  })()
  return ok ? null : FIELD_MESSAGES[field]
}

export function answerErrors(a: ProgrammeAnswers): Partial<Record<ProgrammeField, string>> {
  const errors: Partial<Record<ProgrammeField, string>> = {}
  for (const field of FIELD_ORDER) {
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

export interface ValidatedApplication {
  name: string
  /** Normalised http(s) address. */
  store: string
  /** Host only, for example "yourstore.com": the [store] of the approved messages. */
  storeName: string
  email: string
  whatsapp: string | null
  problem: string
  orders: string
  tried: string | null
  source: string | null
  attribution: Attribution
}

/** Server-side: the payload is rebuilt from known keys, so nothing else (the Turnstile token included) reaches a column. */
export function validateProgrammeApplication(
  input: Record<string, unknown>,
): { ok: true; value: ValidatedApplication } | { ok: false; field: ProgrammeField; error: string } {
  const answers: ProgrammeAnswers = {
    name: clean(input.name),
    store: clean(input.store),
    email: clean(input.email).toLowerCase(),
    whatsapp: clean(input.whatsapp),
    problem: clean(input.problem),
    orders: clean(input.orders),
    tried: clean(input.tried, true),
  }
  for (const field of FIELD_ORDER) {
    const error = fieldError(field, answers)
    if (error) return { ok: false, field, error }
  }
  const store = normaliseStoreUrl(answers.store) as string
  const attribution = pickAttribution(input)
  return {
    ok: true,
    value: {
      ...answers,
      store,
      storeName: storeHostname(store),
      whatsapp: normaliseWhatsApp(answers.whatsapp),
      tried: answers.tried || null,
      source: clean(input.source).slice(0, LIMITS.source) || attribution.utm_source || null,
      attribution,
    },
  }
}

const ATTRIBUTION_ORDER = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer', 'cta'] as const

/** The `message` column: the answers, then the source block the other campaign forms use. */
export function buildProgrammeMessage(v: ValidatedApplication): string {
  const answers = [
    `What is holding the store back most: ${v.problem}`,
    `Orders in a normal month: ${v.orders}`,
    // The applicant's own text must not be able to imitate the source block.
    ...(v.tried ? ['', 'What they have already tried:', v.tried.split(ATTRIBUTION_MARKER).join('')] : []),
  ].join('\n')
  const rows = [
    ...(v.source ? [`source: ${v.source}`] : []),
    ...ATTRIBUTION_ORDER.filter((k) => v.attribution[k]).map((k) => `${k}: ${v.attribution[k]}`),
  ]
  return rows.length ? `${answers}\n\n${ATTRIBUTION_MARKER}\n${rows.join('\n')}` : answers
}
