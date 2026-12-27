import type { ReactNode } from 'react'
import { Bag, CreativeDrawing, EmailDrawing, Frame, Lines, SamplePrice, Title, type SampleEmail } from '../capability/ServiceSamples'
import { SERVICE_PAGES } from '../capability/service-page-content'
import { LEAKS } from '../home/home-page-content'
import { SampleFinder } from '../home/SampleFinder'
import { PACKAGE_PAGES, type PackagePageSlug } from './package-pages-content'
import styles from '../home/home-conversion.module.css'

/* The four package samples, drawn with the service pages' parts. Decorative (aria-hidden): the list beside each says it in words. */

const REPORT: [string, number][] = [['Google search', 3], ['Instagram ad', 2], ['Email', 1]]

function FoundDrawing() {
  const clear = (
    <>
      <Title x={36} y={148} lines={['Canvas Day Bag for', 'Work and Gym']} />
      <text x="36" y="196" className={styles.phoneFix}>Fits a laptop. Ships in 2 days.</text>
    </>
  )
  return (
    <Frame title="Sample search">
      <rect x="22" y="48" width="236" height="38" rx="19" fill="var(--hb-white)" stroke="var(--hb-blue)" strokeWidth="1.75" />
      <circle cx="42" cy="66" r="5.5" fill="none" stroke="var(--hb-blue)" strokeWidth="2" />
      <path d="M46 70l5 5" stroke="var(--hb-blue)" strokeWidth="2" strokeLinecap="round" />
      <text x="60" y="71.5" className={styles.phoneFix}>canvas bag for work</text>
      <rect x="22" y="100" width="236" height="116" rx="12" fill="var(--hb-mist)" />
      <text x="36" y="122" className={styles.phoneStore}>Sample Store</text>
      <g data-fix="1">
        <Title x={36} y={148} lines={['Home | Sample Store']} />
        <text x="36" y="172" className={styles.phoneFix}>Welcome to our store. Shop now.</text>
      </g>
      <g data-fix="2">{clear}</g>
      <g data-fix="3">{clear}</g>
      <rect x="22" y="232" width="236" height="192" rx="12" fill="var(--hb-white)" stroke="var(--hb-structure-soft)" strokeWidth="1.5" />
      <rect data-fix="3" x="22" y="232" width="236" height="192" rx="12" fill="var(--hb-ice)" stroke="var(--hb-blue)" strokeWidth="1.75" />
      <Title x={36} y={262} lines={['Orders report']} />
      {REPORT.map(([source, orders], i) => (
        <g key={source}>
          <text x="36" y={292 + i * 28} className={styles.phoneStore}>{source}</text>
          <text x="226" y={293 + i * 28} className={styles.phonePrice}>{orders}</text>
        </g>
      ))}
      <path d="M36 364h208" stroke="var(--hb-structure-soft)" strokeWidth="1.5" />
      <text x="36" y="386" className={styles.phoneStore}>Total in the report</text>
      <text x="226" y="387" className={styles.phonePrice}>6</text>
      <text x="36" y="410" className={styles.phoneStore}>Orders in the store</text>
      <text x="226" y="411" className={styles.phonePrice}>6</text>
    </Frame>
  )
}

const EMAILS: SampleEmail[] = [
  { subject: ['Your bag is', 'still here'], button: 'Back to your cart', art: 'bag' },
  { subject: ['Will it fit', 'your laptop?'], button: 'See the size', art: 'laptop' },
  { subject: ['Questions before', 'you order?'], button: 'Ask us', art: 'question' },
  { subject: ['Thanks. Here’s what', 'happens next'], button: 'Follow your order', art: 'delivery' },
  { subject: ['How to look after', 'your bag'], button: 'Read the guide', art: 'care' },
  { subject: ['A pouch that', 'fits inside'], button: 'See the pouch', art: 'pouch' },
]

const Tick = ({ y, label }: { y: number; label: string }) => (
  <>
    <rect x="36" y={y} width="208" height="46" rx="10" fill="var(--hb-mist)" />
    <path d={`M50 ${y + 23}l5 5 9-9`} fill="none" stroke="var(--hb-blue)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <text x="76" y={y + 27.5} className={styles.phoneFix}>{label}</text>
  </>
)

function MonthDrawing() {
  const stop = (i: number) => 44 + i * 64
  return (
    <Frame title="Sample month">
      <path d="M44 72h192" stroke="var(--hb-structure-soft)" strokeWidth="3" />
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={stop(i)} cy="72" r="7" fill="var(--hb-white)" stroke="var(--hb-blue)" strokeWidth="2.5" />)}
      <rect x="20" y="100" width="240" height="326" rx="14" fill="var(--hb-white)" stroke="var(--hb-structure-soft)" strokeWidth="1.5" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} data-fix={i + 1}>
          <circle cx={stop(i)} cy="72" r="11" fill="var(--hb-orange)" stroke="var(--hb-white)" strokeWidth="2" />
          <path d={`M${stop(i) - 9} 101l9-11 9 11z`} fill="var(--hb-structure-soft)" />
        </g>
      ))}
      <g data-fix="1">
        <Title x={36} y={134} lines={['This month’s', 'priority']} />
        <rect x="36" y="178" width="208" height="84" rx="10" fill="var(--hb-ice)" />
        <text x="50" y="214" className={styles.phoneStore}>Show the delivery cost</text>
        <text x="50" y="236" className={styles.phoneStore}>before the cart</text>
        <text x="36" y="296" className={styles.phoneFix}>Later</text>
        <Lines x={36} y={312} widths={[190, 150, 172]} />
      </g>
      <g data-fix="2">
        <rect x="36" y="116" width="208" height="128" rx="10" fill="var(--hb-mist)" />
        <Bag x={91} y={132} />
        <Title x={36} y={276} lines={['Canvas day bag']} />
        <SamplePrice x={36} y={300} />
        <rect x="36" y="312" width="208" height="30" rx="6" fill="var(--hb-ice)" />
        <text x="46" y="331.5" className={styles.phoneFix}>{LEAKS.points[1].fix}</text>
        <rect x="36" y="356" width="208" height="42" rx="10" fill="var(--hb-night)" />
        <text x="140" y="382" className={styles.phoneButton}>Add to cart</text>
      </g>
      <g data-fix="3">
        <Title x={36} y={134} lines={['Checked']} />
        <Tick y={156} label="On a phone" />
        <Tick y={214} label="On a computer" />
        <Tick y={272} label="With a test order" />
      </g>
      <g data-fix="4">
        <Title x={36} y={134} lines={['Your report']} />
        <text x="36" y="168" className={styles.phoneFix}>What changed</text>
        <rect x="36" y="180" width="208" height="66" rx="10" fill="var(--hb-ice)" />
        <text x="50" y="208" className={styles.phoneStore}>Delivery cost now shows</text>
        <text x="50" y="230" className={styles.phoneStore}>on product pages</text>
        <text x="36" y="282" className={styles.phoneFix}>What comes next</text>
        <rect x="36" y="294" width="208" height="46" rx="10" fill="var(--hb-mist)" />
        <text x="50" y="322" className={styles.phoneStore}>A clearer returns page</text>
      </g>
    </Frame>
  )
}

const DRAWING: Record<PackagePageSlug, ReactNode> = {
  'found-and-tracked-sprint': <FoundDrawing />,
  'repeat-buyer-setup': <EmailDrawing emails={EMAILS} />,
  'trust-and-creative-pack': <CreativeDrawing />,
  'monthly-growth-plan': <MonthDrawing />,
}

export function PackageSample({ slug }: { slug: PackagePageSlug }) {
  const { legend, label, hint, points } = PACKAGE_PAGES[slug].sample
  return (
    <SampleFinder id="sample" legend={legend} label={label} hint={hint} points={points.length ? points : SERVICE_PAGES['creative-ugc'].sample.points}>
      {DRAWING[slug]}
    </SampleFinder>
  )
}
