import { COMPANY_COPY } from '@/lib/site/company'
import { SiteReveal } from '../motion/SiteReveal'
import { SiteGrid } from '../primitives/SiteContainer'
import { SiteSection } from '../primitives/SiteSection'
import { SiteDisplayHeading, SiteEyebrow } from '../primitives/SiteTypography'
import { CompanyCertificate } from './CompanyCertificate'

/* ── 05 — Registered company: who a client signs with and pays. Facts only; the certificate is evidence, not an award. ── */

export function AboutCompany() {
  const { panel, about } = COMPANY_COPY
  return (
    <SiteSection id="company" tone="mist" spacing="compact" aria-labelledby="about-company-title">
      <SiteGrid className="items-center gap-y-10">
        <div className="col-span-4 md:col-span-4 lg:col-span-7">
          <SiteReveal motion="none">
            <SiteEyebrow motionIndex={0} signal>{panel.label}</SiteEyebrow>
          </SiteReveal>
          <SiteReveal index={1}>
            <SiteDisplayHeading id="about-company-title" size="h2" className="mt-6">
              {panel.heading}
            </SiteDisplayHeading>
          </SiteReveal>
          <SiteReveal motion="soft" index={2}>
            <p className="mt-6 max-w-[36rem] text-[1.0625rem] leading-relaxed text-hb-fg">{panel.text}</p>
            <p className="mt-4 max-w-[36rem] text-[1.0625rem] leading-relaxed text-hb-fg-body">{about}</p>
          </SiteReveal>
        </div>
        <SiteReveal motion="focus" index={1} className="col-span-4 md:col-span-4 lg:col-span-5">
          <CompanyCertificate />
        </SiteReveal>
      </SiteGrid>
    </SiteSection>
  )
}
