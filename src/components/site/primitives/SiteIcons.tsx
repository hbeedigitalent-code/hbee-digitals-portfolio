import { Children, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import arrow from './site-arrow.module.css'

/**
 * Site icons — real inline SVG paths, drawn with currentColor.
 *
 * Geometry is taken verbatim from the repository's existing assets so the
 * rebuild reuses the project's own icon language rather than a new set:
 *   SiteArrow    ← public/svgs/arrow-right.svg   (24-unit grid, stroke 2)
 *   SiteChevron  ← public/svgs/chevron-down.svg  (24-unit grid, stroke 2)
 *   SiteActionArrow  the same right arrow; turned 45° it is public/svgs/arrow-diagonal.svg
 * Inlined (not <img>) so they inherit text colour and can transform on hover.
 *
 * No Unicode arrows, text glyphs or CSS-drawn arrowheads anywhere in the site
 * namespace — use these.
 */

interface IconProps {
  /** Rendered size in px (square). */
  size?: number
  className?: string
}

const BASE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

/** The plain arrow, for fixed directions (back, external link, breadcrumb). Buttons and links use SiteActionArrow. */
export function SiteArrow({ size = 16, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  )
}

/** Disclosure chevron. Rotate 180° when its menu / accordion is open. */
export function SiteChevron({ size = 14, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

/* ── Contact and account icons. Same source: public/svgs (email, whatsapp, instagram, linkedin, user). Decorative: the link
   text beside each one is its name. ── */

export function SiteEmailIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 4-10 8L2 4" />
    </svg>
  )
}

export function SiteWhatsAppIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1zm0 0a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  )
}

export function SiteInstagramIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="5" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}

export function SiteLinkedInIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...BASE} fill="currentColor" stroke="none" width={size} height={size} className={cn('shrink-0', className)}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

export function SitePortalIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...BASE} width={size} height={size} className={cn('shrink-0', className)}>
      <rect x="2" y="2" width="20" height="20" rx="4" />
      <circle cx="12" cy="9" r="3" />
      <path d="M7 18c0-2.8 2.2-5 5-5s5 2.2 5 5" />
    </svg>
  )
}

/** What activating a control does. It decides how its arrow behaves. */
export type ActionPurpose = 'page' | 'section' | 'next' | 'submit' | 'action'

const MOVES_FORWARD: Record<ActionPurpose, boolean> = {
  page: true, // opens another page
  section: true, // moves to another section
  next: true, // moves to the next step
  submit: false, // sends or saves a form
  action: false, // completes something on this page
}

/**
 * The one directional arrow for buttons and action links.
 *   Moving forward  right (→) at rest, up-right (↗) on hover, focus or press; up-right from the start on phones and touch.
 *   Submit, action  always right (→), never moving.
 * It answers the nearest link or button. In a card whose whole surface is the link, mark the card data-arrow-host.
 */
export function SiteActionArrow({ purpose = 'page', size = 16, className }: IconProps & { purpose?: ActionPurpose }) {
  const forward = MOVES_FORWARD[purpose]
  return (
    <span data-action-arrow={forward ? 'forward' : 'steady'} className={cn(arrow.arrow, forward && arrow.forward, className)}>
      <SiteArrow size={size} />
    </span>
  )
}

/**
 * Words with their arrow. The arrow is tied to the last word, so a label that takes two lines keeps the arrow beside its words:
 * never alone on the next line, never at the far edge.
 */
export function ArrowLabel({ purpose, size, children }: { purpose?: ActionPurpose; size?: number; children: ReactNode }) {
  const parts = Children.toArray(children)
  const label = parts.every((part) => typeof part === 'string' || typeof part === 'number') ? parts.join('') : null
  const cut = label === null ? -1 : label.lastIndexOf(' ') + 1
  const icon = <SiteActionArrow purpose={purpose} size={size} className="!ml-1.5" />
  return label === null ? (
    <span>{children}{icon}</span>
  ) : (
    <span>{label.slice(0, cut)}<span className="whitespace-nowrap">{label.slice(cut)}{icon}</span></span>
  )
}
