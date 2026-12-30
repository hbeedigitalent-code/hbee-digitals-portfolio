// src/lib/emails/growth-programme-application.ts
//
// The two emails sent after a 2027 Store Growth Programme application is SAVED (POST /api/growth-programme-application): the
// applicant's confirmation and the team's notification. Approved wording, existing Hbee layouts and delivery wrapper.
// Best effort: deliver() never throws, and the route does not depend on the outcome. The layouts escape every value.

import { defangLinks } from '@/lib/emails/admin-contact-notification'
import { renderHbeeEmail } from '@/lib/emails/hbee-email'
import { configuredReplyTo, deliver, emailFrom, renderEmail, supportEmail, type EmailSendResult } from '@/lib/emails/layout'
import { getResend } from '@/lib/emails/resend-client'
import { answerSections, firstName, watchFor, type ValidatedApplication } from '@/lib/growth-programme/application'
import { COMPANY } from '@/lib/site/company'

const CONFIRMATION = 'growth-programme-confirmation'
const NOTIFICATION = 'growth-programme-notification'

export const COMPANY_SIGN_OFF = `${COMPANY.brandName}, a brand of ${COMPANY.legalName} (${COMPANY.registrationNumber}, Nigeria)`

/** The confirmation invites a reply, so it always carries a real reply-to: the configured one, or the published contact address. */
function confirmationReplyTo() {
  return configuredReplyTo() ?? { header: COMPANY.email, address: COMPANY.email }
}

export function renderProgrammeConfirmation(a: ValidatedApplication) {
  const subject = `We’ve received your application for ${a.storeName}`
  return {
    subject,
    ...renderHbeeEmail({
      preheader: 'Our team is reviewing your answers. We’ll reply within 24 hours.',
      heading: 'Application received',
      blocks: [
        {
          type: 'paragraph',
          // The address is unverified, so a web address typed as a name must not arrive as a live link.
          text:
            `Hi ${defangLinks(firstName(a.name))}, we’ve received your application to the 2027 Store Growth Programme for ${a.storeName}. ` +
            'Our team is reviewing your answers, and we’ll reply within 24 hours to tell you what happens next.',
        },
        {
          type: 'paragraph',
          text: 'Choosing the stores and preparing an audit can take longer than that, and we’ll keep you posted. This isn’t an acceptance yet, and there’s nothing to pay.',
        },
        {
          type: 'paragraph',
          text:
            'If you’re chosen, you’ll get your professional store audit and an invitation to book a discussion. ' +
            `Please keep an eye on your ${watchFor(a.answers.contact_method)}.`,
        },
        { type: 'paragraph', text: 'If you want to add something, reply to this email.' },
      ],
      signoff: { name: COMPANY_SIGN_OFF },
      reason: 'You’re receiving this because you applied to the 2027 Store Growth Programme.',
      supportEmail: confirmationReplyTo().address,
      repliesMonitored: true,
    }),
  }
}

export function renderProgrammeNotification(a: ValidatedApplication) {
  const subject = `New programme application: ${a.storeName}`
  return {
    subject,
    ...renderEmail({
      preheader: 'Reply within 24 hours',
      heading: subject,
      blocks: [
        {
          type: 'facts',
          rows: [
            { label: 'Name', value: defangLinks(a.name) },
            { label: 'Store link', value: a.store },
            { label: 'Email', value: a.email },
            { label: 'Phone or WhatsApp', value: a.phone ?? 'Not given' },
            { label: 'Best way to reach them', value: a.answers.contact_method },
          ],
        },
        // Every answer, in the same groups as the Admin inbox.
        ...(answerSections(a.answers) ?? []).flatMap((section) => [
          { type: 'heading' as const, text: section.title },
          { type: 'facts' as const, rows: section.rows.map((row) => ({ label: row.label, value: defangLinks(row.value) })) },
        ]),
        { type: 'paragraph', text: 'Reply within 24 hours' },
      ],
      reason: 'You are receiving this because a store applied to the 2027 Store Growth Programme. Replying to this email writes to the applicant.',
      supportEmail: supportEmail(),
      // Replies go to the applicant, so the footer must not offer them as a way to reach Hbee.
      repliesMonitored: false,
    }),
  }
}

export async function sendProgrammeConfirmation(a: ValidatedApplication, idempotencyKey: string | null): Promise<EmailSendResult> {
  return deliver(
    CONFIRMATION,
    async () => {
      const { subject, html, text } = renderProgrammeConfirmation(a)
      return getResend().emails.send(
        { from: emailFrom(), replyTo: confirmationReplyTo().header, to: a.email, subject, html, text },
        idempotencyKey ? { idempotencyKey: `${CONFIRMATION}:${idempotencyKey}` } : undefined,
      )
    },
    { templateSlug: CONFIRMATION, recipientEmail: a.email, recipientName: a.name, subject: `We’ve received your application for ${a.storeName}` },
  )
}

export async function sendProgrammeNotification(a: ValidatedApplication, submissionId: string | null): Promise<EmailSendResult> {
  const to = process.env.ADMIN_NOTIFICATION_EMAIL || 'hello@hbeedigitals.com'
  return deliver(
    NOTIFICATION,
    async () => {
      const { subject, html, text } = renderProgrammeNotification(a)
      return getResend().emails.send(
        { from: emailFrom(), replyTo: a.email, to, subject, html, text },
        submissionId ? { idempotencyKey: `${NOTIFICATION}:${submissionId}` } : undefined,
      )
    },
    { templateSlug: NOTIFICATION, recipientEmail: to, subject: `New programme application: ${a.storeName}`, relatedInquiryId: submissionId },
  )
}
