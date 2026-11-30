import Link from 'next/link'
import type { CSSProperties } from 'react'
import { BookingCta } from '../booking/BookingCta'
import { HbeeLogo } from '../brand/HbeeLogo'
import { MODULE_GEOMETRY } from '../module/HbeeModule'
import { CONTACT_EMAIL, FOOTER_COLUMNS, LEGAL_LINKS, PRIMARY_CTA, type FooterColumn, type SiteLink } from '../navigation'
import { SiteButton } from '../primitives/SiteButton'
import { SiteChevron } from '../primitives/SiteIcons'
import { FooterCrest } from './FooterCrest'
import { FooterMotion } from './FooterMotion'
import { FooterWordmark } from './FooterWordmark'
import { NewsletterForm } from './NewsletterForm'
import { FOOTER_DESCRIPTION, NEWSLETTER_DEFAULTS, newsletterCaptureEnabled, type NewsletterSettings } from '@/lib/footer-settings'
import { Facebook, Instagram, Linkedin, Music2, Twitter, Youtube } from 'lucide-react'
import { BOOK_CALL_HREF } from '@/lib/site/routes'
import styles from './site-footer.module.css'

/** Footer entrance layer (homepage scene only): a window inside the footer's 0 → 1 progress, plus an optional tiny lateral start. */
const layer = (start: number, end: number, lateral = 0): CSSProperties => ({ '--s': start, '--e': end, ...(lateral ? { '--lx': `${lateral}px` } : {}) }) as CSSProperties

interface SiteFooterProps { columns?: FooterColumn[]; social?: SiteLink[]; contactEmail?: string; description?: string; newsletter?: NewsletterSettings }
const SOCIAL_ICONS = { LinkedIn: Linkedin, Instagram, Facebook, TikTok: Music2, YouTube: Youtube, X: Twitter }

/** Navigation stays code-owned; approved public settings arrive from the server loader. */
export function SiteFooter({ columns = FOOTER_COLUMNS, social = [], contactEmail = CONTACT_EMAIL, description = FOOTER_DESCRIPTION, newsletter = NEWSLETTER_DEFAULTS }: SiteFooterProps) {
  const captureEnabled = newsletterCaptureEnabled(newsletter, 'footer')
  function links(column: FooterColumn) {
    return <ul className={styles.links}>{column.links.map(link => {
      const anchor = <Link href={link.href} className={styles.link}>{link.label}</Link>
      return <li key={link.href}>{link.href === BOOK_CALL_HREF ? <BookingCta location="footer">{anchor}</BookingCta> : anchor}</li>
    })}</ul>
  }
  return <FooterMotion>
  <FooterCrest />
  <footer data-tone="night" className={styles.footer}>
    <svg viewBox={MODULE_GEOMETRY.viewBox} aria-hidden="true" focusable="false" className={styles.motif}>
      <path d={MODULE_GEOMETRY.shell} fill="none" stroke="currentColor" strokeWidth={0.7} />
      <path d={MODULE_GEOMETRY.stem} fill="none" stroke="currentColor" strokeWidth={0.7} />
      <circle cx="40.5" cy="27" r="0.8" fill="currentColor" />
    </svg>
    <div className="hb-container">
      <div className={styles.top}>
        <div className={`${styles.brand} ${styles.rise}`} data-layer="" style={layer(0.08, 0.5)}>
          <HbeeLogo onDark />
          <p>{description}</p>
          <SiteButton href={PRIMARY_CTA.href} variant="conversion" arrow>{PRIMARY_CTA.label}</SiteButton>
          <a href={`mailto:${contactEmail}`} className={`${styles.contact} ${styles.rise}`} data-layer="" style={layer(0.4, 0.75)}>{contactEmail}</a>
          {social.length > 0 && <ul className={`${styles.social} ${styles.rise}`} data-layer="" style={layer(0.45, 0.8)} aria-label="Social profiles">{social.map(link => {
            const Icon = SOCIAL_ICONS[link.label as keyof typeof SOCIAL_ICONS]
            return <li key={link.href}><a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${link.label} (opens in a new tab)`} className={styles.link}>{Icon ? <Icon size={20} aria-hidden="true" /> : link.label}</a></li>
          })}</ul>}
        </div>
        <section className={`${styles.newsletter} ${styles.rise}`} data-layer="" style={layer(0.22, 0.62, -10)} aria-labelledby="footer-newsletter-title" data-newsletter-slot={captureEnabled ? 'active' : 'reserved'}>
          <p className={styles.eyebrow}><span aria-hidden="true" />Stay connected</p>
          <h2 id="footer-newsletter-title">{newsletter.headline === NEWSLETTER_DEFAULTS.headline ? <>Growth thinking,<br />delivered occasionally.</> : newsletter.headline}</h2>
          <p>{newsletter.description}</p>
          {captureEnabled ? <NewsletterForm source="footer" /> : <p className={styles.comingSoon}>Newsletter signup is coming soon.</p>}
        </section>
        <div className={styles.desktopNav}>{columns.map((column, index) => <nav key={column.title} className={styles.rise} data-layer="" style={layer(0.3 + index * 0.08, 0.7 + index * 0.08, index % 2 ? -8 : 8)} aria-label={`${column.title} in footer`}><h2 className={styles.eyebrow}>{column.title}</h2>{links(column)}</nav>)}</div>
        <div className={`${styles.mobileNav} ${styles.rise}`} data-layer="" style={layer(0.3, 0.7)}>{columns.map(column => <details key={column.title}><summary>{column.title}<SiteChevron size={16} /></summary>{links(column)}</details>)}</div>
      </div>
      <FooterWordmark />
      <div className={`${styles.bottom} ${styles.rise}`} data-layer="" style={layer(0.55, 0.95)}>
        <p>© {new Date().getFullYear()} Hbee Digitals. All rights reserved.</p>
        <nav aria-label="Legal"><ul>{LEGAL_LINKS.map(link => <li key={link.href}><Link href={link.href} className={styles.link}>{link.label}</Link></li>)}</ul></nav>
      </div>
    </div>
  </footer>
  </FooterMotion>
}
