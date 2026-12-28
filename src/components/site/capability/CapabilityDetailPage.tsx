import { notFound } from 'next/navigation'
import type { InsightSummary } from '@/lib/site/insights-data'
import type { WorkItem } from '@/lib/site/work-data'
import { CAPABILITY_DETAILS, capabilityIdentity } from './capability-content'
import { CapabilityHero } from './CapabilityHero'
import { CapabilityApproach, CapabilityCta, CapabilityFaq, CapabilityOpportunity, CapabilityWork } from './CapabilitySections'
import { CapabilityChecks, CapabilityQuestions, CapabilitySigns, CapabilitySteps } from './CapabilitySemanticSections'
import { ServiceLast, ServiceOpening, ServicePrice, ServiceProject, ServiceReading, type ServiceExample } from './ServicePageSections'
import { OpenLinkedRow } from '../services/OpenLinkedRow'
import type { CapabilitySlug } from '../services/capability-entities'
import { CapabilitySystemFit } from './CapabilitySystemFit'
import { CapabilityShowcase } from './CapabilityShowcase'
import type { ShowcaseItem } from '@/lib/site/showcase-model'

/**
 * The capability-detail template. One structure for all six capabilities;
 * everything specific comes from the capability's content object
 * (capability-content.ts) and its identity in the Services system.
 *
 * Classic order (capabilities without `semantic` content):
 *   Hero · Opportunity · What we do · Real work / Insights · How it fits ·
 *   FAQ · Growth Review CTA
 *
 * Service page order (capabilities that provide `semantic`: all six today; guide chapter 2):
 *   Hero (the Hbee module system) · Opening line with a sample · Signs · What we check · Price · How it works · Project example ·
 *   Questions · Related reading · Price again · Last call
 *
 * Server component throughout; client code is limited to the shared
 * SiteNav and SiteReveal triggers, and OpenLinkedRow.
 */
export function CapabilityDetailPage({
  slug,
  work = [],
  insights = [],
  insightTitles = {},
  showcase = [],
  example,
  reading = [],
}: {
  slug: string
  work?: WorkItem[]
  insights?: InsightSummary[]
  /** Published Insights by slug → real title. Editorial links to any other Insight are omitted. */
  insightTitles?: Record<string, string>
  /** Media Library pieces explicitly placed on this capability; nothing renders when empty. */
  showcase?: ShowcaseItem[]
  /** The published project shown as the example. */
  example?: ServiceExample
  /** The related articles that are published. */
  reading?: InsightSummary[]
}) {
  const detail = CAPABILITY_DETAILS[slug]
  const identity = capabilityIdentity(slug)
  if (!detail || !identity) notFound()

  const name = identity.capability.name

  if (detail.semantic) {
    const service = slug as CapabilitySlug
    return (
      <>
        <CapabilityHero detail={detail} name={name} />
        <ServiceOpening slug={service} name={name} />
        <CapabilitySigns detail={detail} />
        <CapabilityChecks detail={detail} />
        <ServicePrice slug={service} />
        <CapabilitySteps detail={detail} />
        <ServiceProject detail={detail} slug={service} example={example} />
        <CapabilityShowcase slug={slug} items={showcase} />
        <CapabilityQuestions detail={detail} name={name} insightTitles={insightTitles} />
        <ServiceReading detail={detail} slug={service} reading={reading} />
        <ServicePrice slug={service} again />
        <ServiceLast headline={detail.cta.headline} location={`service_${slug}`} />
        <OpenLinkedRow />
      </>
    )
  }

  return (
    <>
      <CapabilityHero detail={detail} name={name} />
      <CapabilityOpportunity detail={detail} />
      <CapabilityApproach detail={detail} name={name} />
      <CapabilityWork detail={detail} work={work} insights={insights} />
      <CapabilityShowcase slug={slug} items={showcase} />
      <CapabilitySystemFit detail={detail} name={name} />
      <CapabilityFaq detail={detail} />
      <CapabilityCta detail={detail} />
    </>
  )
}
