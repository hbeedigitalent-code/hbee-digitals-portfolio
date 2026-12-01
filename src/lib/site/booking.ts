/**
 * Consultation booking: the ONE place the scheduling link and the Calendly addresses live.
 *
 * The public pages use the public Calendly link only and hold no credential. Anything the embed reports is a browser signal,
 * never a verified booking: appointments are recorded solely from signed webhook deliveries (src/lib/appointments).
 * Pure module (offline tests load it).
 */

import { CAMPAIGN_KEYS, campaignLabel, type CampaignKey } from './campaign-labels'

export const CALENDLY_SCHEDULING_URL = 'https://calendly.com/hbeedigitals/30min'
export const CALENDLY_ORIGIN = 'https://calendly.com'
export const CALENDLY_WIDGET_SRC = 'https://assets.calendly.com/assets/external/widget.js'
export const CALENDLY_PRIVACY_URL = 'https://calendly.com/legal/privacy-notice'
export const BOOK_CALL_LABEL = 'Book a Discovery Call'

/**
 * The parameters Calendly's embed script copies from the HOST page's address into the calendar frame on its own. A value
 * given on the scheduling link takes precedence, which is what lets this page decide what is forwarded.
 */
export const CALENDLY_HOST_PARAMS = [...CAMPAIGN_KEYS, 'utm_term', 'salesforce_uuid'] as const

/**
 * The scheduling link with this visit's campaign labels, so Calendly can record them with the booking.
 *
 * Only values that pass campaignLabel() are sent. Every other parameter the embed would copy from the page address
 * (`hostQuery`) is explicitly blanked, so a rejected or unwanted value is overridden rather than forwarded. With nothing
 * to send or blank, the link is exactly as configured.
 */
export function schedulingUrlWithCampaign(labels: Partial<Record<CampaignKey, string>>, hostQuery = ''): string {
  const host = new URLSearchParams(hostQuery)
  const query = new URLSearchParams()
  for (const key of CALENDLY_HOST_PARAMS) {
    const label = campaignLabel((labels as Record<string, string | undefined>)[key])
    if (label) query.set(key, label)
    else if (host.has(key)) query.set(key, '')
  }
  // %20 rather than "+": the embed script decodes values with decodeURIComponent, which leaves a "+" as it is.
  const suffix = query.toString().replace(/\+/g, '%20')
  return suffix ? `${CALENDLY_SCHEDULING_URL}?${suffix}` : CALENDLY_SCHEDULING_URL
}

/** What the embed tells the page. `reference` exists only to ignore repeats in memory; it is never stored or sent anywhere. */
export type CalendlySignal = { kind: 'opened' } | { kind: 'progress' } | { kind: 'completed'; reference: string }

/**
 * Reads one window message. Accepted only from Calendly's origin AND from the iframe this page created, so another frame or
 * tab cannot report a booking. Nothing else is taken from the payload.
 */
export function readCalendlyMessage(message: { origin: string; source: unknown; data: unknown }, frame: unknown): CalendlySignal | null {
  if (message.origin !== CALENDLY_ORIGIN || !frame || message.source !== frame) return null
  const data = message.data as { event?: unknown; payload?: { invitee?: { uri?: unknown } } } | null
  switch (data?.event) {
    case 'calendly.event_type_viewed':
    case 'calendly.profile_page_viewed':
      return { kind: 'opened' }
    case 'calendly.page_height':
    case 'calendly.date_and_time_selected':
      return { kind: 'progress' }
    case 'calendly.event_scheduled': {
      const uri = data.payload?.invitee?.uri
      return { kind: 'completed', reference: typeof uri === 'string' ? uri : 'unreferenced' }
    }
    default:
      return null
  }
}
