// src/lib/content-publishing/alert-email.ts
//
// SERVER-ONLY. Sends one publishing alert through the site's existing email system (layout, sender, Resend, email log).
// The message names the problem and links to the dashboard. It carries no article text, ids of people or configuration.

import { deliver, emailFrom, emailReplyTo, renderEmail, supportEmail, type EmailBlock } from '@/lib/emails/layout'
import { getResend } from '@/lib/emails/resend-client'
import type { AlertOutcome, AlertToSend } from './worker'

/** What the owner should do, per kind of alert. */
export const ALERT_ADVICE: Record<string, string> = {
  buffer_warning: 'Approve and schedule more articles to keep the calendar covered.',
  buffer_critical: 'Only a few scheduled days remain. Approve and schedule more articles soon.',
  buffer_empty: 'Nothing approved is waiting. The next days have no article.',
  publication_failed: 'The article was not published. Open it to see the reason, then retry it or choose a new date.',
  worker_repeated_failure: 'The publishing worker is failing repeatedly. Open the dashboard for details.',
  verification_failed: 'The article may be live, but the public page could not be confirmed. Open the page yourself, then retry the check or confirm it.',
  slug_conflict: 'Another post already uses this web address. Change the slug, then approve and schedule the article again.',
  media_integrity: 'An image no longer matches what was approved. Upload it again, then approve the article again.',
  rls_gate_failed: 'Publishing was paused because unpublished posts may not be fully private. Do not resume until this is checked.',
  schedule_delay: 'The article is published, but later than planned. No action is needed.',
  stale_schedule: 'The publishing time was missed by too long, so the article was held back. Choose a new date.',
  worker_silent: 'The publishing schedule stopped running for a while. Check that it is still switched on.',
  integrity_failure: 'A safety check failed, so nothing was published. Open the dashboard for details.',
}

export async function sendContentAlert(alert: AlertToSend, recipients: string[]): Promise<AlertOutcome> {
  const level = alert.severity === 'critical' ? 'Action needed' : alert.severity === 'warning' ? 'Warning' : 'For information'
  const subject = `${level}: ${alert.title}`.slice(0, 180)
  const blocks: EmailBlock[] = [
    { type: 'paragraph', text: ALERT_ADVICE[alert.kind] ?? 'Open the publishing dashboard for details.' },
    { type: 'facts', rows: [{ label: 'Level', value: level }, { label: 'Times seen', value: String(alert.occurrences) }] },
  ]
  const result = await deliver('content-alert', async () => {
    const { html, text } = renderEmail({
      preheader: alert.title, eyebrow: 'Blog publishing', heading: alert.title, blocks,
      cta: { label: alert.itemId ? 'Open the article' : 'Open the dashboard', url: alert.itemId ? `/admin/content/${alert.itemId}` : '/admin/content' },
      reason: 'You are receiving this because you are listed as a publishing alert recipient for Hbee Digitals.',
      supportEmail: supportEmail(),
    })
    return getResend().emails.send(
      { from: emailFrom(), ...emailReplyTo(), to: recipients, subject, html, text },
      { idempotencyKey: `content-alert:${alert.id}:${alert.sequence}` },
    )
  }, { templateSlug: 'content-alert', recipientEmail: recipients.join(', '), recipientName: 'Publishing alerts', subject })
  return result.ok ? 'sent' : result.outcome === 'configuration' ? 'not_configured' : 'failed'
}
