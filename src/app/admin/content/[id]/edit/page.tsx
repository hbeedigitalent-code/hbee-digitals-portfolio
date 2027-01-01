// src/app/admin/content/[id]/edit/page.tsx
//
// Article editor: writing, images, search details and saving. Nothing here approves or publishes. The database validates
// every save and refuses to overwrite a newer version (expected_rev).

'use client'

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import MediaPicker from '@/components/admin/media/MediaPicker'
import { Button, ErrorBox, Panel, PreviewFrame, fieldClass, getJson, itemUrl, sendJson, type ApiError } from '@/components/admin/content/ContentUi'
import { IMAGE_TYPES, fetchLibraryImage, stageImage } from '@/components/admin/content/stage-image'
import {
  EDITABLE, EMPTY_FORM, STATE_LABEL, buildPackage, cleanPasted, escapeText, estimatedMinutes, formFromPackage, imageFigure, paragraphsFromText,
  problemsWith, removeImage, safeLink, slugify, wordsIn, type ArticleForm, type MediaRole, type PackageMedia,
} from '@/lib/admin/content-package'

const ROLE_LABEL: Record<MediaRole, string> = { featured: 'Main image', inline: 'In the article', og: 'Link preview image', social: 'Social media image (stays private)' }

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  )
}

export default function ArticleEditorPage() {
  const params = useParams<{ id: string }>()
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id
  const [item, setItem] = useState<any>(null), [loadError, setLoadError] = useState<ApiError | null>(null)
  const [form, setForm] = useState<ArticleForm>({ ...EMPTY_FORM }), [media, setMedia] = useState<PackageMedia[]>([])
  const [rev, setRev] = useState(1), [dirty, setDirty] = useState(false), [slugTouched, setSlugTouched] = useState(false)
  const [busy, setBusy] = useState(''), [error, setError] = useState<{ title: string; error: ApiError } | null>(null), [note, setNote] = useState('')
  const [withdraw, setWithdraw] = useState(false), [preview, setPreview] = useState(''), [role, setRole] = useState<MediaRole>('featured'), [library, setLibrary] = useState(false)
  const box = useRef<HTMLTextAreaElement | null>(null), edits = useRef(0)

  const load = useCallback(async () => {
    if (!id) return
    const r = await getJson(itemUrl(id))
    if (!r.ok) { setLoadError(r.error); return }
    const pkg = r.data.item.package ?? {}
    setItem(r.data.item); setRev(r.data.item.package_rev); setForm(formFromPackage(pkg)); setMedia(Array.isArray(pkg.media) ? pkg.media : [])
    setSlugTouched(!!pkg.article?.slug); setDirty(false); setLoadError(null); setError(null); setWithdraw(false)
  }, [id])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const touch = () => { edits.current += 1; setDirty(true); setNote('') }
  const set = (key: keyof ArticleForm, value: string | boolean) => { touch(); setForm((f) => ({ ...f, [key]: value, ...(key === 'title' && !slugTouched ? { slug: slugify(String(value)) } : {}) })) }
  const text = (key: keyof ArticleForm, label: string, hint?: string, area = false) => {
    const common = { id: `f-${key}`, value: String(form[key]), disabled: locked, className: fieldClass, onChange: (e: { target: { value: string } }) => { if (key === 'slug') setSlugTouched(true); set(key, e.target.value) } }
    return <Field id={`f-${key}`} label={label} hint={hint}>{area ? <textarea rows={3} {...common} /> : <input type="text" {...common} />}</Field>
  }

  const locked = !item || !EDITABLE.includes(item.publish_state) || busy === 'save'
  const approved = item?.approval_status === 'approved'
  const problems = problemsWith(form, media)

  /** Replaces the selection in the article box and keeps the cursor where the owner would expect it. */
  function write(make: (selected: string) => string, block = false) {
    const el = box.current; if (!el || locked) return
    const { selectionStart: a, selectionEnd: b, value } = el
    let piece = make(value.slice(a, b)); if (!piece) return
    const before = value.slice(0, a), after = value.slice(b)
    if (block) piece = (before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '') + piece + (after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n')
    set('html', before + piece + after)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + piece.length, a + piece.length) })
  }
  const wrap = (tag: string, sample: string) => write((s) => `<${tag}>${s || sample}</${tag}>`)
  const blockOf = (tag: string, sample: string) => write((s) => `<${tag}>${s || sample}</${tag}>`, true)
  const list = (tag: string) => write((s) => `<${tag}>\n${(s || 'First point\nSecond point').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `  <li>${l}</li>`).join('\n')}\n</${tag}>`, true)
  function link() {
    const raw = window.prompt('Address to link to (for example https://example.com or /services)'); if (raw === null) return
    const href = safeLink(raw)
    if (!href) { setError({ title: 'Link not added', error: { httpStatus: 0, error: 'bad_link', message: 'Use a full web address, or a page on this site that starts with /.' } }); return }
    write((s) => `<a href="${href}">${s || escapeText(raw.trim())}</a>`)
  }
  function paste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData('text/html'), plain = e.clipboardData.getData('text/plain')
    if (/<\/?[a-z][^>]*>/i.test(plain)) return // the owner is pasting HTML source: leave it as typed
    const cleaned = html ? cleanPasted(new DOMParser().parseFromString(html, 'text/html').body as any) : plain.includes('\n\n') ? paragraphsFromText(plain) : ''
    if (!cleaned || !/<(p|h[2-4]|ul|ol|table|blockquote|pre)>/.test(cleaned) || (!plain.includes('\n') && plain.length < 200)) return
    e.preventDefault(); write(() => cleaned, true)
    setNote(/<img\b/i.test(html) ? 'Text added. Pictures are not copied: add them under Images.' : 'Text added and tidied.')
  }

  const nextKey = (r: MediaRole) => {
    if (r === 'featured' || r === 'og') return r
    let n = 1; while (media.some((m) => m.key === `${r}-${n}`)) n += 1
    return `${r}-${n}`
  }
  async function addImage(file: Blob, alt = '') {
    if (!id) return
    setBusy('image'); setError(null); setNote('')
    const r = await stageImage(id, file)
    setBusy('')
    if (!r.ok) { setError({ title: 'The image was not added', error: r.error }); return }
    const key = nextKey(role)
    touch(); setMedia((all) => [...all.filter((m) => m.key !== key), { key, role, ...r.image, alt }])
    setNote(`Image “${key}” uploaded and checked. ${role === 'inline' ? 'Describe it, then insert it in the article.' : 'Describe it below.'}`)
  }
  async function fromLibrary(asset: { public_url: string; alt_text: string }) {
    setLibrary(false); setBusy('image')
    const blob = await fetchLibraryImage(asset.public_url)
    if (!blob) { setBusy(''); setError({ title: 'The image was not added', error: { httpStatus: 0, error: 'library_unavailable', message: 'The Media Library picture could not be read.' } }); return }
    await addImage(blob, asset.alt_text)
  }
  const patch = (key: string, change: Partial<PackageMedia>) => { touch(); setMedia((all) => all.map((m) => (m.key === key ? { ...m, ...change } : m))) }
  function drop(key: string) { touch(); setMedia((all) => all.filter((m) => m.key !== key)); setForm((f) => ({ ...f, html: removeImage(f.html, key) })) }
  function insertImage(m: PackageMedia) {
    if (!m.decorative && !(m.alt ?? '').trim()) { setError({ title: 'Image not inserted', error: { httpStatus: 0, error: 'alt_required', message: 'Describe the image first, or mark it as decorative.' } }); return }
    setError(null); write(() => imageFigure(m, window.prompt('Caption (optional)') ?? ''), true)
  }

  async function save() {
    if (!id || !item) return
    const at = edits.current
    setBusy('save'); setError(null); setNote('')
    const r = await sendJson('PUT', itemUrl(id, '/package'), { package: buildPackage(form, media, item.package), expected_rev: rev, ...(approved && withdraw ? { ack_invalidation: true } : {}) })
    setBusy('')
    if (!r.ok) {
      const stale = r.error.error === 'stale_revision'
      setError({ title: stale ? 'This article was changed somewhere else' : 'Not saved', error: stale ? { ...r.error, message: 'Your text is still here. Copy anything you need, then reload the page to get the newer version.' } : r.error })
      return
    }
    const fresh = await getJson(itemUrl(id))
    if (fresh.ok) { setItem(fresh.data.item); setRev(fresh.data.item.package_rev) }
    if (edits.current === at) setDirty(false)
    setWithdraw(false); setNote('Saved.')
    const m = await getJson(itemUrl(id, '/media')); if (m.ok) setPreview(m.data.previewHtml ?? '')
  }

  if (loadError) return <ErrorBox title="This article could not be opened" error={loadError} />
  if (!item) return <p className="text-sm text-[var(--text-muted)]">Loading…</p>

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/content/${id}`} onClick={(e) => { if (dirty && !window.confirm('Leave without saving your changes?')) e.preventDefault() }} className="text-sm text-[var(--accent)] underline">← Back to the article</Link>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">{form.title || 'New article'}</h1>
        <p className="text-sm text-[var(--text-muted)]">{STATE_LABEL[item.publish_state] ?? item.publish_state} · version {rev} · <span data-testid="save-state">{dirty ? 'Unsaved changes' : 'All changes saved'}</span></p>
      </div>

      {!EDITABLE.includes(item.publish_state) && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">This article is already published or being published. Change a live article in Insights.</p>}

      <Panel title="Article">
        <div className="space-y-4">
          {text('title', 'Title')}
          <div className="grid gap-4 md:grid-cols-2">
            {text('slug', 'Web address', `hbeedigitals.com/insights/${form.slug || '…'}`)}
            {text('author', 'Author')}
          </div>
          {text('excerpt', 'Summary', `${form.excerpt.trim().length} of 400 characters (at least 20)`, true)}
          <div className="grid gap-4 md:grid-cols-2">
            {text('tags', 'Tags', 'Separate with commas')}
            {text('readTime', 'Reading time in minutes', `Leave empty to use ${estimatedMinutes(form.html)}`)}
          </div>
          <Field id="f-html" label="Article text" hint={`${wordsIn(form.html)} words. Paste from Google Docs or Word: headings, lists, links and tables are kept.`}>
            <div role="toolbar" aria-label="Formatting" className="mb-2 flex flex-wrap gap-2">
              <Button disabled={locked} onClick={() => blockOf('h2', 'Heading')}>Heading</Button>
              <Button disabled={locked} onClick={() => blockOf('h3', 'Subheading')}>Subheading</Button>
              <Button disabled={locked} onClick={() => blockOf('p', 'Paragraph text')}>Paragraph</Button>
              <Button disabled={locked} onClick={() => wrap('strong', 'bold text')}>Bold</Button>
              <Button disabled={locked} onClick={() => wrap('em', 'italic text')}>Italic</Button>
              <Button disabled={locked} onClick={link}>Link</Button>
              <Button disabled={locked} onClick={() => list('ul')}>Bullets</Button>
              <Button disabled={locked} onClick={() => list('ol')}>Numbers</Button>
              <Button disabled={locked} onClick={() => blockOf('blockquote', 'Quote')}>Quote</Button>
            </div>
            <textarea id="f-html" ref={box} rows={22} spellCheck value={form.html} disabled={locked} onPaste={paste} onChange={(e) => set('html', e.target.value)} className={fieldClass + ' font-mono'} />
          </Field>
        </div>
      </Panel>

      <Panel title="Images" hint="JPEG, PNG or WebP, up to 10 MB. Images stay private until the article is published.">
        <div className="flex flex-wrap items-end gap-3">
          <Field id="image-role" label="Use as">
            <select id="image-role" value={role} disabled={locked} onChange={(e) => setRole(e.target.value as MediaRole)} className={fieldClass}>
              {(Object.keys(ROLE_LABEL) as MediaRole[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </Field>
          <Field id="image-file" label="Upload an image">
            <input id="image-file" type="file" accept={IMAGE_TYPES.join(',')} disabled={locked || busy !== ''} className={fieldClass} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addImage(f) }} />
          </Field>
          <Button disabled={locked || busy !== ''} onClick={() => setLibrary(true)}>Choose from Media Library</Button>
        </div>
        {busy === 'image' && <p role="status" className="mt-3 text-sm">Uploading and checking the image…</p>}
        <ul className="mt-4 space-y-3">
          {media.map((m) => (
            <li key={m.key} className="rounded-lg border border-[var(--border)] p-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">{m.key} <span className="font-normal text-[var(--text-muted)]">{ROLE_LABEL[m.role]} · {m.width}×{m.height}</span></p>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="min-w-[14rem] flex-1">
                  <Field id={`alt-${m.key}`} label="Describe the image"><input id={`alt-${m.key}`} type="text" maxLength={300} value={m.alt ?? ''} disabled={locked || m.decorative} onChange={(e) => patch(m.key, { alt: e.target.value })} className={fieldClass} /></Field>
                </div>
                <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={m.decorative === true} disabled={locked} onChange={(e) => patch(m.key, { decorative: e.target.checked || undefined })} /> Decorative</label>
                {m.role === 'inline' && <Button disabled={locked} onClick={() => insertImage(m)}>Insert in article</Button>}
                <Button disabled={locked} tone="danger" onClick={() => drop(m.key)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Search and sharing">
        <div className="space-y-4">
          {text('focusKeyword', 'Focus keyword')}
          {text('seoTitle', 'Search title', `${form.seoTitle.length} characters. Leave empty to use the title.`)}
          {text('seoDescription', 'Search description', `${form.seoDescription.length} characters. Leave empty to use the summary.`, true)}
          {text('ogTitle', 'Link preview title (optional)')}
          {text('ogDescription', 'Link preview description (optional)', undefined, true)}
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="f-from" label="Do not publish before (optional)"><input id="f-from" type="date" value={form.validFrom} disabled={locked} onChange={(e) => set('validFrom', e.target.value)} className={fieldClass} /></Field>
            <Field id="f-until" label="Do not publish after (optional)"><input id="f-until" type="date" value={form.validUntil} disabled={locked} onChange={(e) => set('validUntil', e.target.value)} className={fieldClass} /></Field>
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={form.aiAssisted} disabled={locked} onChange={(e) => set('aiAssisted', e.target.checked)} /> AI helped to write this article (internal record)</label>
        </div>
      </Panel>

      <section aria-label="Save" className="sticky bottom-0 space-y-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
        {error && <ErrorBox title={error.title} error={error.error} />}
        {note && <p role="status" className="text-sm font-semibold text-green-700">{note}</p>}
        {problems.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-semibold text-amber-700">{problems.length} thing(s) to finish before saving</summary><ul className="mt-2 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></details>}
        {approved && <label className="flex items-center gap-2 text-sm font-semibold text-amber-700"><input type="checkbox" checked={withdraw} onChange={(e) => setWithdraw(e.target.checked)} /> This article is approved. Saving changes removes its approval and its date.</label>}
        <Button tone="main" disabled={locked || busy !== '' || !dirty || problems.length > 0 || (approved && !withdraw)} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save article'}</Button>
      </section>

      {preview && <Panel title="Preview of the saved version"><PreviewFrame html={preview} /></Panel>}
      <MediaPicker open={library} onClose={() => setLibrary(false)} onSelect={fromLibrary} allowUpload={false} heading="Choose an image for this article" />
    </div>
  )
}
