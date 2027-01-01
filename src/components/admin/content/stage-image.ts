// src/components/admin/content/stage-image.ts
//
// Uploads one image to an article's private staging area: hash in the browser, one signed upload, then the server reads
// the stored file back and confirms its hash, type and size. Only what the server confirmed is returned.

import { itemUrl, sendJson, type ApiError } from './ContentUi'

export type StagedImage = { sha256: string; bytes: number; mime: string; width: number; height: number }
export type StageResult = { ok: true; image: StagedImage } | { ok: false; error: ApiError }

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024
const refuse = (error: string, message: string): StageResult => ({ ok: false, error: { httpStatus: 0, error, message } })

export async function stageImage(itemId: string, file: Blob): Promise<StageResult> {
  const mime = file.type.split(';')[0]
  if (!IMAGE_TYPES.includes(mime)) return refuse('image_type', 'Use a JPEG, PNG or WebP image.')
  if (file.size === 0 || file.size > MAX_BYTES) return refuse('image_size', 'Use an image smaller than 10 MB.')
  const buffer = await file.arrayBuffer()
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))).map((b) => b.toString(16).padStart(2, '0')).join('')
  const claim = { sha256, bytes: buffer.byteLength, mime }

  // The same picture may already be staged for this article (for example after a lost connection): confirm it directly.
  const begun = await sendJson('POST', itemUrl(itemId, '/media/initiate'), claim)
  if (begun.ok) {
    try { await fetch(begun.data.upload.signedUrl, { method: 'PUT', headers: { 'Content-Type': mime }, body: buffer }) } catch { /* the check below decides */ }
  } else if (begun.error.error !== 'storage_unavailable') return { ok: false, error: begun.error }

  const checked = await sendJson('POST', itemUrl(itemId, '/media/finalize'), claim)
  if (!checked.ok) return { ok: false, error: checked.error }
  const { bytes, width, height } = checked.data
  return { ok: true, image: { sha256: checked.data.sha256, bytes, mime: checked.data.mime, width, height } }
}

/** A copy of a Media Library picture. Staging keeps its own file, so later library changes cannot alter an approved article. */
export async function fetchLibraryImage(publicUrl: string): Promise<Blob | null> {
  try { const r = await fetch(publicUrl, { credentials: 'omit' }); return r.ok ? await r.blob() : null } catch { return null }
}
