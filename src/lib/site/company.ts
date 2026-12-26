/**
 * The registered company behind the Hbee Digitals brand: the ONE place its name, number, contact details and social
 * profiles are written. Pure module (server, client and offline tests load it).
 *
 * Wording rules (owner approved): say "CAC Registered" or "Registered with the Corporate Affairs Commission", never
 * "CAC Certified". No registered office address is published until the owner supplies one.
 */

export const COMPANY = {
  legalName: 'Hbee Digital Systems Limited',
  brandName: 'Hbee Digitals',
  registrationNumber: 'RC 10081873',
  type: 'Private company limited by shares, Nigeria',
  incorporated: 'December 21, 2026',
  email: 'contact@hbeedigitals.com',
  whatsapp: { display: '+234 815 315 3827', href: 'https://wa.me/2348153153827' },
} as const

/** Company-owned profiles. They always take precedence over a CMS entry for the same network. */
export const COMPANY_SOCIAL: { label: string; href: string }[] = [
  { label: 'Instagram', href: 'https://instagram.com/thehbeedigitals' },
  { label: 'LinkedIn', href: 'https://linkedin.com/company/hbee-digitals' },
]

/** The approved profiles first, then any other network configured in Admin. */
export function withCompanyProfiles(configured: { label: string; href: string }[]) {
  return [...COMPANY_SOCIAL, ...configured.filter((profile) => !COMPANY_SOCIAL.some((own) => own.label === profile.label))]
}

const NAME_AND_NUMBER = `${COMPANY.legalName} (${COMPANY.registrationNumber})`

/** Approved registration wording, one entry per place it appears. */
export const COMPANY_COPY = {
  footer: (year: number) =>
    `© ${year} ${COMPANY.legalName}. All rights reserved. ${COMPANY.brandName} is a brand of ${COMPANY.legalName}, a company registered in Nigeria (${COMPANY.registrationNumber}).`,
  about: `${COMPANY.brandName} is based in Abuja, Nigeria, and works with Shopify and ecommerce brands. We’re a registered company, ${NAME_AND_NUMBER}. Your agreement and invoice come from the company, and you’ll know who is working on your store.`,
  panel: {
    label: 'Registered company',
    heading: 'A company you can look up',
    text: `${COMPANY.legalName} was registered with Nigeria’s Corporate Affairs Commission on ${COMPANY.incorporated}. ${COMPANY.registrationNumber}.`,
  },
  replyTime: 'We reply within 24 hours.',
  privacy: `${NAME_AND_NUMBER}, the company behind the ${COMPANY.brandName} brand, is responsible for the personal information you share with us. For privacy questions, write to`,
  terms: `These terms are between you and ${NAME_AND_NUMBER}, the company behind the ${COMPANY.brandName} brand (“Hbee”, “we”, “us”).`,
} as const
