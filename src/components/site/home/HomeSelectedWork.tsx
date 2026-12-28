import Link from 'next/link'
import { cn } from '@/lib/cn'
import type { FeaturedWork } from '@/lib/site/home-data'
import { ALL_WORK_HREF } from '@/lib/site/routes'
import { HbeeModuleGlyph } from '../module/HbeeModule'
import { SiteJourney } from '../motion/SiteJourney'
import { SiteLinkArrow } from '../primitives/SiteButton'
import { SiteTag } from '../primitives/SiteCard'
import { SiteImage } from '../primitives/SiteImage'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow } from '../primitives/SiteTypography'
import { SiteActionArrow } from '../primitives/SiteIcons'
import styles from './home.module.css'
import journey from './home-journeys.module.css'

/**
 * 08 — Selected work, from real portfolio_items rows (getFeaturedWork).
 * Image-first: the first project leads as a wide card, the rest change size and height along the row. Every field is optional: what the CMS doesn't hold is left
 * out — no placeholder metrics, no stock imagery standing in for a project.
 */
const LOOK = [
  { width: 40, align: 'center' },
  { width: 24, align: 'end' },
  { width: 29, align: 'start' },
  { width: 24, align: 'end' },
] as const

export function HomeSelectedWork({ work }: { work: FeaturedWork[] }) {
  // Empty state: no usable projects → keep the heading and one honest line,
  // collapse the section to compact spacing, render no media or placeholders.
  if (work.length === 0) {
    return (
      <SiteSection tone="cloud" spacing="compact" aria-labelledby="home-work-title">
        <WorkHeading />
        <p className="mt-4 max-w-[36rem] text-hb-fg-body">Featured case studies will appear here once projects are published.</p>
      </SiteSection>
    )
  }
  return (
    <SiteJourney
      tone="cloud"
      titleId="home-work-title"
      skip="the selected projects"
      intro={<WorkHeading />}
      introWidth={22}
      panels={work.map((item, i) => {
        const look = i === 0 ? LOOK[0] : LOOK[((i - 1) % 3) + 1]
        return { key: item.id, label: item.client, ...look, content: <WorkCard item={item} lead={i === 0} /> }
      })}
    />
  )
}

function WorkHeading() {
  return (
    <>
      <SiteEyebrow>Selected work</SiteEyebrow>
      <SiteDisplayHeading id="home-work-title" size="h2" className="mt-5">Built around real businesses.</SiteDisplayHeading>
      <SiteLinkArrow href={ALL_WORK_HREF} className="mt-5 min-h-[44px]">View all work</SiteLinkArrow>
    </>
  )
}

function WorkCard({ item, lead }: { item: FeaturedWork; lead: boolean }) {
  return (
    <article data-arrow-host="" className={cn(styles.mediaHover, 'group relative flex h-full flex-col')}>
      <div data-lead={lead ? '' : undefined} className={cn(styles.media, journey.workMedia)}>
        {item.image ? (
          <SiteImage
            src={item.image.src}
            alt={item.image.alt}
            sizes={lead ? '(min-width: 768px) 640px, 82vw' : '(min-width: 768px) 464px, 82vw'}
          />
        ) : (
          <div aria-hidden="true" className="flex h-full items-center justify-center">
            <HbeeModuleGlyph size={56} signal="quiet" />
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-1 flex-col">
        {item.industry && (
          <p className="text-[length:var(--hb-text-eyebrow)] font-semibold uppercase tracking-[0.14em] text-hb-fg-muted">
            {item.industry}
          </p>
        )}
        <h3
          className={cn(
            'mt-2 font-hb-display font-bold tracking-[-0.02em] text-hb-fg',
            lead ? 'text-[length:var(--hb-text-h3)] lg:text-[2rem]' : 'text-[length:var(--hb-text-h3)]',
          )}
        >
          <Link href={item.href} className="after:absolute after:inset-0 after:content-['']">
            {item.client}
          </Link>
        </h3>
        {item.title && <p className="mt-1 font-medium text-hb-ink">{item.title}</p>}
        {item.context && <p className={cn('mt-3 max-w-[36rem] leading-relaxed text-hb-fg-body', journey.workText)}>{item.context}</p>}

        {item.result && (
          <p className="mt-4 flex items-baseline gap-2">
            <span className="font-hb-display text-[1.75rem] font-bold tracking-[-0.02em] text-hb-blue">{item.result.value}</span>
            <span className="text-[0.875rem] text-hb-fg-body">{item.result.label}</span>
          </p>
        )}

        {item.services.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Services">
            {item.services.map((s) => (
              <li key={s}>
                <SiteTag>{s}</SiteTag>
              </li>
            ))}
          </ul>
        )}

        <span aria-hidden="true" className="mt-5 inline-flex items-center gap-1.5 font-semibold text-hb-link group-hover:underline">
          View case study <SiteActionArrow />
        </span>
      </div>
    </article>
  )
}
