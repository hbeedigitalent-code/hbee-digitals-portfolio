import type { Metadata } from 'next'

import { LegalDocument } from '@/components/site/legal/LegalDocument'
import { COMPANY, COMPANY_COPY } from '@/lib/site/company'
import { pageMetadata } from '@/lib/site/seo'
import { pageCard } from '@/lib/site/page-cards'

const DESCRIPTION =
  "How Hbee Digitals collects, uses and protects personal information when you use its website, contact forms and call-booking tools."

export const metadata: Metadata = pageMetadata({
  absoluteTitle: "Privacy Policy | Hbee Digitals",
  description: DESCRIPTION,
  path: '/privacy',
  socialImage: pageCard('privacy'),
})

const sections = [
  {
    title: 'Information We Collect',
    body: 'We may collect your name, email address, phone number, company name, project details, and any information you submit through our contact forms or communication channels.',
  },
  {
    title: 'How We Use Your Information',
    body: 'We use your information to respond to inquiries, provide services, improve our website, manage client communication, send updates, and maintain business records.',
  },
  {
    title: 'Consultation Booking',
    body: 'When you book a discovery call, scheduling is provided by Calendly. Calendly collects the details you enter, such as your name, email address, time zone, and answers to the booking questions, and handles them under its own privacy notice. We receive a copy of those details so that we can prepare for, hold, and follow up on the call. Calls are held on Google Meet and invitations are managed through Google Calendar, so Google processes the details needed to provide those services.',
  },
  {
    title: 'Our Consultation Records',
    body: 'We keep a record of your booking in our own business systems, including the call time, whether it was moved or canceled, any reason given, and our team’s notes about the consultation and follow-up. Access is limited to authorized Hbee Digitals administrators, and our team is notified of bookings by email. If you reached our booking page through a campaign link, the campaign labels in that link may be passed to Calendly and kept with your booking.',
  },
  {
    title: 'How Long We Keep Consultation Records',
    body: 'We keep ordinary consultation records in our booking system for 12 months after the scheduled call date. After that, they are deleted automatically, together with the related notifications to our team. We keep a record longer only for a documented reason, such as an ongoing client relationship, a dispute, or a legal obligation, and we review that reason at least once a year. Calendly, Google, and our email providers keep their own copies under their own policies. You can ask us to delete your booking information sooner, and we will also remove the copies we are able to remove from our scheduling account, calendar, and email.',
  },
  {
    title: 'Newsletter & Communication',
    body: 'If you subscribe to our newsletter, we may send you helpful updates, insights, and service-related content. You may unsubscribe at any time.',
  },
  {
    title: 'Cookies & Analytics',
    body: 'We may use cookies and analytics tools to understand website performance, improve user experience, and measure traffic behavior.',
  },
  {
    title: 'Data Protection',
    body: 'We take reasonable steps to protect your information from unauthorized access, loss, misuse, or disclosure.',
  },
  {
    title: 'Third-Party Services',
    body: 'We may use trusted third-party platforms such as Supabase, Vercel, Resend, Calendly, Google (Calendar and Meet), analytics tools, and payment or communication providers to operate our services.',
  },
  {
    title: 'Your Rights',
    body: 'You may request access, correction, or deletion of your personal information by contacting us directly.',
  },
]

export default function PrivacyPage() {
  return (
    <LegalDocument
      path="/privacy"
      description={DESCRIPTION}
      title="Privacy Policy"
      intro="This policy explains how Hbee Digitals collects, uses, and protects information shared with us."
      notice={
        <>
          {COMPANY_COPY.privacy}{' '}
          <a href={`mailto:${COMPANY.email}`} className="font-semibold text-hb-link underline underline-offset-4">
            {COMPANY.email}
          </a>
          .
        </>
      }
      sections={sections}
      closing={{ title: "Contact Us", body: "For privacy questions, contact us through our contact page.", href: "/contact", cta: "Contact Hbee Digitals" }}
    />
  )
}
