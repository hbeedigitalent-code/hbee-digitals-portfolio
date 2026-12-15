import { readCookieConsent } from '@/lib/cookie-consent'
import { campaignLabel } from '@/lib/site/campaign-labels'
declare global {
  interface Window {
    gtag: (...args: any[]) => void
  }
}

type SubmissionAcknowledgement = {
  responseOk: boolean
  success: unknown
  duplicate?: unknown
}

type ConversionName = 'growth_review_submitted' | 'contact_form_submitted'
type ConversionContext = 'growth_review' | 'contact'

const RECEIPT_PREFIX = 'hbee:ga4-conversion:v1:'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const sentThisPage = new Set<string>()

/** Query parameters that carry sign-in or identity material (auth links, unsubscribe links, contact details). They never reach GA4. */
const PRIVATE_QUERY_KEYS = new Set(['code', 'token', 'token_hash', 'access_token', 'refresh_token', 'email', 'signature', 'name', 'first_name', 'last_name', 'full_name', 'phone', 'salesforce_uuid'])

/** The path reported to GA4: the route and its ordinary parameters (campaign tags, filters), without the private ones.
 *  A campaign tag whose value is not a plain campaign label (see campaignLabel) is removed too. */
export function analyticsPagePath(pathname: string, query = ''): string {
  const params = new URLSearchParams(query)
  for (const key of Array.from(params.keys())) {
    const lower = key.toLowerCase()
    const unsafeTag = lower.startsWith('utm_') && params.getAll(key).some((value) => value !== '' && !campaignLabel(value))
    if (PRIVATE_QUERY_KEYS.has(lower) || unsafeTag) params.delete(key)
  }
  const kept = params.toString()
  return pathname + (kept ? `?${kept}` : '')
}

function storageHas(storage: Storage, key: string): boolean {
  try {
    return storage.getItem(key) === 'sent'
  } catch {
    return false
  }
}

function storageMark(storage: Storage, key: string): void {
  try {
    storage.setItem(key, 'sent')
  } catch {
    // The in-memory receipt still prevents duplicate calls during this page view.
  }
}

function sendConversion(name: ConversionName, context: ConversionContext, receiptId: string): boolean {
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function' || !UUID_RE.test(receiptId)) return false

  const receipt = `${RECEIPT_PREFIX}${name}:${receiptId}`
  if (
    sentThisPage.has(receipt) ||
    storageHas(window.localStorage, receipt) ||
    storageHas(window.sessionStorage, receipt)
  ) {
    return false
  }

  // Mark before queueing so a synchronous rerender/callback cannot send twice.
  sentThisPage.add(receipt)
  storageMark(window.localStorage, receipt)
  storageMark(window.sessionStorage, receipt)

  window.gtag('event', name, {
    form_name: context,
    conversion_type: context,
  })
  return true
}

function isNewSuccessfulSubmission(acknowledgement: SubmissionAcknowledgement): boolean {
  return (
    acknowledgement.responseOk &&
    acknowledgement.success === true &&
    acknowledgement.duplicate !== true
  )
}

export function trackGrowthReviewSubmission(
  acknowledgement: SubmissionAcknowledgement,
  submissionKey: string,
): boolean {
  if (!isNewSuccessfulSubmission(acknowledgement)) return false
  return sendConversion('growth_review_submitted', 'growth_review', submissionKey)
}

/* ── Free Growth Review request (short campaign form) ──────────────────────────
 *
 * A SEPARATE funnel from the full assessment above, so reporting can tell them
 * apart: growth_review_request_started / growth_review_request_submitted vs.
 * growth_review_submitted. Same consent gate, same GA4 loader.
 *
 * NO PII: only campaign attribution and the CTA location are sent — never the
 * email address, the store URL or the visitor's answer.
 */

export interface RequestAnalyticsContext {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  /** Where on the page the visitor started: 'hero' | 'final_cta' ... */
  cta_location?: string
}

const REQUEST_PARAM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'cta_location'] as const
const startedThisPage = new Set<string>()

function requestParams(context: RequestAnalyticsContext): Record<string, string> {
  const params: Record<string, string> = { form_name: 'growth_review_request', conversion_type: 'growth_review_request' }
  for (const key of REQUEST_PARAM_KEYS) {
    const value = context[key]
    // Campaign tags come from the visitor's address bar; only plain campaign labels are sent. cta_location is the site's own.
    const safe = key === 'cta_location' ? value : campaignLabel(value)
    if (typeof safe === 'string' && safe) params[key] = safe.slice(0, 100)
  }
  return params
}

/** Once per page view, on the visitor's first interaction with the short form. */
export function trackGrowthReviewRequestStarted(context: RequestAnalyticsContext): boolean {
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function' || startedThisPage.has('started')) return false
  startedThisPage.add('started')
  window.gtag('event', 'growth_review_request_started', requestParams(context))
  return true
}

/** A NEW successful request only — a duplicate acknowledgement is never counted twice. */
export function trackGrowthReviewRequestSubmitted(
  acknowledgement: SubmissionAcknowledgement,
  submissionKey: string,
  context: RequestAnalyticsContext,
): boolean {
  if (!isNewSuccessfulSubmission(acknowledgement)) return false
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function' || !UUID_RE.test(submissionKey)) return false

  const receipt = `${RECEIPT_PREFIX}growth_review_request_submitted:${submissionKey}`
  if (sentThisPage.has(receipt) || storageHas(window.localStorage, receipt) || storageHas(window.sessionStorage, receipt)) {
    return false
  }
  sentThisPage.add(receipt)
  storageMark(window.localStorage, receipt)
  storageMark(window.sessionStorage, receipt)
  window.gtag('event', 'growth_review_request_submitted', requestParams(context))
  return true
}

export function trackContactFormSubmission(
  acknowledgement: SubmissionAcknowledgement,
  submissionKey: string,
): boolean {
  if (!isNewSuccessfulSubmission(acknowledgement)) return false
  return sendConversion('contact_form_submitted', 'contact', submissionKey)
}

/* ── Discovery call booking ────────────────────────────────────────────────────
 *
 * Browser signals only, behind the same consent gate. booking_completed_browser means Calendly's embed reported a booking in
 * this browser; it is NOT a verified appointment (server verification is a later phase). NO PII: campaign labels and a CTA
 * location only, never names, addresses, answers or anything from Calendly's payload.
 */

export type BookingEventName = 'booking_cta_clicked' | 'booking_page_viewed' | 'booking_scheduler_opened' | 'booking_completed_browser'

const bookingSentThisPage = new Set<string>()

/** `onceKey` suppresses repeats of the same signal; it is held in memory and never sent. Returns whether gtag was called. */
export function trackBookingEvent(name: BookingEventName, context: RequestAnalyticsContext, onceKey?: string): boolean {
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function') return false
  if (onceKey !== undefined) {
    const key = `${name}:${onceKey}`
    if (bookingSentThisPage.has(key)) return false
    bookingSentThisPage.add(key)
  }
  const params = requestParams(context)
  params.form_name = 'discovery_call'
  params.conversion_type = 'discovery_call'
  window.gtag('event', name, params)
  return true
}

/* ── BFCM Readiness Checklist ──────────────────────────────────────────────────
 *
 * Five events, same consent gate and GA4 loader. NO PII: only campaign
 * attribution and a CTA location — never an email address, a store URL or which
 * checks were ticked.
 */

export type ChecklistEventName =
  | 'bfcm_checklist_viewed'
  | 'bfcm_checklist_started'
  | 'bfcm_checklist_requested'
  | 'bfcm_checklist_downloaded'
  | 'bfcm_checklist_growth_review_clicked'

const ONCE_PER_PAGE: ChecklistEventName[] = ['bfcm_checklist_viewed', 'bfcm_checklist_started']
const checklistSentThisPage = new Set<string>()

function checklistParams(context: RequestAnalyticsContext): Record<string, string> {
  const params = requestParams(context)
  params.form_name = 'bfcm_checklist'
  params.conversion_type = 'bfcm_checklist'
  return params
}

/** Viewed / started fire once per page view; the click events fire every time. Returns whether gtag was called. */
export function trackChecklistEvent(name: ChecklistEventName, context: RequestAnalyticsContext): boolean {
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function') return false
  if (ONCE_PER_PAGE.includes(name)) {
    if (checklistSentThisPage.has(name)) return false
    checklistSentThisPage.add(name)
  }
  window.gtag('event', name, checklistParams(context))
  return true
}

/** A NEW successful request only — a duplicate acknowledgement is never counted twice. */
export function trackChecklistRequested(
  acknowledgement: SubmissionAcknowledgement,
  submissionKey: string,
  context: RequestAnalyticsContext,
): boolean {
  if (!isNewSuccessfulSubmission(acknowledgement)) return false
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function' || !UUID_RE.test(submissionKey)) return false
  const receipt = `${RECEIPT_PREFIX}bfcm_checklist_requested:${submissionKey}`
  if (sentThisPage.has(receipt) || storageHas(window.localStorage, receipt) || storageHas(window.sessionStorage, receipt)) return false
  sentThisPage.add(receipt)
  storageMark(window.localStorage, receipt)
  storageMark(window.sessionStorage, receipt)
  window.gtag('event', 'bfcm_checklist_requested', checklistParams(context))
  return true
}


/* ── Growth Support Initiative (/growth-support) ───────────────────────────────
 *
 * Landing-page visits are the ordinary GA4 page_view. These three follow the
 * campaign funnel behind the same consent gate. NO PII: only campaign labels and
 * a CTA location — never a name, an email, a store URL or any answer.
 */

export type GrowthSupportEventName = 'growth_support_cta_clicked' | 'growth_support_whatsapp_clicked' | 'growth_support_application_started'

let growthSupportStarted = false

function growthSupportParams(context: RequestAnalyticsContext): Record<string, string> {
  const params = requestParams(context)
  params.form_name = 'growth_support_application'
  params.conversion_type = 'growth_support_application'
  return params
}

/** Clicks fire every time; "started" once per page view. Returns whether gtag was called. */
export function trackGrowthSupportEvent(name: GrowthSupportEventName, context: RequestAnalyticsContext): boolean {
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function') return false
  if (name === 'growth_support_application_started') {
    if (growthSupportStarted) return false
    growthSupportStarted = true
  }
  window.gtag('event', name, growthSupportParams(context))
  return true
}

/** A NEW successful application only — a duplicate acknowledgement is never counted twice. */
export function trackGrowthSupportSubmitted(
  acknowledgement: SubmissionAcknowledgement,
  submissionKey: string,
  context: RequestAnalyticsContext,
): boolean {
  if (!isNewSuccessfulSubmission(acknowledgement)) return false
  if (typeof window === 'undefined' || readCookieConsent() !== 'accepted') return false
  if (typeof window.gtag !== 'function' || !UUID_RE.test(submissionKey)) return false
  const receipt = `${RECEIPT_PREFIX}growth_support_application_submitted:${submissionKey}`
  if (sentThisPage.has(receipt) || storageHas(window.localStorage, receipt) || storageHas(window.sessionStorage, receipt)) return false
  sentThisPage.add(receipt)
  storageMark(window.localStorage, receipt)
  storageMark(window.sessionStorage, receipt)
  window.gtag('event', 'growth_support_application_submitted', growthSupportParams(context))
  return true
}
