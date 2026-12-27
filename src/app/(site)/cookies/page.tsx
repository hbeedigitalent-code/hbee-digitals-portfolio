import type { Metadata } from 'next'

import { LegalDocument } from '@/components/site/legal/LegalDocument'
import { pageMetadata } from '@/lib/site/seo'
import { pageCard } from '@/lib/site/page-cards'

const DESCRIPTION =
  "How the Hbee Digitals website uses cookies and similar technologies, including analytics, and how you can accept or decline them."

export const metadata: Metadata = pageMetadata({
  absoluteTitle: "Cookie Policy | Hbee Digitals",
  description: DESCRIPTION,
  path: '/cookies',
  socialImage: pageCard('cookies'),
})

const sections = [
  {
    title: 'What Are Cookies?',
    body: 'Cookies are small files stored on your device to help websites remember preferences, improve functionality, and understand visitor behavior.',
  },
  {
    title: 'How We Use Cookies',
    body: 'We may use cookies to improve website performance, understand traffic, personalize browsing, remember preferences, and improve user experience.',
  },
  {
    title: 'Analytics Cookies',
    body: 'Analytics cookies help us understand how visitors use our website, which pages are visited, and how we can improve the experience.',
  },
  {
    title: 'Functional Cookies',
    body: 'Functional cookies may remember your preferences, cookie choices, or settings that improve your browsing experience.',
  },
  {
    title: 'Booking Calendar',
    body: 'Our booking page can show a calendar provided by Calendly. Nothing is loaded from Calendly until you choose to show the available times or open the booking page on Calendly. Calendly may then set its own cookies and similar technologies, which it controls under its own policies. The choice you make in our cookie banner does not control Calendly’s cookies; use Calendly’s own cookie controls or your browser settings.',
  },
  {
    title: 'Managing Cookies',
    body: 'You can manage or disable cookies through your browser settings. Some parts of the website may not work as expected if cookies are disabled.',
  },
  {
    title: 'Updates to This Policy',
    body: 'We may update this Cookie Policy as our website, tools, or services change.',
  },
]

export default function CookiesPage() {
  return (
    <LegalDocument
      path="/cookies"
      description={DESCRIPTION}
      title="Cookie Policy"
      intro="This page explains how Hbee Digitals may use cookies and similar technologies."
      sections={sections}
      closing={{ title: "Your choice matters", body: "You can accept or decline cookies using the cookie banner when visiting the website.", href: "/privacy", cta: "View Privacy Policy" }}
    />
  )
}
