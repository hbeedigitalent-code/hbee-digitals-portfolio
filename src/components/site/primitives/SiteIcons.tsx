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
