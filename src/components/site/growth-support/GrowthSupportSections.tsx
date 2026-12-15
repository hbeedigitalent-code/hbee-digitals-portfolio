import Image from 'next/image'
import Link from 'next/link'

import { cn } from '@/lib/cn'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteReveal } from '../motion/SiteReveal'
import { siteButtonClasses, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, CAPABILITY_ORDER, MODULE_IMAGE } from '../services/capability-entities'
import { ServicesHeroSystem } from '../services/ServicesHeroSystem'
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
  NOMINATION_ID,
  PROCESS,
  PROOF,
  type CtaLocation,
} from './growth-support-content'
import homeStyles from '../home/home.module.css'
import servicesStyles from '../services/services.module.css'
import surface from '../module/hbee-surface.module.css'
import styles from './growth-support.module.css'

export type ProofImages = Record<string, { src: string; alt: string }>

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

/** A conversion point between sections: the same primary action to the one form. */
function CtaBand({ location }: { location: CtaLocation }) {
  return (
    <div className={styles.ctaBand}>
      <ApplyCta location={location} />
    </div>
  )
}

/* ── 1. Hero (Cloud). Text is server-rendered and visible immediately. ── */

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
      <SiteGrid className="items-center gap-y-10 pb-[var(--hb-space-section-compact)] pt-[clamp(1.5rem,4vw,3.5rem)]">
        <div data-hero-copy="" className="col-span-4 md:col-span-8 lg:col-span-7">
          <p className={homeStyles.eyebrow}>
            <span aria-hidden="true" className={homeStyles.eyebrowSignal} />
            <span className="min-w-0 flex-1 leading-relaxed">{HERO.eyebrow}</span>
          </p>
          <h1 id="gs-title" className="mt-4 font-hb-display font-bold text-hb-fg">
            <span className={styles.heroTitle}>
              {HERO.headline}
              <span className={homeStyles.stop}>.</span>
            </span>{' '}
            <span className={styles.heroSubtitle}>{HERO.subheadline}</span>
          </h1>
          <SiteLede className="mt-4 max-w-[34rem]">{HERO.lede}</SiteLede>
          <div className={styles.actions}>
            <ApplyCta location="hero" />
            <a href={`#${NOMINATION_ID}`} className={siteButtonClasses('secondary', 'lg')}>
              {HERO.secondaryCta}
            </a>
          </div>
          <p className={styles.heroPrice}>{HERO.price}</p>
          <p className={styles.whatsappLine}>
            Prefer to chat? <WhatsAppCta location="hero" className={styles.link}>{HERO.whatsappCta}</WhatsAppCta>
          </p>
        </div>
        <div data-hero-visual="" className="col-span-4 md:col-span-8 lg:col-span-5">
          <ServicesHeroSystem label={HERO.visualLabel} className={styles.heroVisual} />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 2. What the nomination means (White) ── */

export function NominationExplained() {
  return (
    <SiteSection tone="white" id={NOMINATION_ID} aria-labelledby="gs-nomination-title" className={styles.anchored}>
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
      <CtaBand location="nomination" />
    </SiteSection>
  )
}

/* ── 3. Capabilities (Mist) ── */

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
              <ul className={cn(styles.ticks, styles.areaWork)}>
                {support.work.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <SiteLinkArrow href={entity.href} className={styles.areaLink}>{entity.linkLabel}</SiteLinkArrow>
            </SiteReveal>
          )
        })}
      </ul>
    </SiteSection>
  )
}

/* ── 4. Investment (White): the approved starting price ── */

export function Investment() {
  return (
    <SiteSection tone="white" aria-labelledby="gs-investment-title">
      <SiteGrid className="items-center gap-y-8">
        <div className="col-span-4 md:col-span-8 lg:col-span-5">
          <SectionHead id="gs-investment-title" eyebrow={INVESTMENT.eyebrow} headline={INVESTMENT.headline} />
          <div className={styles.starter}>
            <h3 className={styles.itemTitle}>{EXAMPLES.title}</h3>
            <ul className={styles.chips}>
              {EXAMPLES.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <SiteReveal motion="card" className={cn('col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7', surface.surface, surface.base, styles.investment)}>
          <p className={styles.bigPrice} aria-hidden="true">
            <span>from</span> $75 <span>USD</span>
          </p>
          {INVESTMENT.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className={styles.investmentTotal}>{INVESTMENT.totalNote}</p>
        </SiteReveal>
      </SiteGrid>
      <CtaBand location="investment" />
    </SiteSection>
  )
}

/* ── 5. The one enquiry form (Mist) ── */

export function Application() {
  return (
    <SiteSection tone="mist" id={APPLY_ID} aria-labelledby="gs-apply-title" className={styles.anchored}>
      <SiteGrid className="items-start gap-y-8">
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-5', styles.applyAside)}>
          <SectionHead id="gs-apply-title" eyebrow={FORM_COPY.eyebrow} headline={FORM_COPY.headline} copy={FORM_COPY.copy} />
          <h3 className={cn(styles.itemTitle, styles.afterTitle)}>{FORM_COPY.afterTitle}</h3>
          <ul className={cn(styles.ticks, styles.applyPoints)}>
            {FORM_COPY.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className={styles.whatsappLine}>
            Prefer another route? <WhatsAppCta location="application" className={styles.link}>Message us on WhatsApp</WhatsAppCta>
          </p>
          <p className={styles.footnote}>
            You can also <Link href={CONTACT_HREF} className={styles.link}>contact the team</Link>. The{' '}
            <Link href={GROWTH_REVIEW_HREF} className={styles.link}>free Growth Review</Link> is a separate offer.
          </p>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <ApplicationForm />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 6. Published projects (Cloud) ── */

export function GenuineWork({ images = {} }: { images?: ProofImages }) {
  return (
    <SiteSection tone="cloud" aria-labelledby="gs-proof-title">
      <SectionHead id="gs-proof-title" eyebrow={PROOF.eyebrow} headline={PROOF.headline} copy={PROOF.copy} />
      <ul className={styles.proofGrid}>
        {PROOF.items.map((item) => {
          const image = images[item.href]
          return (
            <SiteReveal as="li" motion="card" key={item.name} className={cn(surface.surface, surface.base, styles.proofCard)}>
              {image ? (
                <div className={styles.proofMedia}>
                  <SiteImage src={image.src} alt={image.alt} sizes="(min-width: 1200px) 22vw, (min-width: 640px) 45vw, 100vw" />
                </div>
              ) : null}
              <div className={styles.proofBody}>
                <h3 className={styles.itemTitle}>{item.name}</h3>
                <p className={styles.itemText}>{item.text}</p>
                <SiteLinkArrow href={item.href} className={styles.areaLink}>{item.label}</SiteLinkArrow>
              </div>
            </SiteReveal>
          )
        })}
      </ul>
      <p className={styles.footnote}>{PROOF.note}</p>
      <CtaBand location="portfolio" />
    </SiteSection>
  )
}

/* ── 7. How it works (White) ── */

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

/* ── 8. FAQ (Mist; native details: works without JavaScript) ── */

export function GrowthSupportFaq() {
  return (
    <SiteSection tone="mist" aria-labelledby="gs-faq-title">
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

/* ── 9. Final conversion (Cloud, the Services CTA plane) ── */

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
            <ApplyCta location="faq" />
          </div>
          <p className={styles.footnote}>{FINAL.note}</p>
        </div>
      </div>
    </SiteSection>
  )
}
