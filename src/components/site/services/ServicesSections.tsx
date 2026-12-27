import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { GROWTH_REVIEW_HREF } from '@/lib/site/routes'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, MERCHANT_SYMPTOMS } from './capability-entities'
import { ServiceRow } from './ServiceRow'
import { CONNECT_INTRO, METHOD_INTRO, METHOD_STAGES, SERVICE_GROUPS, SERVICES_FAQ, SERVICES_HERO, SYMPTOMS_INTRO, SYSTEM_INTRO } from './services-content'
import shared from '../growth-support/growth-support.module.css'
import styles from './service-page.module.css'

const Rows = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className={styles.group}>
    <p className={styles.groupLabel}>{label}</p>
    <div className={cn(shared.faq, styles.rows)}>{children}</div>
  </div>
)

/** 5. Every question, and how the services work together, in rows whose text is always in the page HTML. */
export function ServicesFaq() {
  return (
    <SiteSection tone="white" aria-labelledby="services-faq-title">
      <SiteGrid className="items-start gap-y-8">
        <div className="col-span-4 md:col-span-8 lg:col-span-4">
          <SiteDisplayHeading id="services-faq-title">Common questions</SiteDisplayHeading>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6">
          <Rows label={SYMPTOMS_INTRO.eyebrow}>
            <ServiceRow id="symptoms" title={SYMPTOMS_INTRO.headline}>
              <p>{SYMPTOMS_INTRO.copy}</p>
              <ul className={styles.topics}>
                {MERCHANT_SYMPTOMS.map((item) => {
                  const target = CAPABILITY_ENTITIES[item.capability]
                  return (
                    <li key={item.symptom}>
                      <h4>{item.symptom}</h4>
                      <p>{item.explanation}</p>
                      <p>
                        {item.serviceArea ? <>Service area: <strong>{item.serviceArea}</strong>, within </> : <>Service: </>}
                        <Link href={`${target.href}${item.anchor ?? ''}`} className="inline-flex items-center font-semibold text-hb-link underline underline-offset-4">{target.name}</Link>
                      </p>
                    </li>
                  )
                })}
              </ul>
              <SiteLinkArrow href={GROWTH_REVIEW_HREF}>Not sure which applies? Start a Growth Review</SiteLinkArrow>
            </ServiceRow>
          </Rows>

          <Rows label="Frequently asked questions">
            <ServiceRow title={SERVICES_HERO.question}><p>{SERVICES_HERO.lede}</p></ServiceRow>
            {SERVICES_FAQ.map((item) => <ServiceRow key={item.question} title={item.question}><p>{item.answer}</p></ServiceRow>)}
          </Rows>

          <Rows label={CONNECT_INTRO.eyebrow}>
            <ServiceRow id="how-capabilities-connect" title={CONNECT_INTRO.headline}>
              <p>{CONNECT_INTRO.answer}</p>
              <ul className={shared.ticks}>{CONNECT_INTRO.points.map((point) => <li key={point}>{point}</li>)}</ul>
              <p>{CONNECT_INTRO.close}</p>
              <SiteLinkArrow href="/how-we-work">See how Hbee sequences the work</SiteLinkArrow>
            </ServiceRow>
            <ServiceRow id="six-capabilities" title={SYSTEM_INTRO.headline.join(' ')}>
              <p>{SYSTEM_INTRO.copy}</p>
              <ul className={styles.topics}>
                {SERVICE_GROUPS.map((group) => (
                  <li key={group.key}>
                    <h4>{group.name}</h4>
                    <p>{group.statement} {group.capabilities.map((capability) => capability.name).join(', ')}.</p>
                  </li>
                ))}
              </ul>
            </ServiceRow>
            <ServiceRow id="how-we-use-them" title={METHOD_INTRO.headline.join(' ')}>
              <p>{METHOD_INTRO.copy}</p>
              <ol className={styles.topics}>
                {METHOD_STAGES.map((stage, i) => (
                  <li key={stage.name}>
                    <h4>{i + 1}. {stage.name}</h4>
                    <p>{stage.text}</p>
                  </li>
                ))}
              </ol>
              <p><strong>{METHOD_INTRO.notBundle.title}</strong> {METHOD_INTRO.notBundle.text}</p>
              <SiteLinkArrow href="/how-we-work">Our approach</SiteLinkArrow>
            </ServiceRow>
          </Rows>
        </div>
      </SiteGrid>
    </SiteSection>
  )
}
