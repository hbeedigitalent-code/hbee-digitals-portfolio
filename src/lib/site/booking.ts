/**
 * Consultation booking: the ONE place the scheduling link and the Calendly addresses live.
 *
 * Phase 01 uses a public Calendly link only. There is no API token, webhook or stored appointment: anything the embed reports
 * is a browser signal, never a verified booking. Pure module (offline tests load it).
 */

export const CALENDLY_SCHEDULING_URL = 'https://calendly.com/hbeedigitals/30min'
export const CALENDLY_ORIGIN = 'https://calendly.com'
export const CALENDLY_WIDGET_SRC = 'https://assets.calendly.com/assets/external/widget.js'
export const CALENDLY_PRIVACY_URL = 'https://calendly.com/legal/privacy-notice'
export const BOOK_CALL_LABEL = 'Book a Discovery Call'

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
