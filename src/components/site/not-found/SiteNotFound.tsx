import Image from 'next/image'
import { Unplug } from 'lucide-react'
import { HbeeRender } from '../module/HbeeRender'
import { SiteButton } from '../primitives/SiteButton'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { ALL_WORK_HREF } from '@/lib/site/routes'
import { MODULE_IMAGE } from '../services/capability-entities'
import styles from './not-found.module.css'

/** Server-rendered error narrative; visual reconnection is optional CSS decoration. */
export function SiteNotFound() {
  return <section data-tone="night" className={styles.panel} aria-labelledby="not-found-title">
    <div className={`hb-container ${styles.layout}`}>
      <div className={styles.copy}>
        <SiteEyebrow signal>404 · Page not found</SiteEyebrow>
        <SiteDisplayHeading as="h1" size="h1" id="not-found-title" className="mt-6 max-w-xl">Looks like this <span className="text-hb-electric">connection broke.</span></SiteDisplayHeading>
        <SiteLede className="mt-6">We couldn’t find the page you’re looking for. It may have moved, been renamed, or never been connected to our system.</SiteLede>
        <div className="mt-8 flex flex-wrap gap-3">
          <SiteButton href="/" variant="conversion" size="lg" arrow>Return Home</SiteButton>
          <SiteButton href={ALL_WORK_HREF} variant="secondary" size="lg">View Work</SiteButton>
        </div>
      </div>
      <div className={styles.system} aria-hidden="true">
        <svg viewBox="0 0 100 90" className={styles.connections} focusable="false">
          <path d="M61 21V35M68 47V65" fill="none" stroke="var(--hb-electric)" strokeWidth="0.6" />
          <path className={styles.broken} d="M30 43H42Q46 43 46 47V49Q46 53 50 53H65" pathLength="100" fill="none" stroke="var(--hb-orange)" strokeWidth="0.8" />
          <circle cx="30" cy="43" r="1.5" fill="var(--hb-orange)" />
          <circle cx="65" cy="53" r="1.2" fill="var(--hb-electric)" />
        </svg>
        <div className={styles.brokenNode}><HbeeRender label="404" icon={<Unplug />} signal sizes="(min-width: 640px) 264px, 170px" /></div>
        <div className={styles.brand}><img src="/svgs/logo.png" width="128" height="128" alt="" /></div>
        <div className={styles.brandNode}><Image src={MODULE_IMAGE.Brand} alt="" width={512} height={520} sizes="210px" /></div>
        <div className={styles.creativeNode}><Image src={MODULE_IMAGE.Creative} alt="" width={512} height={508} sizes="210px" /></div>
      </div>
    </div>
  </section>
}
