// src/lib/appointments/calendly-webhook.ts
//
// SERVER-ONLY. Authenticates a Calendly webhook delivery and reduces its payload to the fields Hbee stores.
//
// SIGNATURE (Calendly's documented scheme):
//   header  Calendly-Webhook-Signature: t=<unix seconds>,v1=<hex>
//   v1      HMAC-SHA256(signing key, "<t>." + raw request body)
//
// REPLAY WINDOW. Calendly's documentation shows a 3-minute tolerance only as an example and does not state whether a
// retried delivery is signed with a new timestamp. Failed deliveries are retried for about 24 hours, so rejecting
// older timestamps could permanently reject legitimate retries. The default window is therefore 25 hours; processing
// is idempotent, so a replayed delivery inside the window changes nothing and notifies nobody twice. Once retry
// timestamps have been observed on this account, CALENDLY_WEBHOOK_MAX_AGE_SECONDS can tighten it.

import { createHmac, timingSafeEqual } from 'crypto'
import { safeHttpsUrl, type BookingAnswer } from '@/lib/appointments/model'
import { campaignLabel } from '@/lib/site/campaign-labels'

if (typeof window !== 'undefined') {
  throw new Error('calendly-webhook.ts is server-only and must not be imported by client code')
}

export const SIGNATURE_HEADER = 'calendly-webhook-signature'
export const DEFAULT_MAX_AGE_SECONDS = 25 * 60 * 60
export const MIN_MAX_AGE_SECONDS = 180
export const FUTURE_SKEW_SECONDS = 300

export function maxAgeSeconds(configured: string | undefined = process.env.CALENDLY_WEBHOOK_MAX_AGE_SECONDS): number {
  const text = configured?.trim()
  if (!text || !/^\d+$/.test(text)) return DEFAULT_MAX_AGE_SECONDS
  const value = Number(text)
  return value >= MIN_MAX_AGE_SECONDS && value <= DEFAULT_MAX_AGE_SECONDS ? value : DEFAULT_MAX_AGE_SECONDS
}

export type SignatureResult =
  | { ok: true; signedAt: Date }
  | { ok: false; reason: 'missing' | 'malformed' | 'mismatch' | 'stale' | 'future' }

export function verifyCalendlySignature(input: {
  header: string | null
  rawBody: Buffer
  signingKey: string
  nowMs?: number
  maxAge?: number
}): SignatureResult {
  const { header, rawBody, signingKey, nowMs = Date.now(), maxAge = maxAgeSeconds() } = input
  if (!header || !signingKey) return { ok: false, reason: 'missing' }
  if (header.length > 1000) return { ok: false, reason: 'malformed' }

  let timestamp: string | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const [key, ...rest] = part.split('=')
    const value = rest.join('=').trim()
    if (key.trim() === 't') {
      if (timestamp !== null) return { ok: false, reason: 'malformed' }
      timestamp = value
    } else if (key.trim() === 'v1') signatures.push(value)
  }
  if (!timestamp || !/^\d{1,12}$/.test(timestamp) || signatures.length === 0) return { ok: false, reason: 'malformed' }

  const expected = createHmac('sha256', signingKey).update(`${timestamp}.`).update(rawBody).digest()
  const matches = signatures.some((signature) => {
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false
    return timingSafeEqual(Buffer.from(signature, 'hex'), expected)
  })
  if (!matches) return { ok: false, reason: 'mismatch' }

  // Checked only after the signature: the timestamp is meaningful because it is part of what was signed.
  const age = Math.floor(nowMs / 1000) - Number(timestamp)
  if (age > maxAge) return { ok: false, reason: 'stale' }
  if (age < -FUTURE_SKEW_SECONDS) return { ok: false, reason: 'future' }

  return { ok: true, signedAt: new Date(Number(timestamp) * 1000) }
}

export type InviteeEvent = 'invitee.created' | 'invitee.canceled'

/** The argument of apply_calendly_event(). Every value is already bounded to the column limits. */
export interface NormalizedInvitee {
  invitee_uri: string
  event_uri: string
  old_invitee_uri: string | null
  new_invitee_uri: string | null
  rescheduled: boolean
  event_name: string | null
  name: string
  email: string
  timezone: string | null
  business_name: string | null
  website_url: string | null
  answers: BookingAnswer[]
  starts_at: string
  ends_at: string
  location_type: string | null
  location_text: string | null
  meeting_url: string | null
  reschedule_url: string | null
  cancel_url: string | null
  canceled_at: string | null
  canceled_by: string | null
  canceler_type: string | null
  cancel_reason: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
}

export type ParsedDelivery =
  | { kind: 'unsupported' }
  | { kind: 'invalid'; reason: string }
  | { kind: 'invitee'; event: InviteeEvent; invitee: NormalizedInvitee }

const MAX_ANSWERS = 10
const MAX_QUESTION = 300
const MAX_ANSWER = 2000
const MAX_ANSWERS_JSON = 22000
const PHONE_QUESTION = /phone|whats ?app|\bsms\b|text (message|reminder)|mobile number/i

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => !!value && typeof value === 'object' && !Array.isArray(value)

/** Text the database will accept: no NUL, no unpaired surrogate, bounded by code points. */
function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const clean = value
    .replace(/\u0000/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�')
    .trim()
  if (!clean) return null
  return Array.from(clean).slice(0, max).join('')
}

function calendlyUri(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null
  return /^https:\/\/api\.calendly\.com\/[A-Za-z0-9_\-./]+$/.test(value) ? value : null
}

function instant(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Booking answers in the order asked. Phone-number questions are not stored: the team does not need them here. */
function bookingAnswers(value: unknown): BookingAnswer[] {
  if (!Array.isArray(value)) return []
  const ordered = value.filter(isObject).sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
  const answers: BookingAnswer[] = []
  for (const item of ordered) {
    const question = text(item.question, MAX_QUESTION)
    const answer = text(item.answer, MAX_ANSWER)
    if (!question || !answer || PHONE_QUESTION.test(question)) continue
    if (JSON.stringify([...answers, { question, answer }]).length > MAX_ANSWERS_JSON) break
    answers.push({ question, answer })
    if (answers.length === MAX_ANSWERS) break
  }
  return answers
}

function answerFor(answers: BookingAnswer[], pattern: RegExp, max: number): string | null {
  const found = answers.find((item) => pattern.test(item.question))
  return found ? text(found.answer, max) : null
}

/**
 * Where the call happens. Only a conference link or a described place is kept; telephone location types carry a phone
 * number, which is not stored.
 */
function location(value: unknown): Pick<NormalizedInvitee, 'location_type' | 'location_text' | 'meeting_url'> {
  if (!isObject(value)) return { location_type: null, location_text: null, meeting_url: null }
  const type = text(value.type, 60)
  const telephone = !!type && /call/i.test(type)
  const place = telephone ? null : text(value.location, 500)
  return {
    location_type: type,
    location_text: place,
    meeting_url: telephone ? null : safeHttpsUrl(value.join_url) ?? safeHttpsUrl(value.location),
  }
}

export function parseCalendlyDelivery(body: unknown): ParsedDelivery {
  if (!isObject(body) || typeof body.event !== 'string') return { kind: 'invalid', reason: 'envelope' }
  const event = body.event
  if (event !== 'invitee.created' && event !== 'invitee.canceled') return { kind: 'unsupported' }

  const payload = body.payload
  if (!isObject(payload)) return { kind: 'invalid', reason: 'payload' }
  const scheduled = isObject(payload.scheduled_event) ? payload.scheduled_event : null
  if (!scheduled) return { kind: 'invalid', reason: 'scheduled_event' }

  const inviteeUri = calendlyUri(payload.uri)
  const eventUri = calendlyUri(scheduled.uri) ?? calendlyUri(payload.event)
  if (!inviteeUri || !eventUri) return { kind: 'invalid', reason: 'identifiers' }

  const startsAt = instant(scheduled.start_time)
  const endsAt = instant(scheduled.end_time)
  if (!startsAt || !endsAt || endsAt <= startsAt) return { kind: 'invalid', reason: 'times' }

  const answers = bookingAnswers(payload.questions_and_answers)
  const cancellation = isObject(payload.cancellation) ? payload.cancellation : {}
  const tracking = isObject(payload.tracking) ? payload.tracking : {}
  const fullName = [text(payload.first_name, 100), text(payload.last_name, 100)].filter(Boolean).join(' ')

  return {
    kind: 'invitee',
    event,
    invitee: {
      invitee_uri: inviteeUri,
      event_uri: eventUri,
      old_invitee_uri: calendlyUri(payload.old_invitee),
      new_invitee_uri: calendlyUri(payload.new_invitee),
      rescheduled: payload.rescheduled === true,
      event_name: text(scheduled.name, 200),
      name: text(payload.name, 200) ?? text(fullName, 200) ?? '',
      email: text(payload.email, 320) ?? '',
      timezone: text(payload.timezone, 80),
      business_name: answerFor(answers, /business|company|store name|brand name/i, 200),
      website_url: answerFor(answers, /web ?site|store (url|link|address)|\burl\b/i, 500),
      answers,
      starts_at: startsAt,
      ends_at: endsAt,
      ...location(scheduled.location),
      reschedule_url: safeHttpsUrl(payload.reschedule_url),
      cancel_url: safeHttpsUrl(payload.cancel_url),
      canceled_at: event === 'invitee.canceled' ? instant(cancellation.created_at) ?? instant(payload.updated_at) : null,
      canceled_by: text(cancellation.canceled_by, 200),
      canceler_type: text(cancellation.canceler_type, 40),
      cancel_reason: text(cancellation.reason, 1000),
      // A booking link can be shared with any parameters on it: the same rule as on the website applies before storing.
      utm_source: campaignLabel(tracking.utm_source),
      utm_medium: campaignLabel(tracking.utm_medium),
      utm_campaign: campaignLabel(tracking.utm_campaign),
      utm_content: campaignLabel(tracking.utm_content),
    },
  }
}
