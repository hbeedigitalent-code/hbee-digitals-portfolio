// src/lib/emails/growth-support-application-acknowledgement.ts
//
// The applicant acknowledgement for the Growth Support Initiative
// (POST /api/growth-support-application). Same Hbee email system and delivery
// wrapper as the other acknowledgements. It confirms receipt only: no promise of
// selection, consultation, proposal, response time, price or result. The body is
// fixed text with NOTHING the applicant typed in it, because the address it goes
// to is unverified. Best-effort: deliver() never throws and the route does not
// depend on the outcome.

import { getResend } from '@/lib/emails/resend-client'
import { configuredReplyTo, deliver, emailFrom, supportEmail, type EmailSendResult } from '@/lib/emails/layout'
import { renderHbeeEmail, type HbeeEmailBlock, type HbeeEmailOptions } from '@/lib/emails/hbee-email'

export const GROWTH_SUPPORT_ACK_SUBJECT = 'Your Growth Support application is in — Hbee Digitals'

export interface GrowthSupportAcknowledgementData {
  email: string
  /** De-duplication only — never rendered. */
  idempotencyKey?: string | null
}

export function buildGrowthSupportAcknowledgementEmail(): HbeeEmailOptions & { subject: string } {
  const replyTo = configuredReplyTo()

  const blocks: HbeeEmailBlock[] = [
    { type: 'paragraph', text: 'Your application has been received.' },
    {
      type: 'paragraph',
      text:
        'Our team will review the information you provided to determine whether your business and priorities may be a ' +
        'suitable fit for the initiative.',
    },
    {
      type: 'paragraph',
      text:
        'If there appears to be a suitable opportunity and capacity is available, we may contact you to discuss ' +
        'potential next steps.',
    },
    {
      type: 'paragraph',
      text:
        'Where we decide to proceed, we’ll outline the proposed scope, deliverables, investment and timeline for your ' +
        'consideration.',
    },
    { type: 'paragraph', text: 'Submitting an application does not guarantee selection, a consultation or a project proposal.' },
    {
      type: 'paragraph',
      text:
        'Submitting an application does not purchase a project or authorize implementation. Any paid work, including ' +
        'advisory work, has its scope and terms communicated before you commit.',
    },
  ]

  return {
    subject: GROWTH_SUPPORT_ACK_SUBJECT,
    preheader: 'Your application has been received.',
    status: { tone: 'received', label: 'Application received' },
    heading: 'Your application is in.',
    blocks,
    signoff: { name: 'The Hbee Digitals Team' },
    reason: 'You’re receiving this because you applied to the Hbee Digitals Growth Support Initiative.',
    supportEmail: replyTo?.address ?? supportEmail(),
    repliesMonitored: replyTo !== null,
  }
}

export function renderGrowthSupportAcknowledgementEmail() {
  const { subject, ...options } = buildGrowthSupportAcknowledgementEmail()
  return { subject, ...renderHbeeEmail(options) }
}

export async function sendGrowthSupportAcknowledgementEmail(
  data: GrowthSupportAcknowledgementData,
): Promise<EmailSendResult> {
  return deliver(
    'growth-support-application-acknowledgement',
    async () => {
      const { html, text } = renderGrowthSupportAcknowledgementEmail()
      const replyTo = configuredReplyTo()
      return getResend().emails.send(
        { from: emailFrom(), ...(replyTo ? { replyTo: replyTo.header } : {}), to: data.email, subject: GROWTH_SUPPORT_ACK_SUBJECT, html, text },
        data.idempotencyKey ? { idempotencyKey: `growth-support-ack:${data.idempotencyKey}` } : undefined,
      )
    },
    {
      templateSlug: 'growth-support-application-acknowledgement',
      recipientEmail: data.email,
      recipientName: null,
      subject: GROWTH_SUPPORT_ACK_SUBJECT,
    },
  )
}
