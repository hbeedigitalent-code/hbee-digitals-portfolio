import { ATTRIBUTION_STORAGE_KEY, resolveAttribution, type QuickAttribution } from '../growth-review/quick-form-model'
import type { RequestAnalyticsContext } from '@/lib/analytics'

/** Analytics context at the moment of an action: the visit's campaign labels (shared with the Growth Review) and a location. */
export function bookingContext(cta_location: string): RequestAnalyticsContext {
  let attribution: QuickAttribution = {}
  try {
    attribution = resolveAttribution(window.location.search, document.referrer, window.location.hostname, {
      get: () => window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY),
      set: (value) => window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, value),
    })
  } catch {
    /* attribution is optional */
  }
  const { utm_source, utm_medium, utm_campaign, utm_content } = attribution
  return { utm_source, utm_medium, utm_campaign, utm_content, cta_location }
}
