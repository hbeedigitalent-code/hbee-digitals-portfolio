'use client'

import { trackGrowthSupportEvent } from '@/lib/analytics'
import { analyticsContext, useChecklistAttribution } from '../bfcm-checklist/useChecklistAttribution'
import { siteButtonClasses } from '../primitives/SiteButton'
import { SiteArrow } from '../primitives/SiteIcons'
import { APPLY_ID } from './growth-support-content'

/**
 * The primary "Apply" button. A native in-page anchor (works before hydration)
 * that also records growth_support_cta_clicked with the CTA's location.
 */
export function ApplyCta({ location, className, children }: { location: 'hero' | 'final_cta' | 'receive'; className?: string; children: React.ReactNode }) {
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
