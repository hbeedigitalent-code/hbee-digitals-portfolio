/**
 * Campaign attribution values: the one rule for what may leave this site or be stored with a booking. Pure module.
 *
 * A campaign label is a short name such as `linkedin` or `bfcm_readiness_2026`. Anything that looks like it could carry
 * personal or secret material (an address, a link, a phone number, an identifier or token) is dropped, not trimmed.
 * No filter can recognise a person's name typed into a campaign label: keep names out of campaign links.
 */

export const CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const
export type CampaignKey = (typeof CAMPAIGN_KEYS)[number]

export const CAMPAIGN_LABEL_MAX = 80

const ALLOWED = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/
const UUID_LIKE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export function campaignLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const label = value.trim()
  if (!label || label.length > CAMPAIGN_LABEL_MAX || !ALLOWED.test(label)) return null
  // Nine or more digits in a row once separators are ignored: telephone and account numbers.
  if (/\d{9,}/.test(label.replace(/[ ._-]/g, ''))) return null
  if (UUID_LIKE.test(label)) return null
  // A long unbroken run, or a long one mixing letters and digits, is an identifier or token rather than a name.
  if (label.split(/[ ._-]/).some((part) => part.length >= 40 || (part.length >= 20 && /\d/.test(part) && /[A-Za-z]/.test(part)))) return null
  return label
}
