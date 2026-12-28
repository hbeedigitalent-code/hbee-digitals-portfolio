// src/lib/content-publishing/preview.ts
//
// SERVER-ONLY. Builds the owner-dashboard article preview: media tokens are replaced with short-lived signed STAGING
// urls (never public urls, which do not exist yet) and the result is passed through the same allowlist sanitizer the
// public blog uses. The dashboard additionally renders it in a script-less sandboxed iframe.

import { sanitizeBlogHtml } from '@/lib/sanitize-blog-html'
import type { MediaStatusRow } from './storage'

export function buildPreviewHtml(contentHtml: unknown, media: MediaStatusRow[]): string {
  if (typeof contentHtml !== 'string' || contentHtml === '') return ''
  const urls = new Map(media.filter((m) => m.status === 'ok' && m.previewUrl).map((m) => [m.key, m.previewUrl as string]))
  const replaced = contentHtml.replace(/\{\{media:([a-z0-9_-]{1,40})\}\}/g, (_all, key: string) => urls.get(key) ?? '#media-unavailable')
  return sanitizeBlogHtml(replaced).slice(0, 450_000)
}
