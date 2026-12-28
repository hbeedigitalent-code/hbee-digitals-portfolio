import Link from 'next/link'
import { BookingCta } from '../booking/BookingCta'
import { HbeeLogo } from '../brand/HbeeLogo'
import { CONTACT_EMAIL, FOOTER_BOOKING, FOOTER_COLUMNS, LEGAL_LINKS, UTILITY_NAV, type FooterColumn, type SiteLink } from '../navigation'
import { SiteButton } from '../primitives/SiteButton'
import { SiteChevron, SiteEmailIcon, SiteInstagramIcon, SiteLinkedInIcon, SitePortalIcon, SiteWhatsAppIcon } from '../primitives/SiteIcons'
import { FooterBookingRow } from './FooterBookingRow'
import { FooterCrest } from './FooterCrest'
import { FooterDecor } from './FooterDecor'
import { NewsletterForm } from './NewsletterForm'
import { FOOTER_DESCRIPTION, NEWSLETTER_DEFAULTS, newsletterCaptureEnabled, type NewsletterSettings } from '@/lib/footer-settings'
import { COMPANY, COMPANY_COPY } from '@/lib/site/company'
import styles from './site-footer.module.css'

/** Approved footer wording. It replaces the built-in defaults only; text the owner has customised in Admin still wins. */
const COPY = {
  description: 'We help online stores find where buyers drop out, and fix it.',
  newsletterTitle: 'Useful tips by email',
  newsletterText: 'Practical store advice, sent occasionally.',
}
const unlessCustom = (value: string, builtIn: string, approved: string) => (value === builtIn ? approved : value)

/** The two company profiles have an icon; any other network added in Admin shows its name alone. */
const SOCIAL_ICONS: Record<string, typeof SiteInstagramIcon> = { Instagram: SiteInstagramIcon, LinkedIn: SiteLinkedInIcon }

interface SiteFooterProps { columns?: FooterColumn[]; social?: SiteLink[]; contactEmail?: string; description?: string; newsletter?: NewsletterSettings }

/**
 * Deep blue footer with a wave-shaped orange edge, the Hbee mark as a watermark and the wordmark as its signature (FooterDecor). Source order is the phone order: booking and contact details
 * first, then the link groups, then the newsletter. Navigation and company details are code-owned.
 */
export function SiteFooter({ columns = FOOTER_COLUMNS, social = [], contactEmail = CONTACT_EMAIL, description = FOOTER_DESCRIPTION, newsletter = NEWSLETTER_DEFAULTS }: SiteFooterProps) {
  const captureEnabled = newsletterCaptureEnabled(newsletter, 'footer')
  function links(column: FooterColumn) {
    return <ul className={styles.links}>{column.links.map(link => <li key={link.href}><Link href={link.href} className={styles.link}>{link.label}</Link></li>)}</ul>
  }
  const iconLink = `${styles.link} ${styles.iconLink}`
  return <footer data-tone="night" className={styles.footer}>
    <FooterDecor><FooterCrest /></FooterDecor>
    <div className={`hb-container ${styles.content}`}>
      <FooterBookingRow>
        <div className={styles.booking}>
          <p>{FOOTER_BOOKING.lead}</p>
          <BookingCta location="footer"><SiteButton href={FOOTER_BOOKING.href} variant="conversion" size="lg" arrow>{FOOTER_BOOKING.label}</SiteButton></BookingCta>
        </div>
      </FooterBookingRow>
      <div className={styles.top}>
        <div className={styles.brand}>
          <HbeeLogo onDark />
          <p>{unlessCustom(description, FOOTER_DESCRIPTION, COPY.description)}</p>
          <ul className={styles.contacts} aria-label="Contact details">
            <li><a href={`mailto:${contactEmail}`} className={iconLink}><SiteEmailIcon />{contactEmail}</a></li>
            <li><a href={COMPANY.whatsapp.href} target="_blank" rel="noopener noreferrer" className={iconLink}><SiteWhatsAppIcon /><span><span className={styles.contactLabel}>WhatsApp</span>{' '}{COMPANY.whatsapp.display}<span className="sr-only"> (opens in a new tab)</span></span></a></li>
          </ul>
          {social.length > 0 && <ul className={styles.social} aria-label="Social profiles">{social.map(link => {
            const Icon = SOCIAL_ICONS[link.label]
            return <li key={link.href}><a href={link.href} target="_blank" rel="noopener noreferrer" className={iconLink}>{Icon && <Icon />}<span>{link.label}<span className="sr-only"> (opens in a new tab)</span></span></a></li>
          })}</ul>}
        </div>
        <div className={styles.desktopNav}>{columns.map(column => <nav key={column.title} aria-label={`${column.title} in footer`}><p className={styles.title}>{column.title}</p>{links(column)}</nav>)}</div>
        <div className={styles.mobileNav}>{columns.map(column => <details key={column.title}><summary>{column.title}<SiteChevron size={16} /></summary><nav aria-label={`${column.title} in footer`}>{links(column)}</nav></details>)}</div>
        <div className={styles.newsletter}>
          <section aria-labelledby="footer-newsletter-title" data-newsletter-slot={captureEnabled ? 'active' : 'reserved'}>
            <h2 id="footer-newsletter-title" className={styles.title}>{unlessCustom(newsletter.headline, NEWSLETTER_DEFAULTS.headline, COPY.newsletterTitle)}</h2>
            <p>{unlessCustom(newsletter.description, NEWSLETTER_DEFAULTS.description, COPY.newsletterText)}</p>
            {captureEnabled ? <NewsletterForm source="footer" /> : <p className={styles.comingSoon}>Newsletter signup is coming soon.</p>}
          </section>
          <Link href={UTILITY_NAV.href} className={iconLink}><SitePortalIcon />{UTILITY_NAV.label}</Link>
        </div>
      </div>
      <div className={styles.bottom}>
        <p>{COMPANY_COPY.footer(new Date().getFullYear())}</p>
        <nav aria-label="Legal"><ul>{LEGAL_LINKS.map(link => <li key={link.href}><Link href={link.href} className={styles.link}>{link.label}</Link></li>)}</ul></nav>
      </div>
    </div>
  </footer>
}
