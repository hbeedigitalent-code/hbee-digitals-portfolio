import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/lib/cn'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteReveal } from '../motion/SiteReveal'
import { siteButtonClasses, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, CAPABILITY_ORDER, MODULE_IMAGE } from '../services/capability-entities'
import { ServicesHeroSystem } from '../services/ServicesHeroSystem'
import { GROWTH_SUPPORT_CAMPAIGN } from '@/lib/growth-support/application'
import { GROWTH_REVIEW_HREF, CONTACT_HREF } from '@/lib/site/routes'
import { ApplicationForm } from './ApplicationForm'
import { ApplyCta, WhatsAppCta } from './GrowthSupportLinks'
import {
  APPLY_ID,
  AREAS,
  CAPABILITY_SUPPORT,
  EXAMPLES,
  FAQ,
  FINAL,
  FORM_COPY,
  HERO,
  HOW_ID,
  INVESTMENT,
  NOMINATION,
  PROCESS,
  PROOF,
} from './growth-support-content'
import homeStyles from '../home/home.module.css'
import servicesStyles from '../services/services.module.css'
import surface from '../module/hbee-surface.module.css'
import styles from './growth-support.module.css'

function SectionHead({ id, eyebrow, headline, copy }: { id: string; eyebrow: string; headline: string; copy?: string }) {
  return (
    <div className={styles.head}>
      <SiteReveal motion="none">
        <SiteEyebrow motionIndex={0} signal>{eyebrow}</SiteEyebrow>
      </SiteReveal>
      <SiteReveal index={1}>
        <SiteDisplayHeading id={id} size="h2" className="mt-5">{headline}</SiteDisplayHeading>
      </SiteReveal>
      {copy && (
        <SiteReveal motion="soft" index={2}>
          <SiteLede className="mt-5">{copy}</SiteLede>
        </SiteReveal>
      )}
    </div>
  )
}

/* ── A. Hero (Cloud). Text is server-rendered and visible immediately. ── */

export function GrowthSupportHero() {
  return (
    <SiteSection tone="cloud" spacing="none" aria-labelledby="gs-title" className="overflow-hidden">
      <div aria-hidden="true" className={homeStyles.heroField}>
        <svg className={homeStyles.heroGrid} viewBox="0 0 600 500" preserveAspectRatio="none" focusable="false">
          <g stroke="var(--hb-structure)" strokeOpacity="0.08" strokeWidth="1">
            <path d="M0 125H600M0 250H600M0 375H600" />
            <path d="M150 0V500M300 0V500M450 0V500" />
          </g>
        </svg>
      </div>
      <SiteGrid className="items-center gap-y-12 pb-[var(--hb-space-section-compact)] pt-[clamp(2rem,4vw,3.5rem)]">
        <div data-hero-copy="" className="col-span-4 md:col-span-8 lg:col-span-7">
          <p className={homeStyles.eyebrow}>
            <span aria-hidden="true" className={homeStyles.eyebrowSignal} />
            <span className="min-w-0 flex-1 leading-relaxed">{HERO.eyebrow}</span>
          </p>
          <p className={styles.period}>{GROWTH_SUPPORT_CAMPAIGN.periodLabel}</p>
          <h1 id="gs-title" className="mt-4 font-hb-display font-bold text-hb-fg">
            <span className={styles.heroTitle}>
              {HERO.headline}
              <span className={homeStyles.stop}>.</span>
            </span>{' '}
            <span className={styles.heroSubtitle}>{HERO.subheadline}</span>
          </h1>
          <SiteLede className="mt-5 max-w-[36rem]">{HERO.lede}</SiteLede>
          <div className={styles.price}>
            <p className={styles.priceMain}>{HERO.price}</p>
            <p className={styles.priceDetail}>{HERO.priceDetail}</p>
          </div>
          <div className={styles.actions}>
            <ApplyCta location="hero">{HERO.primaryCta}</ApplyCta>
            <a href={`#${HOW_ID}`} className={siteButtonClasses('secondary', 'lg')}>
              {HERO.secondaryCta}
            </a>
          </div>
          <p className={styles.whatsappLine}>
            Prefer to chat? <WhatsAppCta location="hero" className={styles.link}>{HERO.whatsappCta}</WhatsAppCta>
          </p>
          <ul className={styles.heroFacts}>
            {HERO.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
        <div data-hero-visual="" className="col-span-4 md:col-span-8 lg:col-span-5">
          <ServicesHeroSystem label={HERO.visualLabel} className={styles.heroVisual} />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── B. What the nomination means (White) ── */

export function NominationExplained() {
  return (
    <SiteSection tone="white" aria-labelledby="gs-nomination-title">
      <SectionHead id="gs-nomination-title" eyebrow={NOMINATION.eyebrow} headline={NOMINATION.headline} copy={NOMINATION.copy} />
      <div className={styles.isNot}>
        <SiteReveal motion="card" className={cn(surface.surface, surface.blue, styles.isNotCard)}>
          <h3 className={styles.itemTitle}>{NOMINATION.isTitle}</h3>
          <ul className={styles.ticks}>
            {NOMINATION.is.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </SiteReveal>
        <SiteReveal motion="card" className={cn(surface.surface, surface.soft, styles.isNotCard)}>
          <h3 className={styles.itemTitle}>{NOMINATION.notTitle}</h3>
          <ul className={styles.notList}>
            {NOMINATION.not.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </SiteReveal>
      </div>
    </SiteSection>
  )
}

/* ── C. Six areas (Mist) ── */

export function SupportAreas() {
  return (
    <SiteSection tone="mist" aria-labelledby="gs-areas-title">
      <SectionHead id="gs-areas-title" eyebrow={AREAS.eyebrow} headline={AREAS.headline} copy={AREAS.copy} />
      <ul className={styles.areaGrid}>
        {CAPABILITY_ORDER.map((slug) => {
          const entity = CAPABILITY_ENTITIES[slug]
          const support = CAPABILITY_SUPPORT[slug]
          return (
            <SiteReveal as="li" motion="card" key={slug} className={cn(surface.surface, surface.interactive, surface.base, styles.area)}>
              <div className={styles.areaHead}>
                <Image src={MODULE_IMAGE[entity.module]} alt="" width={160} height={160} sizes="80px" className={styles.areaImage} />
                <h3 className={styles.areaName}>{entity.name}</h3>
              </div>
              <dl className={styles.areaFacts}>
                <div>
                  <dt>When it helps</dt>
                  <dd>{support.challenge}</dd>
                </div>
                <div>
                  <dt>Work may include</dt>
                  <dd>
                    <ul className={styles.ticks}>
                      {support.work.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              </dl>
              <SiteLinkArrow href={entity.href} className={styles.areaLink}>{entity.linkLabel}</SiteLinkArrow>
            </SiteReveal>
          )
        })}
      </ul>
    </SiteSection>
  )
}

/* ── D. Starter projects (White) ── */

export function ImplementationExamples() {
  return (
    <SiteSection tone="white" aria-labelledby="gs-examples-title">
      <SectionHead id="gs-examples-title" eyebrow={EXAMPLES.eyebrow} headline={EXAMPLES.headline} copy={EXAMPLES.copy} />
      <ul className={styles.examples}>
        {EXAMPLES.items.map((item) => (
          <SiteReveal as="li" motion="item" key={item.title} className={styles.example}>
            <p className={styles.exampleFrom}>{item.from}</p>
            <div className={styles.exampleTo}>
              <h3 className={styles.itemTitle}>{item.title}</h3>
              <ul className={styles.ticks}>
                {item.work.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          </SiteReveal>
        ))}
      </ul>
      <p className={styles.footnote}>{EXAMPLES.note}</p>
    </SiteSection>
  )
}

/* ── E. Investment (Mist): the approved starting price ── */

export function Investment() {
  return (
    <SiteSection tone="mist" aria-labelledby="gs-investment-title">
      <SiteGrid className="gap-y-8">
        <div className="col-span-4 md:col-span-8 lg:col-span-5">
          <SectionHead id="gs-investment-title" eyebrow={INVESTMENT.eyebrow} headline={INVESTMENT.headline} />
        </div>
        <SiteReveal motion="card" className={cn('col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7', surface.surface, surface.base, styles.investment)}>
          {INVESTMENT.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className={styles.investmentTotal}>{INVESTMENT.totalNote}</p>
        </SiteReveal>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── F. How it works (White) ── */

export function HowItWorks() {
  return (
    <SiteSection tone="white" id={HOW_ID} aria-labelledby="gs-how-title">
      <SectionHead id="gs-how-title" eyebrow={PROCESS.eyebrow} headline={PROCESS.headline} />
      <ol className={styles.steps}>
        {PROCESS.steps.map((step, i) => (
          <SiteReveal as="li" motion="item" key={step.name} className={styles.step}>
            <span className={styles.num}>{String(i + 1).padStart(2, '0')}</span>
            <h3 className={styles.itemTitle}>{step.name}</h3>
            <p className={styles.itemText}>{step.text}</p>
          </SiteReveal>
        ))}
      </ol>
      <p className={styles.footnote}>
        {PROCESS.after} <Link href="/how-we-work" className={styles.link}>{PROCESS.frameworkLink}</Link>.
      </p>
    </SiteSection>
  )
}

/* ── G. Genuine work (Cloud) ── */

export function GenuineWork() {
  return (
    <SiteSection tone="cloud" aria-labelledby="gs-proof-title">
      <SectionHead id="gs-proof-title" eyebrow={PROOF.eyebrow} headline={PROOF.headline} copy={PROOF.copy} />
      <ul className={styles.proofGrid}>
        {PROOF.items.map((item) => (
          <SiteReveal as="li" motion="card" key={item.name} className={cn(surface.surface, surface.base, styles.proofCard)}>
            <h3 className={styles.itemTitle}>{item.name}</h3>
            <p className={styles.itemText}>{item.text}</p>
            <SiteLinkArrow href={item.href} className={styles.areaLink}>{item.label}</SiteLinkArrow>
          </SiteReveal>
        ))}
      </ul>
      <p className={styles.footnote}>{PROOF.note}</p>
    </SiteSection>
  )
}

/* ── H. FAQ (White) ── */

export function GrowthSupportFaq() {
  return (
    <SiteSection tone="white" aria-labelledby="gs-faq-title">
      <SectionHead id="gs-faq-title" eyebrow={FAQ.eyebrow} headline={FAQ.headline} />
      <div className={styles.faq}>
        {FAQ.items.map((item) => (
          <details key={item.q} className={styles.faqItem}>
            <summary className={styles.faqQ}>{item.q}</summary>
            <p className={styles.faqA}>{item.a}</p>
          </details>
        ))}
      </div>
    </SiteSection>
  )
}

/* ── I. Enquiry form (Mist) ── */

export function Application() {
  return (
    <SiteSection tone="mist" id={APPLY_ID} aria-labelledby="gs-apply-title">
      <SiteGrid className="items-start gap-y-10">
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-5', styles.applyAside)}>
          <SectionHead id="gs-apply-title" eyebrow={FORM_COPY.eyebrow} headline={FORM_COPY.headline} copy={FORM_COPY.copy} />
          <ul className={cn(styles.ticks, styles.applyPoints)}>
            {FORM_COPY.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className={styles.footnote}>
            Not ready for a project? The <Link href={GROWTH_REVIEW_HREF} className={styles.link}>free Growth Review</Link> is a separate
            offer. Questions first? <Link href={CONTACT_HREF} className={styles.link}>Contact the team</Link> or{' '}
            <WhatsAppCta location="application" className={styles.link}>message us on WhatsApp</WhatsAppCta>.
          </p>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <ApplicationForm />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── J. Final conversion (Cloud, the Services CTA plane) ── */

export function FinalCta() {
  return (
    <SiteSection tone="cloud" spacing="compact" aria-labelledby="gs-final-title">
      <div className={servicesStyles.ctaPlane}>
        <div aria-hidden="true" className={servicesStyles.ctaField}>
          <HbeeModuleGlyph signal="quiet" className={servicesStyles.ctaGlyph} />
          <HbeeModuleGlyph signal="none" className={`${servicesStyles.ctaGlyph} ${servicesStyles.ctaGlyph2}`} />
          <HbeeModuleGlyph signal="none" className={`${servicesStyles.ctaGlyph} ${servicesStyles.ctaGlyph3}`} />
        </div>
        <div className="relative max-w-[44rem]">
          <SiteDisplayHeading id="gs-final-title" size="h2">{FINAL.headline}</SiteDisplayHeading>
          <p className="mt-5 max-w-[36rem] text-[1.0625rem] leading-relaxed text-hb-fg-body">{FINAL.copy}</p>
          <div className={styles.actions}>
            <ApplyCta location="final_cta">{FINAL.cta}</ApplyCta>
          </div>
          <p className={styles.footnote}>{FINAL.note}</p>
        </div>
      </div>
    </SiteSection>
  )
}
