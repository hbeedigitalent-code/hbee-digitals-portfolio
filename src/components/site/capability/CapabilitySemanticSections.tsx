import Link from 'next/link'
import { cn } from '@/lib/cn'
import { GROWTH_REVIEW_HREF } from '@/lib/site/routes'
import { CAPABILITY_GROUPS } from '../home/home-content'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow, SiteLede } from '../primitives/SiteTypography'
import { CAPABILITY_ENTITIES, CAPABILITY_ORDER } from '../services/capability-entities'
import { ServiceRow } from '../services/ServiceRow'
import type { CapabilityDetail } from './capability-content'
import type { QuestionIntent, SemanticLink, ServiceArea } from './capability-semantic'
import shared from '../growth-support/growth-support.module.css'
import pricing from '../pricing/pricing.module.css'
import styles from '../services/service-page.module.css'

/* The written sections of a service page. Everything in an expandable row is plain HTML in the page, open or not. */

/** Editorial links to an Insight render only when that Insight is published, labelled with its real title. */
function liveLinks(links: SemanticLink[] | undefined, insightTitles: Record<string, string>): SemanticLink[] {
  return (links ?? []).flatMap((link) => {
    if (!link.href.startsWith('/insights/')) return [link]
    const title = insightTitles[link.href.slice('/insights/'.length)]
    return title ? [{ href: link.href, label: title }] : []
  })
}

function RowLinks({ links }: { links: SemanticLink[] }) {
  if (!links.length) return null
  return (
    <ul className={styles.links}>
      {links.map((link) => (
        <li key={link.href}><SiteLinkArrow href={link.href} className="min-h-[44px]">{link.label}</SiteLinkArrow></li>
      ))}
    </ul>
  )
}

const Topics = ({ items }: { items: { name: string; text: string }[] }) => (
  <ul className={styles.topics}>
    {items.map((item) => (
      <li key={item.name}>
        <h4>{item.name}</h4>
        <p>{item.text}</p>
      </li>
    ))}
  </ul>
)

/* ── 2. Signs: four as cards, the rest one tap away ── */

const SIGNS_SHOWN = 4

function SignCards({ items }: { items: { name: string; text: string }[] }) {
  return (
    <ul className={styles.cards}>
      {items.map((item) => (
        <li key={item.name} className={styles.sign}>
          <h3>{item.name}</h3>
          <p>{item.text}</p>
        </li>
      ))}
    </ul>
  )
}

export function CapabilitySigns({ detail }: { detail: CapabilityDetail }) {
  const s = detail.semantic!.symptoms
  return (
    <SiteSection id="symptoms-and-diagnosis" tone="white" aria-labelledby="capability-symptoms-title" className={shared.anchored}>
      <SiteEyebrow signal>{s.eyebrow}</SiteEyebrow>
      <SiteDisplayHeading id="capability-symptoms-title" className="mb-8 mt-4 max-w-[44rem]">{s.headline}</SiteDisplayHeading>
      <SignCards items={s.items.slice(0, SIGNS_SHOWN)} />
      {s.items.length > SIGNS_SHOWN && (
        <details className={styles.more}>
          <summary>Show more signs</summary>
          <SignCards items={s.items.slice(SIGNS_SHOWN)} />
        </details>
      )}
    </SiteSection>
  )
}

/* ── 3. What we check: rows, the first one open ── */

export function CapabilityChecks({ detail }: { detail: CapabilityDetail }) {
  const d = detail.semantic!.diagnose
  return (
    <SiteSection id="what-we-diagnose" tone="mist" aria-labelledby="capability-diagnose-title" className={shared.anchored}>
      <SiteGrid className="items-start gap-y-8">
        <div className="col-span-4 md:col-span-8 lg:col-span-5">
          <SiteEyebrow signal>What we check</SiteEyebrow>
          <SiteDisplayHeading id="capability-diagnose-title" className="mt-4">{d.headline}</SiteDisplayHeading>
          <SiteLede className="mt-5">{d.intro}</SiteLede>
        </div>
        <div className={cn('col-span-4 md:col-span-8 lg:col-span-6 lg:col-start-7', shared.faq, styles.rows)}>
          {d.items.map((item, i) => (
            <ServiceRow key={item.name} title={item.name} open={i === 0}><p>{item.text}</p></ServiceRow>
          ))}
        </div>
      </SiteGrid>
    </SiteSection>
  )
}

/* ── 5. How it works: four steps on one line, stacked on phones ── */

export function CapabilitySteps({ detail }: { detail: CapabilityDetail }) {
  const a = detail.approach
  // The homepage's list for this service, unless the page names its own.
  const deliverables =
    detail.semantic?.deliverables ?? CAPABILITY_GROUPS.flatMap((group) => group.capabilities).find((c) => c.slug === detail.slug)?.deliverables ?? []
  return (
    <SiteSection id="what-we-do" tone="white" aria-labelledby="capability-approach-title" className={shared.anchored}>
      <SiteEyebrow signal>How it works</SiteEyebrow>
      <SiteDisplayHeading id="capability-approach-title" className="mt-4 max-w-[44rem]">{a.headline} {a.headlineAccent}</SiteDisplayHeading>
      <SiteLede className="mt-5">{a.copy}</SiteLede>
      <ol className={cn(pricing.line, pricing.line4)}>
        {a.steps.map((step) => (
          <SiteReveal as="li" motion="item" key={step.name} className={pricing.stop}>
            <h3 className={shared.itemTitle}>{step.name}</h3>
            <p className={shared.itemText}>{step.text}</p>
          </SiteReveal>
        ))}
      </ol>
      {deliverables.length > 0 && (
        <details className={styles.more}>
          <summary>Depending on the engagement, work may include</summary>
          <ul className={shared.ticks}>{deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      )}
      <SiteLinkArrow href="/how-we-work" className="mt-2 min-h-[44px]">Our approach</SiteLinkArrow>
    </SiteSection>
  )
}

/* ── 7. Questions: every question and answer, then the rest of what this service covers ── */

const INTENT_LABEL: Record<QuestionIntent, string> = {
  Definition: 'What it is',
  Problem: 'Why it happens',
  Evaluation: 'Whether you need it',
  Comparison: 'Comparing options',
  Commercial: 'What to expect',
  Diagnostic: 'Finding the cause',
}

export function CapabilityQuestions({ detail, name, insightTitles = {} }: { detail: CapabilityDetail; name: string; insightTitles?: Record<string, string> }) {
  const s = detail.semantic!
  const groups = (Object.keys(INTENT_LABEL) as QuestionIntent[])
    .map((intent) => ({ intent, items: s.questions.items.filter((item) => item.intent === intent) }))
    .filter((group) => group.items.length > 0)
  const areas = [s.serviceArea, ...(s.moreServiceAreas ?? [])].filter((area): area is ServiceArea => Boolean(area))
  const { opportunity, systemFit } = detail

  return (
    <SiteSection id="questions" tone="white" aria-labelledby="capability-questions-title" className={shared.anchored}>
      <SiteGrid className="items-start gap-y-10">
        <div className="col-span-4 md:col-span-8 lg:col-span-4">
          <SiteEyebrow signal>Questions merchants ask</SiteEyebrow>
          <SiteDisplayHeading id="capability-questions-title" className="mt-4">{s.questions.headline}</SiteDisplayHeading>
          <p className="mt-5 leading-relaxed text-hb-fg-body">{s.questions.intro}</p>
        </div>
        <div className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-6">
          {groups.map((group) => (
            <div key={group.intent} role="group" aria-label={INTENT_LABEL[group.intent]} className={styles.group}>
              <p className={styles.groupLabel}>{INTENT_LABEL[group.intent]}</p>
              <div className={cn(shared.faq, styles.rows)}>
                {group.items.map((item) => (
                  <ServiceRow key={item.question} title={item.question}>
                    <p>{item.answer}</p>
                    <RowLinks links={liveLinks(item.links, insightTitles)} />
                  </ServiceRow>
                ))}
              </div>
            </div>
          ))}

          <div role="group" aria-label={`More about ${name}`} className={styles.group}>
            <p className={styles.groupLabel}>More about {name}</p>
            <div className={cn(shared.faq, styles.rows)}>
              <ServiceRow title={`What does ${name} cover?`}><p>{s.definition}</p></ServiceRow>
              <ServiceRow title={opportunity.headline}>
                <p>{opportunity.copy}</p>
                <p><strong>Best suited to:</strong> {opportunity.bestFor}</p>
                <Topics items={opportunity.outcomes} />
              </ServiceRow>
              {areas.map((area) => (
                <ServiceRow key={area.id} id={area.id} title={area.title}>
                  <p>{area.answer}</p>
                  <Topics items={area.topics} />
                  <p>
                    {area.connection.text}{' '}
                    <Link href={area.connection.link.href} className="font-semibold text-hb-link underline underline-offset-4">{area.connection.link.label}</Link>.
                  </p>
                  <RowLinks links={liveLinks(area.links, insightTitles)} />
                </ServiceRow>
              ))}
              <ServiceRow id="connected-capabilities" title={`How ${name} depends on the rest of the system`}>
                <p>{systemFit.copy}</p>
                <ul className={styles.topics}>
                  {CAPABILITY_ORDER.filter((slug) => slug !== detail.slug).map((slug) => (
                    <li key={slug}>
                      <SiteLinkArrow href={CAPABILITY_ENTITIES[slug].href}>{CAPABILITY_ENTITIES[slug].name}</SiteLinkArrow>
                      <p>{systemFit.relations[slug]}</p>
                    </li>
                  ))}
                </ul>
                <RowLinks links={[
                  { label: 'Explore all six Hbee capabilities', href: '/services#capabilities' },
                  { label: 'Not sure which constraint comes first? Start a Growth Review', href: GROWTH_REVIEW_HREF },
                ]} />
              </ServiceRow>
            </div>
          </div>
        </div>
      </SiteGrid>
    </SiteSection>
  )
}
