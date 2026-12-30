import type { CSSProperties, ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'

import { cn } from '@/lib/cn'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import type { TeamMember } from '@/lib/site/about-data'
import type { WorkImage } from '@/lib/site/work-data'
import { CompareSlider } from '../home/CompareSlider'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteScene } from '../motion/SiteScene'
import { EXAMPLE } from '../pricing/pricing-content'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { SiteContainer } from '../primitives/SiteContainer'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteLede } from '../primitives/SiteTypography'
import { ClosedMessage } from './ClosedMessage'
import { HeroVisit } from './HeroVisit'
import { ProgrammeForm } from './ProgrammeForm'
import { StickyApply } from './StickyApply'
import { StoreCheck } from './StoreCheck'
import { TrafficPicture } from './TrafficPicture'
import { APPLY, APPLY_BUTTON, APPLY_ID, BACKPACK, CHECK, CLOSING, CLOSING_ID, COST, GET, HERO, HERO_APPLY_ID, PROJECT, QUESTIONS, STORY, TEAM, TRAFFIC } from './programme-content'
import shared from '../growth-support/growth-support.module.css'
import styles from './growth-programme.module.css'

/** Every Apply button on the page. All of them leave when the programme closes. */
function ApplyButton({ className }: { className?: string }) {
  if (!GROWTH_PROGRAMME.applicationsOpen) return null
  return <SiteButton href={`#${APPLY_ID}`} variant="conversion" size="lg" arrow className={className}>{APPLY_BUTTON}</SiteButton>
}

/** Heading on the left, one supporting sentence on the right (below it on phones). */
function SplitIntro({ id, headline, text, large = false }: { id: string; headline: ReactNode; text: string; large?: boolean }) {
  return (
    <SiteReveal className={styles.split}>
      <SiteDisplayHeading id={id} size={large ? 'h1' : 'h2'}>{headline}</SiteDisplayHeading>
      <SiteLede>{text}</SiteLede>
    </SiteReveal>
  )
}

/* ── 1. Hero. The copy is server-rendered and visible immediately; the sample visit starts at its first moment. ── */

export function ProgrammeHero() {
  return (
    <SiteSection tone="white" spacing="none" contained={false} aria-labelledby="gp-title" className={cn(styles.hero, styles.blueHeads)}>
      <SiteContainer className={styles.heroGrid}>
        <div data-hero-copy="" className={styles.heroCopy}>
          <p className={styles.tag}>{HERO.tag}</p>
          <SiteDisplayHeading as="h1" size="h1" id="gp-title" className={styles.heroTitle}>
            {HERO.headline} <em>{HERO.question}</em>
          </SiteDisplayHeading>
          <SiteLede className="mt-5 max-w-[34rem]">{HERO.text}</SiteLede>
          {GROWTH_PROGRAMME.applicationsOpen ? (
            <>
              <div id={HERO_APPLY_ID}><ApplyButton className={styles.heroAction} /></div>
              <p className={styles.small}>{HERO.small}</p>
            </>
          ) : (
            <ClosedMessage className={styles.heroClosed} />
          )}
        </div>
        <HeroVisit />
      </SiteContainer>
    </SiteSection>
  )
}

/* ── 2. The questions she had ── */

export function ProgrammeStory() {
  return (
    <SiteSection tone="night" aria-labelledby="gp-story-title" className={styles.deep}>
      {/* The photograph fades as her questions go by. */}
      <SiteScene from={0.62} to={0.2} className={styles.story}>
        <SiteReveal className={styles.storyCopy}>
          <SiteDisplayHeading id="gp-story-title">{STORY.headline}</SiteDisplayHeading>
          <SiteLede className="mt-4">{STORY.text}</SiteLede>
          <div className={styles.storyPhoto}><SiteImage src={BACKPACK} alt="" sizes="(min-width: 900px) 300px, 150px" /></div>
        </SiteReveal>
        <ol className={styles.lines}>
          {STORY.lines.map((line) => <SiteReveal as="li" motion="none" key={line}>{line}</SiteReveal>)}
        </ol>
      </SiteScene>
    </SiteSection>
  )
}

/* ── 3. Store check ── */

export function ProgrammeCheck() {
  return (
    <SiteSection tone="white" aria-labelledby="gp-check-title" className={styles.blueHeads}>
      <SiteReveal>
        <SiteDisplayHeading id="gp-check-title">{CHECK.headline}</SiteDisplayHeading>
        <SiteLede className="mt-4">{CHECK.text}</SiteLede>
      </SiteReveal>
      <SiteReveal motion="item">
        <StoreCheck><ApplyButton className={styles.wide} /></StoreCheck>
      </SiteReveal>
    </SiteSection>
  )
}

/* ── 4. The traffic picture: an illustration, labelled as one ── */

export function ProgrammeTraffic() {
  return (
    <SiteSection tone="mist" aria-labelledby="gp-traffic-title" className={styles.blueHeads}>
      <SplitIntro id="gp-traffic-title" headline={TRAFFIC.headline} text={TRAFFIC.text} large />
      <SiteReveal motion="item"><TrafficPicture /></SiteReveal>
    </SiteSection>
  )
}

/* ── 5. What the stores get: native choices, one sample document at a time ── */

export function ProgrammeGet() {
  return (
    <SiteSection tone="white" aria-labelledby="gp-get-title" className={styles.blueHeads}>
      <SiteReveal>
        <SiteDisplayHeading id="gp-get-title">{GET.headline}</SiteDisplayHeading>
        <SiteLede className="mt-4">{GET.text}</SiteLede>
      </SiteReveal>
      <SiteReveal motion="item">
        <div role="radiogroup" aria-labelledby="gp-get-title" className={styles.tabs}>
          {GET.items.map(({ title, text, sample }, i) => (
            <div key={title} className={styles.tab}>
              <h3 className={styles.tabHead}>
                <label>
                  <input type="radio" name="gp-get" value={title} defaultChecked={i === 0} />
                  <span>{title}</span>
                  <ChevronRight aria-hidden="true" strokeWidth={2.5} />
                </label>
              </h3>
              <p className={styles.tabText}>{text}</p>
              <div className={styles.panel}>
                <div className={styles.doc}>
                  <p className={styles.docHead}><span>{sample.label}</span> <span>Sample</span></p>
                  {sample.title && <p className={styles.docTitle}>{sample.title}</p>}
                  {sample.facts && (
                    <dl>
                      {sample.facts.map((fact) => (
                        <div key={fact.term}>
                          <dt>{fact.term}</dt>
                          <dd>{fact.flag ? <span className={styles.flag}>{fact.text}</span> : fact.text}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {sample.quarters && (
                    <ol className={styles.quarters}>
                      {sample.quarters.map((quarter) => <li key={quarter.months}><span>{quarter.months}</span> {quarter.focus}</li>)}
                    </ol>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SiteReveal>
      <ApplyButton className={styles.after} />
    </SiteSection>
  )
}

/* ── 6. What is free and what is paid ── */

export function ProgrammeCost() {
  const { free, onUs, paid } = COST
  return (
    <SiteSection tone="night" aria-labelledby="gp-cost-title" className={styles.deep}>
      <SplitIntro id="gp-cost-title" headline={COST.headline} text={COST.text} large />
      <ol className={styles.path}>
        <SiteReveal as="li" motion="item">
          <span className={styles.when}>{free.when}</span>
          <h3>{free.price}</h3>
          <p>{free.text}</p>
        </SiteReveal>
        <SiteReveal as="li" motion="item">
          <span className={styles.when}>{onUs.when}</span>
          <h3>{onUs.price}</h3>
          <ul>
            {onUs.items.map((item) => <li key={item}><Check aria-hidden="true" strokeWidth={3} />{item}</li>)}
          </ul>
        </SiteReveal>
        <SiteReveal as="li" motion="item">
          <span className={styles.when}>{paid.when}</span>
          <h3>{paid.price}</h3>
          <p>{paid.text}</p>
          <SiteLinkArrow href={paid.link.href} className="mt-2 min-h-[44px]">{paid.link.label}</SiteLinkArrow>
        </SiteReveal>
      </ol>
    </SiteSection>
  )
}

/* ── 7. One real project, from its published record. Design changes only, no sales claims. ── */

export function ProgrammeProject({ pair }: { pair?: [WorkImage, WorkImage] }) {
  if (!pair) return null
  return (
    <SiteSection tone="white" aria-labelledby="gp-project-title" className={styles.blueHeads}>
      <SplitIntro id="gp-project-title" headline={PROJECT.headline} text={PROJECT.text} />
      <SiteReveal motion="none" className={styles.compareReveal}>
        <CompareSlider before={{ src: pair[0].src, alt: EXAMPLE.beforeAlt }} after={{ src: pair[1].src, alt: EXAMPLE.afterAlt }} />
      </SiteReveal>
      <ul className={styles.changes}>
        {PROJECT.changes.map((change) => <SiteReveal as="li" motion="item" key={change.title}><b>{change.title}</b>{change.text}</SiteReveal>)}
      </ul>
      <div className={styles.projectNote}>
        <p>{PROJECT.note}</p>
        <SiteLinkArrow href={EXAMPLE.href} className="min-h-[44px]">{PROJECT.link}</SiteLinkArrow>
      </div>
    </SiteSection>
  )
}

/* ── 8. The team, from the same records and in the same order as the About page ── */

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

export function ProgrammeTeam({ team }: { team: TeamMember[] }) {
  return (
    <SiteSection tone="cloud" aria-labelledby="gp-team-title" className={styles.blueHeads}>
      <SplitIntro id="gp-team-title" headline={TEAM.headline} text={TEAM.text} />
      {team.length > 0 && (
        // One row people swipe through on phones; revealed as a group, because the ones off to the side are not on screen yet.
        <SiteReveal as="ul" motion="none" className={styles.people}>
          {team.map((member, i) => (
            <li key={member.id} data-motion="item" style={{ '--hb-motion-index': i } as CSSProperties}>
              <span className={styles.face}>
                {member.portrait ? <SiteImage src={member.portrait.src} alt={member.portrait.alt} sizes="104px" /> : <span aria-hidden="true">{initials(member.name)}</span>}
              </span>
              <b>{member.name}</b>
              {member.role}
            </li>
          ))}
        </SiteReveal>
      )}
      <div className={styles.teamActions}>
        <ApplyButton />
        <SiteLinkArrow href={TEAM.link.href} className="min-h-[44px]">{TEAM.link.label}</SiteLinkArrow>
      </div>
    </SiteSection>
  )
}

/* ── 9. Application ── */

export function ProgrammeApplication() {
  return (
    <SiteSection tone="mist" id={APPLY_ID} aria-labelledby="gp-apply-title" className={cn(styles.apply, styles.blueHeads)}>
      <div className={styles.applyGrid}>
        <SiteReveal>
          <SiteDisplayHeading id="gp-apply-title">{APPLY.headline}</SiteDisplayHeading>
          <SiteLede className="mt-4">{APPLY.text}</SiteLede>
          <ol className={styles.next}>
            {APPLY.next.map((step) => <li key={step.when}><b>{step.when}</b> {step.text}</li>)}
          </ol>
          <p className={styles.applyNote}>{APPLY.note}</p>
        </SiteReveal>
        <SiteReveal motion="item"><ProgrammeForm /></SiteReveal>
      </div>
    </SiteSection>
  )
}

/* ── 10. Questions (the native rows the site already uses) ── */

export function ProgrammeQuestions() {
  return (
    <SiteSection tone="white" aria-labelledby="gp-questions-title" className={styles.blueHeads}>
      <div className={styles.questions}>
        <SiteReveal><SiteDisplayHeading id="gp-questions-title">{QUESTIONS.headline}</SiteDisplayHeading></SiteReveal>
        <div className={cn(shared.faq, styles.faq)}>
          {QUESTIONS.items.map((item) => (
            <details key={item.q} className={shared.faqItem}>
              <summary className={shared.faqQ}>{item.q}</summary>
              <p className={shared.faqA}>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </SiteSection>
  )
}

/* ── 11. Closing ── */

export function ProgrammeClosing() {
  return (
    <SiteSection tone="night" id={CLOSING_ID} aria-labelledby="gp-closing-title" className={cn(styles.deep, styles.closing)}>
      <SiteReveal>
        <SiteDisplayHeading id="gp-closing-title" size="h1">{CLOSING.headline}</SiteDisplayHeading>
        <SiteLede className="mx-auto mt-5">{CLOSING.text}</SiteLede>
        <ApplyButton className={styles.after} />
      </SiteReveal>
    </SiteSection>
  )
}

/* ── Phones only: the Apply bar ── */

export function ProgrammeStickyApply() {
  return GROWTH_PROGRAMME.applicationsOpen ? <StickyApply /> : null
}
