// src/lib/growth-support/application.ts
//
// The Growth Support Initiative application: campaign settings, form options,
// validation and the stored-message format, shared by the public form and
// POST /api/growth-support-application so they cannot drift apart. Pure — no
// React, no server imports.
//
// This is a commercial LEAD for a possible paid implementation project. It is
// not the Growth Review or the Growth Assessment: nothing here scores, approves,
// creates a merchant or client, or produces a Growth Profile.

import { EMAIL_RE } from '../contact/enquiry'
import { ATTRIBUTION_MARKER, normaliseStoreUrl, pickAttribution, type Attribution } from '../validators/growth-request-payload'

/**
 * Owner-controlled campaign settings. No closing date, capacity figure or
 * discount is set because none has been confirmed.
 */
export const GROWTH_SUPPORT_CAMPAIGN = {
  path: '/growth-support',
  periodLabel: 'December 2026 – Q1 2027',
  /** false closes the campaign: the page shows a closed notice and the endpoint refuses new applications. */
  applicationsOpen: true as boolean,
} as const

/** `service` value on the contact_submissions row; the Admin inbox shows it as the badge. */
export const GROWTH_SUPPORT_SERVICE = 'Growth Support Initiative application'

export const CHALLENGES = [
  'Getting more relevant traffic',
  'Turning more visitors into customers',
  'Improving product presentation or website experience',
  'Improving creative and product communication',
  'Improving customer retention and repeat purchases',
  'Improving systems, tracking or analytics',
  'Not sure yet',
] as const

export const AREA_NOT_SURE = 'Not sure — I would like guidance'

/** The six capability names, as published on /services, plus the "guide me" answer. */
export const SUPPORT_AREAS = [
  'Brand & Positioning',
  'Digital Systems & Analytics',
  'Creative & UGC',
  'Traffic & Visibility',
  'Website & Conversion',
  'Retention & Customer Value',
  AREA_NOT_SURE,
] as const

export const TIMINGS = ['As soon as possible', 'December 2026', 'January–February 2027', 'Flexible'] as const

/**
 * Owner-approved qualification bands for this campaign only (the Contact form keeps
 * its own ranges). An answer is the applicant's indication: nothing reads it to set
 * a quote. No band below $75 without owner approval.
 */
export const BUDGETS = [
  '$75–$149 USD',
  '$150–$299 USD',
  '$300–$499 USD',
  '$500–$999 USD',
  '$1,000+ USD',
  'Not sure yet — I’d appreciate guidance.',
] as const

export const BUDGET_SUMMARY_LABEL = 'Investment range for first project (indicative, not a quote)'

export const LIMITS = { name: 200, email: 320, business: 200, store: 500, details: 2000 } as const

export const MESSAGES = {
  name: 'Enter your full name.',
  email: 'Enter a valid business email address.',
  business: 'Enter your business or store name.',
  store: 'Enter your store URL, for example yourstore.com.',
  challenge: 'Choose your biggest current challenge.',
  areas: 'Choose at least one area, or “Not sure”.',
  timing: 'Choose your preferred timing.',
  budget: 'Choose an investment range, or “Not sure yet”.',
  details: 'Please shorten the additional information.',
  turnstile: 'Please complete the security check.',
  turnstileFailed: 'We couldn’t complete the security check. Please try it again.',
  rateLimit: 'We couldn’t take another application just yet. Please wait a few minutes and try again.',
  rejected: 'Please check your answers and try again.',
  closed: 'Applications for this initiative are closed.',
  unavailable: 'Applications can’t be accepted just now. Please try again later or contact the Hbee team.',
  server: 'Something went wrong on our side and your application wasn’t sent. Your answers are still here; please try again in a moment.',
  offline: 'We couldn’t reach Hbee just now. Your answers are still here; check your connection and try again.',
} as const

export interface ApplicationAnswers {
  name: string
  email: string
  business: string
  store: string
  challenge: string
  areas: string[]
  timing: string
  budget: string
  details: string
}

export const EMPTY_APPLICATION: ApplicationAnswers = {
  name: '', email: '', business: '', store: '', challenge: '', areas: [], timing: '', budget: '', details: '',
}

export type ApplicationField = keyof ApplicationAnswers

/** On-screen order: drives focus to the first invalid field. */
export const FIELD_ORDER: ApplicationField[] = ['name', 'email', 'business', 'store', 'challenge', 'areas', 'timing', 'budget', 'details']

/** "Not sure" stands alone: choosing it clears the capabilities, choosing a capability clears it. */
export function toggleArea(current: string[], area: string): string[] {
  if (current.includes(area)) return current.filter((a) => a !== area)
  if (area === AREA_NOT_SURE) return [AREA_NOT_SURE]
  const next = [...current.filter((a) => a !== AREA_NOT_SURE), area]
  return SUPPORT_AREAS.filter((a) => next.includes(a))
}

const has = (list: readonly string[], value: string) => list.includes(value)

export function fieldError(field: ApplicationField, a: ApplicationAnswers): string | null {
  switch (field) {
    case 'name':
      return a.name.trim() && a.name.trim().length <= LIMITS.name ? null : MESSAGES.name
    case 'email': {
      const email = a.email.trim().toLowerCase()
      return email.length <= LIMITS.email && EMAIL_RE.test(email) ? null : MESSAGES.email
    }
    case 'business':
      return a.business.trim() && a.business.trim().length <= LIMITS.business ? null : MESSAGES.business
    case 'store':
      return normaliseStoreUrl(a.store) ? null : MESSAGES.store
    case 'challenge':
      return has(CHALLENGES, a.challenge) ? null : MESSAGES.challenge
    case 'areas':
      if (!a.areas.length || !a.areas.every((x) => has(SUPPORT_AREAS, x))) return MESSAGES.areas
      return a.areas.includes(AREA_NOT_SURE) && a.areas.length > 1 ? MESSAGES.areas : null
    case 'timing':
      return has(TIMINGS, a.timing) ? null : MESSAGES.timing
    case 'budget':
      return has(BUDGETS, a.budget) ? null : MESSAGES.budget
    case 'details':
      return a.details.trim().length <= LIMITS.details ? null : MESSAGES.details
  }
}

export function applicationErrors(a: ApplicationAnswers): Partial<Record<ApplicationField, string>> {
  const errors: Partial<Record<ApplicationField, string>> = {}
  for (const field of FIELD_ORDER) {
    const message = fieldError(field, a)
    if (message) errors[field] = message
  }
  return errors
}

export type GrowthSupportAttribution = Attribution & { utm_term?: string }

export interface ValidatedApplication extends Omit<ApplicationAnswers, 'details'> {
  details: string | null
  attribution: GrowthSupportAttribution
}

/** Control characters out; line breaks kept only where `multiline`. */
function clean(value: unknown, multiline = false): string {
  if (typeof value !== 'string') return ''
  const text = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
  return (multiline ? text.replace(/[ \t]{2,}/g, ' ') : text.replace(/\s+/g, ' ')).trim()
}

/** Server-side: the payload is rebuilt from known keys, so nothing else (the Turnstile token included) reaches a column. */
export function validateApplication(
  input: Record<string, unknown>,
): { ok: true; value: ValidatedApplication } | { ok: false; error: string } {
  const answers: ApplicationAnswers = {
    name: clean(input.name),
    email: clean(input.email).toLowerCase(),
    business: clean(input.business),
    store: clean(input.store),
    challenge: clean(input.challenge),
    areas: Array.isArray(input.areas) ? Array.from(new Set(input.areas.slice(0, SUPPORT_AREAS.length).map((x) => clean(x)))) : [],
    timing: clean(input.timing),
    budget: clean(input.budget),
    details: clean(input.details, true),
  }
  const first = FIELD_ORDER.find((field) => fieldError(field, answers))
  if (first) return { ok: false, error: fieldError(first, answers) as string }

  const attribution: GrowthSupportAttribution = pickAttribution(input)
  const term = clean(input.utm_term).slice(0, 120)
  if (term) attribution.utm_term = term

  return {
    ok: true,
    value: {
      ...answers,
      store: normaliseStoreUrl(answers.store) as string,
      details: answers.details || null,
      attribution,
    },
  }
}

/** The answers as the Admin inbox and the internal email show them. */
export function applicationSummary(v: ValidatedApplication): string {
  return [
    `Biggest challenge: ${v.challenge}`,
    `Areas of support: ${v.areas.join(', ')}`,
    `Preferred timing: ${v.timing}`,
    `${BUDGET_SUMMARY_LABEL}: ${v.budget}`,
    // The visitor's own text must not be able to imitate the attribution block.
    ...(v.details ? ['', 'Additional information:', v.details.split(ATTRIBUTION_MARKER).join('')] : []),
  ].join('\n')
}

const ATTRIBUTION_ORDER = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'referrer', 'cta'] as const

export function buildApplicationMessage(v: ValidatedApplication): string {
  const rows = ATTRIBUTION_ORDER.filter((k) => v.attribution[k]).map((k) => `${k}: ${v.attribution[k]}`)
  const summary = applicationSummary(v)
  return rows.length ? `${summary}\n\n${ATTRIBUTION_MARKER}\n${rows.join('\n')}` : summary
}
