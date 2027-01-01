/**
 * Browser-side helpers for the article editor: form <-> article package, safe HTML snippets and cleaning of pasted text.
 * Pure functions, no network and no credentials. The DATABASE is the authority on what is valid; nothing here is a
 * security control. It exists so the editor produces markup the database accepts and the owner sees problems early.
 */

export type MediaRole = 'featured' | 'inline' | 'og' | 'social'
export interface PackageMedia { key: string; role: MediaRole; sha256: string; bytes: number; mime: string; width: number; height: number; alt?: string; decorative?: boolean }

export interface ArticleForm {
  title: string; slug: string; excerpt: string; author: string; tags: string; readTime: string; html: string
  seoTitle: string; seoDescription: string; focusKeyword: string; ogTitle: string; ogDescription: string
  validFrom: string; validUntil: string; aiAssisted: boolean
}

export const EMPTY_FORM: ArticleForm = {
  title: '', slug: '', excerpt: '', author: 'Habeeb Ismaila', tags: '', readTime: '', html: '',
  seoTitle: '', seoDescription: '', focusKeyword: '', ogTitle: '', ogDescription: '', validFrom: '', validUntil: '', aiAssisted: false,
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const one = (v: string) => v.replace(/\s+/g, ' ').trim()

export function slugify(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120).replace(/-+$/g, '')
}

export const wordsIn = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').split(/\s+/).filter(Boolean).length
export const estimatedMinutes = (html: string) => Math.min(120, Math.max(1, Math.round(wordsIn(html) / 200)))

export function formFromPackage(pkg: any): ArticleForm {
  const a = pkg?.article ?? {}, s = pkg?.seo ?? {}, v = pkg?.validity ?? {}
  if (!pkg || Object.keys(pkg).length === 0) return { ...EMPTY_FORM }
  return {
    title: str(a.title), slug: str(a.slug), excerpt: str(a.excerpt), author: str(a.author), tags: Array.isArray(a.tags) ? a.tags.join(', ') : '',
    readTime: a.read_time_minutes ? String(a.read_time_minutes) : '', html: str(a.content_html),
    seoTitle: str(s.seo_title), seoDescription: str(s.seo_description), focusKeyword: str(s.focus_keyword), ogTitle: str(s.og_title), ogDescription: str(s.og_description),
    validFrom: str(v.valid_from), validUntil: str(v.valid_until), aiAssisted: pkg?.editorial?.ai_assisted === true,
  }
}

const nfc = (v: unknown): any =>
  typeof v === 'string' ? v.normalize('NFC') : Array.isArray(v) ? v.map(nfc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nfc(x)])) : v

/** Parts of an existing package this editor does not show (research, social posts, canonical address…) are kept as they are. */
export function buildPackage(form: ArticleForm, media: PackageMedia[], previous: any): Record<string, unknown> {
  const keep = previous && typeof previous === 'object' ? previous : {}
  const optional = (key: string, value: string) => (one(value) ? { [key]: one(value) } : {})
  const { og_title: _t, og_description: _d, ...seoKept } = keep.seo ?? {}
  void _t; void _d
  const pkg: Record<string, unknown> = {
    ...keep,
    schema: 'hbee.content.package/1',
    article: {
      title: one(form.title), slug: form.slug.trim(), excerpt: one(form.excerpt), author: one(form.author), content_html: form.html.trim(),
      read_time_minutes: /^\d{1,3}$/.test(form.readTime.trim()) ? Number(form.readTime) : estimatedMinutes(form.html),
      tags: [...new Set(form.tags.split(',').map(one).filter(Boolean))],
    },
    seo: {
      ...seoKept, seo_title: one(form.seoTitle) || one(form.title).slice(0, 120), seo_description: one(form.seoDescription) || one(form.excerpt).slice(0, 320), focus_keyword: one(form.focusKeyword),
      ...optional('og_title', form.ogTitle), ...optional('og_description', form.ogDescription),
    },
    media: media.map(({ key, role, sha256, bytes, mime, width, height, alt, decorative }) => ({ key, role, sha256, bytes, mime, width, height, ...(decorative ? { decorative: true } : { alt: one(alt ?? '') }) })),
    editorial: { ...(keep.editorial ?? {}), ai_assisted: form.aiAssisted },
  }
  if (form.validFrom || form.validUntil) pkg.validity = { ...(form.validFrom ? { valid_from: form.validFrom } : {}), ...(form.validUntil ? { valid_until: form.validUntil } : {}) }
  else delete pkg.validity
  return nfc(pkg)
}

/** What is still missing, in plain words. Shown while writing; the database makes the final decision when saving. */
export function problemsWith(form: ArticleForm, media: PackageMedia[]): string[] {
  const out: string[] = [], n = (s: string) => one(s).length
  if (n(form.title) < 1) out.push('Add a title.'); else if (n(form.title) > 200) out.push('Shorten the title to 200 characters.')
  if (!/^[a-z0-9_]+(-[a-z0-9_]+)*$/.test(form.slug.trim())) out.push('Use a web address with lowercase letters, numbers and single hyphens.')
  if (n(form.excerpt) < 20 || n(form.excerpt) > 400) out.push('Write a summary of 20 to 400 characters.')
  if (form.html.trim().length < 200) out.push('Write the article (at least a few sentences).')
  if (!one(form.author)) out.push('Add the author.')
  if (!one(form.focusKeyword)) out.push('Add a focus keyword.')
  if ([form.title, form.excerpt, form.author, form.tags, form.seoTitle, form.seoDescription, form.focusKeyword, form.ogTitle, form.ogDescription].some((v) => /[<>]/.test(v))) out.push('Remove < and > from the text fields.')
  if (/<h1\b/i.test(form.html)) out.push('Use H2 and H3 headings in the article. The title is already the main heading.')
  for (const m of media) {
    if (!m.decorative && !one(m.alt ?? '')) out.push(`Describe the image “${m.key}”, or mark it as decorative.`)
    if (m.role === 'inline' && !form.html.includes(`{{media:${m.key}}}`)) out.push(`Insert the image “${m.key}” into the article, or remove it.`)
  }
  for (const [, key] of form.html.matchAll(/\{\{media:([a-z0-9_-]{1,40})\}\}/g)) if (!media.some((m) => m.key === key)) out.push(`The article uses an image that was removed: “${key}”.`)
  return [...new Set(out)]
}

/** Safe inside text and double-quoted attributes. Quotes and backticks are encoded because the database refuses them inside tags. */
export const escapeText = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;')

/** An address the database will accept in a link, or null. */
export function safeLink(raw: string): string | null {
  const v = raw.trim()
  if (!/^(https?:\/\/[^\s<>"'\\]+|mailto:[^\s<>"'\\]+|tel:[^\s<>"'\\]+|#[A-Za-z0-9_-]+|\/[^/\s<>"'\\][^\s<>"'\\]*)$/i.test(v)) return null
  return v.replace(/&amp;/g, '&').replace(/&/g, '&amp;')
}

export function imageFigure(m: PackageMedia, caption: string): string {
  const alt = m.decorative ? '' : escapeText(one(m.alt ?? ''))
  return `<figure>\n  <img src="{{media:${m.key}}}" alt="${alt}" width="${m.width}" height="${m.height}" loading="lazy">\n${one(caption) ? `  <figcaption>${escapeText(one(caption))}</figcaption>\n` : ''}</figure>`
}

/** Removes an inline image, with its figure, from the article. */
export function removeImage(html: string, key: string): string {
  const token = `\\{\\{media:${key}\\}\\}`
  return html.replace(new RegExp(`<figure\\b[^>]*>(?:(?!</figure>)[\\s\\S])*?${token}(?:(?!</figure>)[\\s\\S])*?</figure>\\s*`, 'g'), '').replace(new RegExp(`<img\\b[^>]*${token}[^>]*>\\s*`, 'g'), '')
}

/** Plain text -> paragraphs (blank line = new paragraph, "- " lines = list). */
export function paragraphsFromText(text: string): string {
  return text.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((block) => {
    const lines = block.split('\n').map((l) => l.trim())
    if (lines.every((l) => /^[-*•]\s+/.test(l))) return `<ul>\n${lines.map((l) => `  <li>${escapeText(l.replace(/^[-*•]\s+/, ''))}</li>`).join('\n')}\n</ul>`
    return `<p>${lines.map(escapeText).join('<br>')}</p>`
  }).join('\n\n')
}

type NodeLike = { nodeType: number; nodeName: string; textContent: string | null; childNodes: ArrayLike<NodeLike>; getAttribute?: (n: string) => string | null }
const BLOCK: Record<string, string> = { H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h4', H5: 'h4', H6: 'h4', P: 'p', BLOCKQUOTE: 'blockquote', PRE: 'pre' }
const SKIP = new Set(['SCRIPT', 'STYLE', 'HEAD', 'META', 'LINK', 'TITLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IMG'])
const weight = (n: NodeLike) => n.getAttribute?.('style') ?? ''

/**
 * Turns content copied from Google Docs, Word or a web page into plain article HTML. Rebuilds the markup from a short list
 * of tags instead of filtering it, so styles, classes, comments and scripts cannot come through. Images are left out:
 * they must be uploaded so they can be checked.
 */
export function cleanPasted(body: NodeLike): string {
  const inline = (n: NodeLike): string => {
    if (n.nodeType === 3) return escapeText((n.textContent ?? '').replace(/\s+/g, ' ')).replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    if (n.nodeType !== 1 || SKIP.has(n.nodeName.toUpperCase())) return ''
    const inner = Array.from(n.childNodes).map(inline).join(''), name = n.nodeName.toUpperCase()
    if (name === 'BR') return '<br>'
    if (!inner.trim()) return inner
    if (name === 'A') { const href = safeLink(n.getAttribute?.('href') ?? ''); return href ? `<a href="${href}">${inner}</a>` : inner }
    if (name === 'STRONG' || (name === 'B' && !/font-weight:\s*normal/i.test(weight(n))) || (name === 'SPAN' && /font-weight:\s*(bold|[6-9]00)/i.test(weight(n)))) return `<strong>${inner}</strong>`
    if (name === 'EM' || name === 'I' || (name === 'SPAN' && /font-style:\s*italic/i.test(weight(n)))) return `<em>${inner}</em>`
    if (name === 'CODE') return `<code>${inner}</code>`
    return inner
  }
  const isBlock = (n: NodeLike) => n.nodeType === 1 && /^(H[1-6]|P|DIV|SECTION|ARTICLE|MAIN|UL|OL|LI|TABLE|THEAD|TBODY|TR|BLOCKQUOTE|PRE|HR|FIGURE|HEADER|FOOTER)$/.test(n.nodeName.toUpperCase())
  const hasBlock = (n: NodeLike): boolean => Array.from(n.childNodes).some((c) => isBlock(c) || hasBlock(c))
  const list = (n: NodeLike, tag: string): string => `<${tag}>\n${Array.from(n.childNodes).filter((c) => c.nodeName.toUpperCase() === 'LI').map((li) => `  <li>${inline(li).trim()}</li>`).join('\n')}\n</${tag}>`
  const rows = (n: NodeLike): NodeLike[] => Array.from(n.childNodes).flatMap((c) => (c.nodeName.toUpperCase() === 'TR' ? [c] : rows(c)))
  const walk = (n: NodeLike): string[] => {
    const out: string[] = []; let run = ''
    const flush = () => { if (run.trim()) out.push(`<p>${run.trim()}</p>`); run = '' }
    for (const c of Array.from(n.childNodes)) {
      const name = c.nodeName.toUpperCase()
      if (c.nodeType === 1 && SKIP.has(name)) continue
      if (!isBlock(c) && !hasBlock(c)) { run += inline(c); continue }
      flush()
      if (name === 'UL' || name === 'OL') out.push(list(c, name.toLowerCase()))
      else if (name === 'HR') out.push('<hr>')
      else if (name === 'TABLE') out.push(`<table>\n${rows(c).map((r) => `  <tr>${Array.from(r.childNodes).filter((x) => /^T[DH]$/i.test(x.nodeName)).map((x) => `<${x.nodeName.toLowerCase()}>${inline(x).trim()}</${x.nodeName.toLowerCase()}>`).join('')}</tr>`).join('\n')}\n</table>`)
      else if (BLOCK[name] && !hasBlock(c)) { const inner = inline(c).trim(); if (inner && inner !== '<br>') out.push(`<${BLOCK[name]}>${inner}</${BLOCK[name]}>`) }
      else out.push(...walk(c))
    }
    flush(); return out
  }
  return walk(body).join('\n\n')
}

/** Friendly names for the database states. */
export const STATE_LABEL: Record<string, string> = {
  draft: 'Draft', awaiting_schedule: 'Approved, needs a date', scheduled: 'Scheduled', handoff_processing: 'Publishing now', handed_off: 'Published, being checked',
  verify_processing: 'Checking the live page', verified: 'Live', failed_handoff: 'Publishing failed, will retry', failed_verification: 'Live page not confirmed, will re-check',
  verify_dead: 'Needs you: live page not confirmed', dead: 'Needs you: not published', cancelled: 'Cancelled', archived: 'Archived',
}
export const EDITABLE = ['draft', 'awaiting_schedule', 'scheduled', 'failed_handoff', 'dead', 'cancelled']
