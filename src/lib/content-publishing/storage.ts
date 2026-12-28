// src/lib/content-publishing/storage.ts
//
// SERVER-ONLY (service-role client passed in by the caller). All Storage access for content publishing.
//
// Two buckets, two very different trust levels:
//   blog-staging     PRIVATE. Objects at '<item_id>/<sha256>.<ext>'. The admin API creates SIGNED UPLOAD URLS for exact
//                    paths (browsers have no direct policy access), then re-verifies the bytes.
//   blog-publishing  PUBLIC.  Objects at 'content/<target_post_id>/<sha256>.<ext>'. Written ONLY by promoteMediaToPublic(),
//                    which exists for the Phase 3 worker and refuses unless the item is claimed for hand-off, approved,
//                    hash-intact, and publishing is not paused. No HTTP route imports or calls it.
//
// This module never touches blog-images or any other bucket, and the only deletion it can perform is of an UNVERIFIED
// object in blog-staging at a path it generated itself.

import {
  inspectImage, isMediaMime, publicPath, stagingPath,
  PUBLIC_BUCKET, STAGING_BUCKET, SHA256_RE,
  type ImageClaim, type ImageInspection, type MediaMime,
} from './media'

const STAGED_PATH_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{64}\.(jpg|png|webp)$/

export async function downloadBytes(db: any, bucket: string, path: string): Promise<Uint8Array | null> {
  const { data, error } = await db.storage.from(bucket).download(path)
  if (error || !data) return null
  return new Uint8Array(await data.arrayBuffer())
}

/** Signed upload URL for ONE exact staging path. upsert is off, so an existing verified object can never be replaced. */
export async function createStagingUpload(db: any, itemId: string, claim: ImageClaim) {
  const path = stagingPath(itemId, claim.sha256, claim.mime)
  const { data, error } = await db.storage.from(STAGING_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return { ok: false as const, code: 'storage_unavailable' }
  return { ok: true as const, bucket: STAGING_BUCKET, path, signedUrl: data.signedUrl as string, token: data.token as string }
}

/** Downloads the staged object and proves it matches the claim. Missing object -> 'not_uploaded'. */
export async function verifyStagedMedia(db: any, itemId: string, claim: ImageClaim): Promise<ImageInspection | { ok: false; code: 'not_uploaded' }> {
  const bytes = await downloadBytes(db, STAGING_BUCKET, stagingPath(itemId, claim.sha256, claim.mime))
  if (!bytes) return { ok: false, code: 'not_uploaded' }
  return inspectImage(bytes, claim)
}

/** Removes an object that FAILED verification, only from blog-staging, only at a path of the generated shape. */
export async function removeFailedStagedObject(db: any, itemId: string, claim: ImageClaim): Promise<boolean> {
  const path = stagingPath(itemId, claim.sha256, claim.mime)
  if (!STAGED_PATH_RE.test(path)) return false
  const { error } = await db.storage.from(STAGING_BUCKET).remove([path])
  return !error
}

export function parseClaim(value: Record<string, unknown>): ImageClaim | { error: string } {
  if (typeof value.sha256 !== 'string' || !SHA256_RE.test(value.sha256)) return { error: 'sha256 must be 64 lowercase hex characters' }
  if (!isMediaMime(value.mime)) return { error: 'mime must be image/jpeg, image/png or image/webp' }
  if (typeof value.bytes !== 'number' || !Number.isInteger(value.bytes) || value.bytes < 1 || value.bytes > 10 * 1024 * 1024) {
    return { error: 'bytes must be a whole number from 1 to 10485760' }
  }
  return { sha256: value.sha256, mime: value.mime as MediaMime, bytes: value.bytes }
}

const isDuplicate = (error: any) =>
  String(error?.statusCode ?? '') === '409' || /already exists|duplicate/i.test(String(error?.message ?? ''))

export type PromoteResult =
  | { ok: true; promoted: number; alreadyPresent: number; paths: string[] }
  | { ok: false; code: string; written: string[] }

/**
 * WORKER LIBRARY (Phase 3). Copies an approved item's publishable media from blog-staging to blog-publishing.
 *
 * It refuses, writing nothing, unless ALL of these hold:
 *   - content_settings.publishing_paused is false          (the global pause switch is honoured here AND by the database)
 *   - content_settings.public_media_bucket = 'blog-publishing'
 *   - content_publication_input(item, claim_token).ok       (the item is claimed for hand-off, approved, package/render hashes intact)
 * and every source object re-proves its SHA-256, size, type and dimensions before it is copied. 'social' media is never
 * returned by content_publication_input and is therefore never copied. Existing public objects are verified, never overwritten.
 */
export async function promoteMediaToPublic(db: any, itemId: string, claimToken: string): Promise<PromoteResult> {
  const written: string[] = []
  const readSettings = async () => {
    const { data, error } = await db.from('content_settings').select('publishing_paused, public_media_bucket, handoff_mode').maybeSingle()
    return error || !data ? null : data
  }
  const s = await readSettings()
  if (!s) return { ok: false, code: 'settings_unavailable', written }
  if (s.publishing_paused !== false) return { ok: false, code: 'publishing_paused', written }
  if (s.handoff_mode !== 'at_due') return { ok: false, code: 'mode_not_supported', written }
  if (s.public_media_bucket !== PUBLIC_BUCKET) return { ok: false, code: 'public_bucket_not_configured', written }

  const { data: input, error: inputError } = await db.rpc('content_publication_input', { p_item: itemId, p_token: claimToken })
  if (inputError || !input) return { ok: false, code: 'input_unavailable', written }
  if (input.ok !== true) return { ok: false, code: typeof input.code === 'string' ? input.code : 'not_ready', written }
  const media: any[] = Array.isArray(input.media) ? input.media : []

  // Verify EVERY source before writing ANY object, so a bad third image cannot leave two public files behind.
  const verified: { bytes: Uint8Array; publicPath: string; mime: MediaMime }[] = []
  for (const m of media) {
    if (!isMediaMime(m.mime) || typeof m.private_path !== 'string' || typeof m.public_path !== 'string') return { ok: false, code: 'bad_media_entry', written }
    if (m.private_path !== stagingPath(itemId, m.sha256, m.mime)) return { ok: false, code: 'unexpected_source_path', written }
    const bytes = await downloadBytes(db, STAGING_BUCKET, m.private_path)
    if (!bytes) return { ok: false, code: 'source_missing', written }
    const check = inspectImage(bytes, { sha256: m.sha256, bytes: Number(m.bytes), mime: m.mime })
    if (!check.ok) return { ok: false, code: `source_${check.code}`, written }
    if (check.width !== Number(m.width) || check.height !== Number(m.height)) return { ok: false, code: 'source_bad_dimensions', written }
    if (!/^content\/[0-9a-f-]{36}\/[0-9a-f]{64}\.(jpg|png|webp)$/.test(m.public_path)) return { ok: false, code: 'unexpected_target_path', written }
    verified.push({ bytes, publicPath: m.public_path, mime: m.mime })
  }

  // Re-read the switch immediately before the first write: a pause committed during verification must stop the copy.
  const again = await readSettings()
  if (!again || again.publishing_paused !== false) return { ok: false, code: 'publishing_paused', written }

  let promoted = 0
  let alreadyPresent = 0
  for (const v of verified) {
    const { error } = await db.storage.from(PUBLIC_BUCKET).upload(v.publicPath, v.bytes, {
      contentType: v.mime, cacheControl: '31536000', upsert: false,
    })
    if (!error) { promoted += 1; written.push(v.publicPath); continue }
    if (!isDuplicate(error)) return { ok: false, code: 'upload_failed', written }
    const existing = await downloadBytes(db, PUBLIC_BUCKET, v.publicPath)
    if (!existing || existing.length !== v.bytes.length || !Buffer.from(existing).equals(Buffer.from(v.bytes))) {
      return { ok: false, code: 'public_object_differs', written }
    }
    alreadyPresent += 1
  }
  return { ok: true, promoted, alreadyPresent, paths: verified.map((v) => v.publicPath) }
}


export type MediaStatusRow = {
  key: string; role: string | null; mime: string | null; bytes: number | null; width: number | null; height: number | null
  alt: string | null; sha256: string | null; status: string; previewUrl: string | null; plannedPublicPath: string | null
}

/**
 * READ-ONLY. Re-proves every media entry of a package against blog-staging and, for the ones that verify, issues a
 * short-lived (5 minute) signed READ url for the owner dashboard. Writes and deletes nothing.
 */
export async function describeStagedMedia(db: any, itemId: string, targetPostId: string, pkg: any): Promise<MediaStatusRow[]> {
  const list: any[] = Array.isArray(pkg?.media) ? pkg.media.slice(0, 20) : []
  const rows: MediaStatusRow[] = []
  for (const m of list) {
    const row: MediaStatusRow = {
      key: typeof m?.key === 'string' ? m.key.slice(0, 40) : '?', role: typeof m?.role === 'string' ? m.role : null,
      mime: typeof m?.mime === 'string' ? m.mime : null, bytes: Number.isInteger(m?.bytes) ? m.bytes : null,
      width: Number.isInteger(m?.width) ? m.width : null, height: Number.isInteger(m?.height) ? m.height : null,
      alt: typeof m?.alt === 'string' ? m.alt.slice(0, 300) : null, sha256: typeof m?.sha256 === 'string' ? m.sha256 : null,
      status: 'bad_media_entry', previewUrl: null, plannedPublicPath: null,
    }
    if (!isMediaMime(m?.mime) || typeof m?.sha256 !== 'string' || !SHA256_RE.test(m.sha256) || !Number.isInteger(m?.bytes)) { rows.push(row); continue }
    const r = await verifyStagedMedia(db, itemId, { sha256: m.sha256, bytes: m.bytes, mime: m.mime })
    row.status = r.ok ? 'ok' : r.code
    if (r.ok && (r.width !== m.width || r.height !== m.height)) row.status = 'dimensions_mismatch'
    row.plannedPublicPath = publicPath(targetPostId, m.sha256, m.mime, String(m.role))
    if (row.status === 'ok') {
      const signed = await db.storage.from(STAGING_BUCKET).createSignedUrl(stagingPath(itemId, m.sha256, m.mime), 300)
      row.previewUrl = signed?.data?.signedUrl ?? null
    }
    rows.push(row)
  }
  return rows
}
