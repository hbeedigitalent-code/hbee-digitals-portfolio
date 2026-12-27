/**
 * The package each article leads to: once in the middle and once at the end (owner approved, guide chapter 8).
 *
 * Links only. The stored article is never changed: the middle link is added to the already sanitized HTML when the page renders.
 * Names, limits and prices come from lib/pricing/packages.ts. Relative imports only: offline tests load it.
 */
import { PACKAGES, getPackage, packagePath, standardPrice, type PackageSlug, type PricingPackage } from '../pricing/packages'
import { insightCapabilitiesFor } from './insight-capabilities'

/** Articles that lead somewhere other than their capability's own package. */
const ARTICLE_PACKAGES: Readonly<Record<string, PackageSlug>> = {
  'how-to-work-out-break-even-roas': 'store-fix-plan',
}

/** The article's own entry, else the package of its main capability, else the plan that finds what to fix first. */
export function insightPackage(slug: string): PricingPackage {
  if (Object.prototype.hasOwnProperty.call(ARTICLE_PACKAGES, slug)) return getPackage(ARTICLE_PACKAGES[slug])
  const [capability] = insightCapabilitiesFor(slug)
  return PACKAGES.find((pkg) => pkg.services[0] === capability) ?? PACKAGES.find((pkg) => pkg.services.includes(capability)) ?? getPackage('store-fix-plan')
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** One line of facts, e.g. "Up to 8 fixes on the current theme. $990." */
export const packageFacts = (pkg: PricingPackage) => `${pkg.limit}. ${standardPrice(pkg)}.`

/**
 * Puts the package link before the H2 nearest the middle of the article, so it never splits a list, quote or paragraph.
 * An article with fewer than three sections is returned unchanged: its closing block carries the link.
 */
export function withPackageLink(html: string, pkg: PricingPackage, className: string): string {
  const starts = [...html.matchAll(/<h2\b/gi)].map((match) => match.index as number).slice(1)
  if (starts.length < 2) return html
  const middle = html.length / 2
  const at = starts.reduce((best, start) => (Math.abs(start - middle) < Math.abs(best - middle) ? start : best))
  const link = `<p class="${escapeHtml(className)}" data-package-link="middle"><a href="${packagePath(pkg.slug)}">${escapeHtml(pkg.name)}</a> ${escapeHtml(`${pkg.problem}? ${packageFacts(pkg)}`)}</p>`
  return html.slice(0, at) + link + html.slice(at)
}
