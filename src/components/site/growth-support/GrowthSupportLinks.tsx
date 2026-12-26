'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/lib/cn'
import { trackGrowthSupportEvent } from '@/lib/analytics'
import { analyticsContext, useChecklistAttribution } from '../bfcm-checklist/useChecklistAttribution'
import { siteButtonClasses } from '../primitives/SiteButton'
import { SiteActionArrow } from '../primitives/SiteIcons'
import { APPLY_ID, PRIMARY_CTA, WHATSAPP_HREF, type CtaLocation } from './growth-support-content'
import styles from './growth-support.module.css'

/**
 * The primary "Continue Your Nomination" button. A native in-page anchor to the one
 * enquiry form (#apply): it works before hydration, and the page's global smooth
 * scrolling (reduced-motion aware) applies. It records growth_support_cta_clicked
 * once per click with a non-personal cta_location.
 */
export function ApplyCta({ location, className, children }: { location: CtaLocation; className?: string; children?: React.ReactNode }) {
  const attribution = useChecklistAttribution()
  return (
    <a
      href={`#${APPLY_ID}`}
      data-gs-cta={location}
      className={siteButtonClasses('conversion', 'lg', className)}
      onClick={() => trackGrowthSupportEvent('growth_support_cta_clicked', analyticsContext(attribution, location))}
    >
      <span>{children ?? PRIMARY_CTA}</span>
      <SiteActionArrow purpose="section" />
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

/**
 * Mobile-only sticky "Continue Your Nomination". Fixed (no layout shift), clear of the
 * scroll-to-top button and the safe area. It is shown only while none of these is true,
 * decided by IntersectionObserver (no scroll listeners):
 *   - the hero CTA is on screen (it would repeat it),
 *   - the enquiry form is on screen (it would sit over the fields),
 *   - the footer is on screen,
 * and it is also hidden while the on-screen keyboard is open or the cookie notice is up.
 * Hidden means visibility:hidden, so it is out of the tab order and the accessibility tree.
 */
export function StickyNominationCta() {
  const attribution = useChecklistAttribution()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const watched = [document.querySelector('[data-gs-cta="hero"]'), document.getElementById(APPLY_ID), document.querySelector('footer')].filter(
      (el): el is Element => Boolean(el),
    )
    const inView = new Set<Element>()
    let keyboardOpen = false
    let cookieNotice = false
    const update = () => setVisible(inView.size === 0 && !keyboardOpen && !cookieNotice)

    // The bottom quarter of the viewport is ignored, so the form counts as "visible" a little before it fills the screen.
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inView.add(entry.target)
          else inView.delete(entry.target)
        }
        update()
      },
      { rootMargin: '0px 0px -25% 0px', threshold: 0 },
    )
    watched.forEach((el) => io.observe(el))

    const vv = window.visualViewport
    const onViewport = () => {
      if (!vv) return
      keyboardOpen = window.innerHeight - vv.height > 150
      update()
    }
    vv?.addEventListener('resize', onViewport)

    const checkCookies = () => {
      const present = Boolean(document.querySelector('[aria-label="Cookie consent"]'))
      if (present !== cookieNotice) {
        cookieNotice = present
        update()
      }
    }
    checkCookies()
    const mo = new MutationObserver(checkCookies)
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      io.disconnect()
      mo.disconnect()
      vv?.removeEventListener('resize', onViewport)
    }
  }, [])

  return (
    <div className={styles.sticky} data-visible={visible} data-testid="gs-sticky-cta">
      <a
        href={`#${APPLY_ID}`}
        data-gs-cta="mobile_sticky"
        tabIndex={visible ? 0 : -1}
        className={cn(siteButtonClasses('conversion', 'lg'), 'w-full')}
        onClick={() => trackGrowthSupportEvent('growth_support_cta_clicked', analyticsContext(attribution, 'mobile_sticky'))}
      >
        <span>{PRIMARY_CTA}</span>
        <SiteActionArrow purpose="section" />
      </a>
    </div>
  )
}
