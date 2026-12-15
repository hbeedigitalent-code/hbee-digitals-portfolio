'use client'

import { trackGrowthSupportEvent } from '@/lib/analytics'
import { analyticsContext, useChecklistAttribution } from '../bfcm-checklist/useChecklistAttribution'
import { siteButtonClasses } from '../primitives/SiteButton'
import { SiteArrow } from '../primitives/SiteIcons'
import { APPLY_ID, WHATSAPP_HREF } from './growth-support-content'

/**
 * The primary "Discuss Your Store" button. A native in-page anchor (works before
 * hydration) that also records growth_support_cta_clicked with the CTA's location.
 */
export function ApplyCta({ location, className, children }: { location: 'hero' | 'final_cta'; className?: string; children: React.ReactNode }) {
  const attribution = useChecklistAttribution()
  return (
    <a
      href={`#${APPLY_ID}`}
      className={siteButtonClasses('conversion', 'lg', className)}
      onClick={() => trackGrowthSupportEvent('growth_support_cta_clicked', analyticsContext(attribution, location))}
    >
      <span>{children}</span>
      <SiteArrow size={16} />
    </a>
  )
}

/**
 * Secondary contact path: the Hbee WhatsApp number already published on /contact.
 * A plain link that records growth_support_whatsapp_clicked (location only, no personal data).
 */
export function WhatsAppCta({ location, className, children }: { location: 'hero' | 'application'; className?: string; children: React.ReactNode }) {
  const attribution = useChecklistAttribution()
  return (
    <a
      href={WHATSAPP_HREF}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => trackGrowthSupportEvent('growth_support_whatsapp_clicked', analyticsContext(attribution, location))}
    >
      {children}
    </a>
  )
}
