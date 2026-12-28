import { cn } from '@/lib/cn'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import type { TeamMember } from '@/lib/site/about-data'
import { PEOPLE } from '../home/home-page-content'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { ProgrammeForm } from './ProgrammeForm'
import { ClosedMessage } from './ClosedMessage'
import { StorefrontVisual } from './StorefrontVisual'
import { APPLY, APPLY_ID, EXAMPLE_PLAN, HERO, QUESTIONS, STEPS } from './programme-content'
import shared from '../growth-support/growth-support.module.css'
import home from '../home/home-conversion.module.css'
import styles from './growth-programme.module.css'

/* ── 1. Hero (Royal Blue). Server-rendered and visible immediately. ── */

export function ProgrammeHero() {
  return (
    <SiteSection tone="night" spacing="none" aria-labelledby="gp-title" className={styles.hero}>
      <SiteGrid className="items-center gap-y-10">
        <div data-hero-copy="" className="col-span-4 md:col-span-8 lg:col-span-7">
          <SiteEyebrow signal>{HERO.eyebrow}</SiteEyebrow>
          <SiteDisplayHeading as="h1" size="h1" id="gp-title" className="mt-5">{HERO.headline}</SiteDisplayHeading>
          <SiteLede className="mt-5 max-w-[36rem]">{HERO.text}</SiteLede>
          {GROWTH_PROGRAMME.applicationsOpen ? (
            <>
              <div className={cn(shared.actions, styles.heroAction)}>
                <SiteButton href={`#${APPLY_ID}`} variant="conversion" size="lg" arrow>{HERO.button}</SiteButton>
              </div>
              <p className={styles.small}>{HERO.small}</p>
            </>
          ) : (
            <ClosedMessage className={styles.heroClosed} />
          )}
        </div>
        <div data-hero-visual="" className="col-span-4 md:col-span-8 lg:col-span-5">
          <StorefrontVisual className={styles.storefront} />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 2. The four steps on a year line, then the example plan (White) ── */

export function ProgrammeSteps() {
  return (
    <SiteSection tone="white" aria-labelledby="gp-steps-title">
      <SiteReveal>
        <SiteDisplayHeading id="gp-steps-title">{STEPS.headline}</SiteDisplayHeading>
      </SiteReveal>
      <ol className={styles.yearLine}>
        {STEPS.items.map((step) => (
          <SiteReveal as="li" motion="item" key={step.title} className={styles.step}>
            <h3 className={shared.itemTitle}>{step.title}</h3>
            <p className={shared.itemText}>{step.text}</p>
          </SiteReveal>
        ))}
      </ol>
      <ExamplePlan />
    </SiteSection>
  )
}

/** One quarter open at a time. Native details: touch, keyboard and screen readers work, with or without JavaScript. */
function ExamplePlan() {
  return (
    <div role="group" aria-labelledby="gp-plan-title" className={styles.plan}>
      <p id="gp-plan-title" className={styles.planLabel}>{EXAMPLE_PLAN.label}</p>
      <p className={styles.planNote}>{EXAMPLE_PLAN.note}</p>
      <div className={styles.quarters}>
        {EXAMPLE_PLAN.quarters.map((quarter, i) => (
          <details key={quarter.name} name="gp-quarter" open={i === 0} className={styles.quarter}>
            <summary className={styles.quarterButton}>
              <span className={styles.quarterName}>{quarter.name}</span>
              <span className={styles.quarterMonths}>{quarter.months}</span>
            </summary>
            <p className={styles.focus}>{quarter.focus}</p>
          </details>
        ))}
      </div>
    </div>
  )
}

/* ── 3. The founder: the homepage's photograph and words (White). The project before and after stands above it (HomeStoreProof). ── */

export function ProgrammeFounder({ team }: { team: TeamMember[] }) {
  const founder = team.find((member) => member.portrait && member.name.startsWith(PEOPLE.founder))
  return (
    <SiteSection tone="white" spacing="compact" aria-labelledby="gp-founder-title">
      <SiteReveal className="max-w-[48rem]">
        <SiteDisplayHeading id="gp-founder-title">{PEOPLE.headline}</SiteDisplayHeading>
        <div className={home.founder}>
          {founder?.portrait && (
            <div className={home.founderPhoto}><SiteImage src={founder.portrait.src} alt={founder.portrait.alt} sizes="144px" /></div>
          )}
          <SiteLede>{PEOPLE.text}</SiteLede>
        </div>
      </SiteReveal>
    </SiteSection>
  )
}

/* ── 4. Application (Mist) ── */

export function ProgrammeApplication() {
  return (
    <SiteSection tone="mist" id={APPLY_ID} aria-labelledby="gp-apply-title" className={shared.anchored}>
      <SiteGrid className="items-start gap-y-8">
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-5', shared.applyAside)}>
          <SiteDisplayHeading id="gp-apply-title">{APPLY.headline}</SiteDisplayHeading>
          <h3 className={cn(shared.itemTitle, styles.whoTitle)}>{APPLY.whoTitle}</h3>
          <ul className={cn(shared.ticks, styles.who)}>
            {APPLY.who.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={styles.promise}>{APPLY.promise}</p>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-7">
          <ProgrammeForm />
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 5. Questions (White; the native rows the site already uses) ── */

export function ProgrammeQuestions() {
  return (
    <SiteSection tone="white" aria-labelledby="gp-questions-title">
      <SiteGrid className="items-start gap-y-8">
        <SiteReveal className="col-span-4 md:col-span-8 lg:col-span-4">
          <SiteDisplayHeading id="gp-questions-title">{QUESTIONS.headline}</SiteDisplayHeading>
          <ul className={styles.links}>
            {QUESTIONS.links.map((link) => (
              <li key={link.href}><SiteLinkArrow href={link.href} className="min-h-[44px]">{link.label}</SiteLinkArrow></li>
            ))}
          </ul>
        </SiteReveal>
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-8', shared.faq, styles.faq)}>
          {QUESTIONS.items.map((item) => (
            <details key={item.q} className={shared.faqItem}>
              <summary className={shared.faqQ}>{item.q}</summary>
              <p className={shared.faqA}>{item.a}</p>
            </details>
          ))}
        </div>
      </SiteGrid>
    </SiteSection>
  )
}
