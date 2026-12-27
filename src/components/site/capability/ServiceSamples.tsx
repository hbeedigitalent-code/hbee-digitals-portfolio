import type { ReactNode } from 'react'
import { LEAKS } from '../home/home-page-content'
import { SampleFinder } from '../home/SampleFinder'
import { StoreLeakFinder } from '../home/StoreLeakFinder'
import type { CapabilitySlug } from '../services/capability-entities'
import { SERVICE_PAGES } from './service-page-content'
import styles from '../home/home-conversion.module.css'

/* The six sample visuals. Each drawing is decorative (aria-hidden) and shares the homepage's sample store and day bag. A group
   marked data-fix="n" shows while point n is open. */

export function Frame({ title = LEAKS.label, children }: { title?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 280 452" width={280} height={452} aria-hidden="true" focusable="false" className={styles.phone}>
      <rect width="280" height="452" rx="32" fill="var(--hb-night)" />
      <rect x="8" y="8" width="264" height="436" rx="25" fill="var(--hb-white)" />
      <text x="26" y="33" className={styles.phoneStore}>{title}</text>
      {children}
    </svg>
  )
}

/** The day bag, 98 × 95 units at scale 1. */
export function Bag({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M25 34c0-34 48-34 48 0" fill="none" stroke="var(--hb-deep-blue)" strokeWidth="6" strokeLinecap="round" />
      <path d="M7 30h84l7 58a6 6 0 0 1-6 7H6a6 6 0 0 1-6-7z" fill="var(--hb-blue)" />
      <path d="M27 54h44v26H27z" fill="var(--hb-deep-blue)" />
      <rect x="44" y="50" width="10" height="9" rx="2" fill="var(--hb-ice)" />
    </g>
  )
}

/** The sample bag's price: part of the drawing, not one of ours. */
export const SamplePrice = ({ x, y }: { x: number; y: number }) => <text x={x} y={y} className={styles.phonePrice}>$48</text>

export const Lines = ({ y, widths, x = 26 }: { y: number; widths: number[]; x?: number }) => (
  <>{widths.map((width, i) => <rect key={i} x={x} y={y + i * 14} width={width} height="6" rx="3" fill="var(--hb-border-soft)" />)}</>
)

const Button = ({ y, label }: { y: number; label: string }) => (
  <>
    <rect x="26" y={y} width="228" height="42" rx="10" fill="var(--hb-night)" />
    <text x="140" y={y + 26} className={styles.phoneButton}>{label}</text>
  </>
)

/** Bold words over one or more lines. */
export const Title = ({ y, lines, x = 26 }: { y: number; lines: string[]; x?: number }) => (
  <text x={x} y={y} className={styles.phoneTitle}>{lines.map((line, i) => <tspan key={line} x={x} dy={i ? 23 : 0}>{line}</tspan>)}</text>
)

function SearchDrawing({ queries }: { queries: string[] }) {
  return (
    <Frame title="Search">
      <rect x="22" y="48" width="236" height="38" rx="19" fill="var(--hb-white)" stroke="var(--hb-blue)" strokeWidth="1.75" />
      <circle cx="42" cy="66" r="5.5" fill="none" stroke="var(--hb-blue)" strokeWidth="2" />
      <path d="M46 70l5 5" stroke="var(--hb-blue)" strokeWidth="2" strokeLinecap="round" />
      {queries.map((query, i) => <text key={query} data-fix={i + 1} x="60" y="71.5" className={styles.phoneFix}>{query}</text>)}
      <path d="M140 94v20m-7-7l7 7 7-7" fill="none" stroke="var(--hb-orange)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <g data-fix="1">
        <text x="26" y="142" className={styles.phoneFix}>Product page</text>
        <rect x="26" y="154" width="228" height="124" rx="10" fill="var(--hb-mist)" />
        <Bag x={91} y={168} />
        <Title y={308} lines={['Canvas day bag']} />
        <SamplePrice x={26} y={332} />
        <Button y={352} label="Add to cart" />
      </g>
      <g data-fix="2">
        <text x="26" y="142" className={styles.phoneFix}>Collection page</text>
        <Title y={168} lines={['Work and gym bags']} />
        {[[26, 184], [144, 184], [26, 304], [144, 304]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <rect x={x} y={y} width="110" height="84" rx="8" fill="var(--hb-mist)" />
            <Bag x={x + 28} y={y + 16} scale={0.56} />
            <Lines x={x} y={y + 92} widths={[74]} />
          </g>
        ))}
      </g>
      <g data-fix="3">
        <text x="26" y="142" className={styles.phoneFix}>Guide</text>
        <Title y={168} lines={['How to clean', 'a canvas bag']} />
        {[1, 2, 3].map((n) => (
          <g key={n}>
            <circle cx="38" cy={192 + n * 40} r="12" fill="var(--hb-ice)" />
            <text x="38" y={197 + n * 40} className={styles.phoneNumber}>{n}</text>
            <Lines x={60} y={185 + n * 40} widths={[186, 130]} />
          </g>
        ))}
        <rect x="26" y="352" width="228" height="62" rx="10" fill="var(--hb-mist)" />
        <Bag x={38} y={363} scale={0.42} />
        <text x="92" y="388" className={styles.phoneFix}>See the day bag</text>
      </g>
      <g data-fix="4">
        <text x="26" y="142" className={styles.phoneFix}>Returns page</text>
        <Title y={168} lines={['Returns']} />
        {['Return it within 30 days', 'Keep the tags on', 'Refund to your card'].map((text, i) => (
          <g key={text}>
            <rect x="26" y={188 + i * 54} width="228" height="42" rx="10" fill="var(--hb-mist)" />
            <path d={`M40 ${209 + i * 54}l5 5 9-9`} fill="none" stroke="var(--hb-blue)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <text x="66" y={213.5 + i * 54} className={styles.phoneFix}>{text}</text>
          </g>
        ))}
        <Button y={360} label="Start a return" />
      </g>
    </Frame>
  )
}

const TRACK: { title: string; note: string; missing?: boolean }[] = [
  { title: 'Ad click', note: 'Counted' },
  { title: 'Added to cart', note: 'Counted' },
  { title: 'Order placed', note: 'Event missing', missing: true },
]

function TrackingDrawing() {
  return (
    <Frame title="Sample order">
      <path d="M50 84v112" stroke="var(--hb-blue)" strokeWidth="3" />
      <path d="M50 196v132" stroke="var(--hb-orange)" strokeWidth="3" strokeDasharray="5 6" />
      {[50, 130, 210].map((y, i) => <rect key={y} data-fix={i + 1} x="20" y={y} width="240" height="68" rx="12" fill="var(--hb-ice)" stroke="var(--hb-blue)" strokeWidth="1.75" />)}
      {TRACK.map((step, i) => {
        const y = 84 + i * 80
        return (
          <g key={step.title}>
            <circle cx="50" cy={y} r="14" fill={step.missing ? 'var(--hb-orange)' : 'var(--hb-blue)'} />
            {step.missing
              ? <path d={`M50 ${y - 7}v8m0 5v.5`} stroke="var(--hb-night)" strokeWidth="3" strokeLinecap="round" />
              : <path d={`M43.5 ${y + 0.5}l4.5 4.5 8.5-8.5`} fill="none" stroke="var(--hb-white)" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />}
            <Title x={78} y={y - 2} lines={[step.title]} />
            <text x="78" y={y + 17} className={styles.phoneFix}>{step.note}</text>
          </g>
        )
      })}
      <rect x="26" y="308" width="228" height="112" rx="12" fill="var(--hb-white)" stroke="var(--hb-structure-soft)" strokeWidth="1.5" />
      <rect data-fix="4" x="26" y="308" width="228" height="112" rx="12" fill="var(--hb-ice)" stroke="var(--hb-blue)" strokeWidth="1.75" />
      <Title x={42} y={334} lines={['Report']} />
      {[['Ad clicks', '1'], ['Orders', '0']].map(([label, value], i) => (
        <g key={label}>
          <text x="42" y={364 + i * 34} className={styles.phoneStore}>{label}</text>
          <text x="222" y={366 + i * 34} className={styles.phonePrice}>{value}</text>
        </g>
      ))}
    </Frame>
  )
}

export function CreativeDrawing() {
  return (
    <Frame>
      <rect x="8" y="46" width="264" height="236" fill="var(--hb-mist)" />
      <g data-fix="1"><Bag x={76} y={98} scale={1.3} /></g>
      <g data-fix="2">
        {/* A laptop and a bottle on their way in. */}
        <rect x="70" y="80" width="82" height="70" rx="6" fill="var(--hb-white)" stroke="var(--hb-night)" strokeWidth="3" />
        <rect x="79" y="89" width="64" height="44" rx="2" fill="var(--hb-ice)" />
        <path d="M176 92h16v12l5 9v40h-26v-40l5-9z" fill="var(--hb-white)" stroke="var(--hb-night)" strokeWidth="3" strokeLinejoin="round" />
        <Bag x={76} y={118} scale={1.3} />
        <path d="M46 88v44m-9-9l9 9 9-9M232 88v44m-9-9l9 9 9-9" fill="none" stroke="var(--hb-orange)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="58" y="252" width="164" height="24" rx="12" fill="var(--hb-white)" />
        <text x="78" y="268.5" className={styles.phoneFix}>Fits a laptop + bottle</text>
      </g>
      <g data-fix="3">
        <rect x="8" y="46" width="264" height="236" fill="var(--hb-ice)" />
        <circle cx="132" cy="102" r="24" fill="var(--hb-structure)" />
        <path d="M84 282v-92c0-34 20-50 48-50s48 16 48 50v92z" fill="var(--hb-white)" />
        <path d="M112 144l54 58" stroke="var(--hb-deep-blue)" strokeWidth="6" strokeLinecap="round" />
        <Bag x={142} y={166} scale={0.82} />
        <circle cx="46" cy="80" r="17" fill="var(--hb-night)" />
        <path d="M41 71l15 9-15 9z" fill="var(--hb-white)" />
        <rect x="22" y="248" width="236" height="26" rx="13" fill="var(--hb-night)" />
        <text x="140" y="265.5" className={styles.phoneButton}>“Work, then the gym.”</text>
      </g>
      <Title y={312} lines={['Canvas day bag']} />
      <SamplePrice x={26} y={336} />
      <Button y={354} label="Add to cart" />
      <Lines y={412} widths={[228]} />
    </Frame>
  )
}

export interface SampleEmail {
  subject: string[]
  button: string
  art: 'bag' | 'laptop' | 'question' | 'delivery' | 'care' | 'pouch'
}

const EMAILS: SampleEmail[] = [
  { subject: ['Your bag is', 'still here'], button: 'Back to your cart', art: 'bag' },
  { subject: ['Thanks. Here’s what', 'happens next'], button: 'Follow your order', art: 'delivery' },
  { subject: ['How to look after', 'your bag'], button: 'Read the guide', art: 'care' },
  { subject: ['A pouch that', 'fits inside'], button: 'See the pouch', art: 'pouch' },
]

export function EmailDrawing({ emails }: { emails: SampleEmail[] }) {
  const stop = (i: number) => 44 + (i * 192) / (emails.length - 1)
  return (
    <Frame title="Sample email">
      <path d="M44 72h192" stroke="var(--hb-structure-soft)" strokeWidth="3" />
      {emails.map((email, i) => <circle key={email.button} cx={stop(i)} cy="72" r="7" fill="var(--hb-white)" stroke="var(--hb-blue)" strokeWidth="2.5" />)}
      <rect x="20" y="100" width="240" height="326" rx="14" fill="var(--hb-white)" stroke="var(--hb-structure-soft)" strokeWidth="1.5" />
      {emails.map((email, i) => (
        <g key={email.button} data-fix={i + 1}>
          <circle cx={stop(i)} cy="72" r="11" fill="var(--hb-orange)" stroke="var(--hb-white)" strokeWidth="2" />
          <path d={`M${stop(i) - 9} 101l9-11 9 11z`} fill="var(--hb-structure-soft)" />
          <Title x={36} y={134} lines={email.subject} />
          <rect x="36" y="174" width="208" height="122" rx="10" fill="var(--hb-mist)" />
          {email.art === 'bag' && <Bag x={91} y={188} />}
          {email.art === 'laptop' && (
            <>
              <rect x="56" y="204" width="80" height="58" rx="6" fill="var(--hb-white)" stroke="var(--hb-night)" strokeWidth="3" />
              <path d="M48 270h96" stroke="var(--hb-night)" strokeWidth="5" strokeLinecap="round" />
              <Bag x={156} y={196} scale={0.8} />
            </>
          )}
          {email.art === 'question' && (
            <>
              <path d="M92 192h96a10 10 0 0 1 10 10v46a10 10 0 0 1-10 10h-52l-20 18v-18H92a10 10 0 0 1-10-10v-46a10 10 0 0 1 10-10z" fill="var(--hb-white)" stroke="var(--hb-blue)" strokeWidth="3" strokeLinejoin="round" />
              <path d="M130 216c0-14 20-14 20 0 0 8-10 8-10 16m0 8v.5" fill="none" stroke="var(--hb-blue)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {email.art === 'delivery' && (
            <g fill="none" stroke="var(--hb-blue)" strokeWidth="4" strokeLinejoin="round">
              <path d="M84 214h66v42H84zM150 226h26l14 16v14h-40z" />
              <circle cx="104" cy="258" r="9" fill="var(--hb-white)" />
              <circle cx="170" cy="258" r="9" fill="var(--hb-white)" />
            </g>
          )}
          {email.art === 'care' && (
            <>
              <Bag x={62} y={200} scale={0.8} />
              <path d="M190 202c16 22 24 32 24 44a24 24 0 0 1-48 0c0-12 8-22 24-44z" fill="var(--hb-structure-soft)" />
            </>
          )}
          {email.art === 'pouch' && (
            <>
              <rect x="88" y="208" width="104" height="62" rx="10" fill="var(--hb-blue)" />
              <path d="M88 226h104" stroke="var(--hb-ice)" strokeWidth="3" />
              <rect x="172" y="222" width="8" height="18" rx="3" fill="var(--hb-ice)" />
            </>
          )}
          <Lines x={36} y={312} widths={[208, 150]} />
          <rect x="36" y="354" width="208" height="42" rx="10" fill="var(--hb-night)" />
          <text x="140" y="380" className={styles.phoneButton}>{email.button}</text>
        </g>
      ))}
    </Frame>
  )
}

function HeadlineDrawing() {
  return (
    <Frame>
      <rect x="8" y="46" width="264" height="168" fill="var(--hb-mist)" />
      <Bag x={82} y={74} scale={1.18} />
      <g data-fix="1">
        <Title y={250} lines={['Quality you', 'can trust']} />
        <Lines y={292} widths={[228, 176]} />
      </g>
      <g data-fix="2">
        <Title y={250} lines={['One bag for work', 'and the gym']} />
        <text x="26" y="302" className={styles.phoneFix}>Fits a laptop and your kit.</text>
        <path d="M226 244l6 6 12-12" fill="none" stroke="var(--hb-success)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Button y={332} label="Shop the bag" />
      <Lines y={396} widths={[228, 150]} />
    </Frame>
  )
}

const DRAWING: Partial<Record<CapabilitySlug, ReactNode>> = {
  'discovery-traffic': <SearchDrawing queries={['canvas day bag', 'bags for work and gym', 'how to clean a canvas bag', 'can I return a bag']} />,
  'digital-systems': <TrackingDrawing />,
  'creative-ugc': <CreativeDrawing />,
  'retention-growth': <EmailDrawing emails={EMAILS} />,
  'brand-positioning': <HeadlineDrawing />,
}

export function ServiceSample({ slug }: { slug: CapabilitySlug }) {
  const { legend, hint, points } = SERVICE_PAGES[slug].sample
  const drawing = DRAWING[slug]
  if (!drawing) return <StoreLeakFinder legend={legend} hint={hint} />
  return <SampleFinder id="sample" legend={legend} label={LEAKS.label} hint={hint} points={points}>{drawing}</SampleFinder>
}
