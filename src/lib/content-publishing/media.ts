// src/lib/content-publishing/media.ts
//
// SERVER-ONLY, dependency-free image inspection for the content publishing API.
//
// The database owns the authoritative rules (public.content_validate_package, public.content_media_private_path,
// public.content_media_public_path). This module mirrors only what the API needs BEFORE it talks to Storage, and it is
// pinned to the database by tests: the path builders here must equal the SQL functions character for character.
//
// Allowed: JPEG, PNG, WebP. 10 MiB maximum. Dimensions 1..8000 px (the validator's range). Nothing is trusted from the
// client except as a claim that the bytes must then prove: MIME comes from magic bytes, size from the bytes, dimensions
// from the image header, and identity from the SHA-256 of the bytes.

import { createHash } from 'node:crypto'

export const STAGING_BUCKET = 'blog-staging'
export const PUBLIC_BUCKET = 'blog-publishing'
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024 // 10,485,760: equals the bucket limit and the validator's bytes range
export const MEDIA_MAX_DIMENSION = 8000

export const MEDIA_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const
export type MediaMime = keyof typeof MEDIA_EXT

export const SHA256_RE = /^[0-9a-f]{64}$/
export const PUBLISHABLE_ROLES = ['featured', 'inline', 'og'] as const

export function isMediaMime(value: unknown): value is MediaMime {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MEDIA_EXT, value)
}

/** Mirrors public.content_media_private_path(item, sha, mime): '<item>/<sha>.<ext>' inside blog-staging. */
export function stagingPath(itemId: string, sha256: string, mime: MediaMime): string {
  return `${itemId}/${sha256}.${MEDIA_EXT[mime]}`
}

/** Mirrors public.content_media_public_path: NULL for any role that is not publishable ('social' never goes public). */
export function publicPath(targetPostId: string, sha256: string, mime: MediaMime, role: string): string | null {
  if (!(PUBLISHABLE_ROLES as readonly string[]).includes(role)) return null
  return `content/${targetPostId}/${sha256}.${MEDIA_EXT[mime]}`
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** The real type, from the first bytes. SVG, AVIF, GIF, HTML and everything else return null. */
export function sniffMime(bytes: Uint8Array): MediaMime | null {
  const at = (offset: number, values: number[]) => values.every((v, i) => bytes[offset + i] === v)
  const ascii = (s: number, e: number) => String.fromCharCode(...Array.from(bytes.subarray(s, e)))
  if (bytes.length >= 8 && at(0, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png'
  if (bytes.length >= 3 && at(0, [255, 216, 255])) return 'image/jpeg'
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

const u16be = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1]
const u16le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u24le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)
const u32be = (b: Uint8Array, o: number) => ((b[o] * 2 ** 24) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3])

/** Width and height read from the container header only (no decoding). Null when the header is malformed or truncated. */
export function readDimensions(bytes: Uint8Array, mime: MediaMime): { width: number; height: number } | null {
  try {
    if (mime === 'image/png') {
      // 8-byte signature, then the IHDR chunk: length(4) 'IHDR'(4) width(4) height(4)
      if (bytes.length < 24 || String.fromCharCode(...Array.from(bytes.subarray(12, 16))) !== 'IHDR') return null
      return { width: u32be(bytes, 16), height: u32be(bytes, 20) }
    }
    if (mime === 'image/jpeg') {
      let o = 2
      while (o + 4 <= bytes.length) {
        if (bytes[o] !== 0xff) { o += 1; continue }
        const marker = bytes[o + 1]
        if (marker === 0xff) { o += 1; continue }
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { o += 2; continue }
        if (marker === 0xd9 || marker === 0xda) return null // end of image / start of scan reached with no frame header
        const len = u16be(bytes, o + 2)
        if (len < 2) return null
        const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
        if (isSof) {
          if (o + 9 > bytes.length) return null
          return { height: u16be(bytes, o + 5), width: u16be(bytes, o + 7) }
        }
        o += 2 + len
      }
      return null
    }
    // WebP: 'RIFF' size 'WEBP' then the first chunk at 12
    const chunk = String.fromCharCode(...Array.from(bytes.subarray(12, 16)))
    if (chunk === 'VP8X') {
      if (bytes.length < 30) return null
      return { width: u24le(bytes, 24) + 1, height: u24le(bytes, 27) + 1 }
    }
    if (chunk === 'VP8L') {
      if (bytes.length < 25 || bytes[20] !== 0x2f) return null
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] * 2 ** 24)
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8 ') {
      if (bytes.length < 30 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null
      return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff }
    }
    return null
  } catch {
    return null
  }
}

export type ImageClaim = { sha256: string; bytes: number; mime: MediaMime }
export type ImageInspection =
  | { ok: true; sha256: string; bytes: number; mime: MediaMime; width: number; height: number }
  | { ok: false; code: ImageProblem }
export type ImageProblem =
  | 'empty' | 'too_large' | 'unsupported_type' | 'type_mismatch' | 'size_mismatch' | 'hash_mismatch' | 'bad_dimensions'

/** Proves a claim against the actual bytes. The first mismatch wins; nothing is partially accepted. */
export function inspectImage(bytes: Uint8Array, claim: ImageClaim): ImageInspection {
  if (bytes.length === 0) return { ok: false, code: 'empty' }
  if (bytes.length > MEDIA_MAX_BYTES) return { ok: false, code: 'too_large' }
  const real = sniffMime(bytes)
  if (!real) return { ok: false, code: 'unsupported_type' }
  if (real !== claim.mime) return { ok: false, code: 'type_mismatch' }
  if (bytes.length !== claim.bytes) return { ok: false, code: 'size_mismatch' }
  if (sha256Hex(bytes) !== claim.sha256) return { ok: false, code: 'hash_mismatch' }
  const dims = readDimensions(bytes, real)
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= MEDIA_MAX_DIMENSION
  if (!dims || !ok(dims.width) || !ok(dims.height)) return { ok: false, code: 'bad_dimensions' }
  return { ok: true, sha256: claim.sha256, bytes: bytes.length, mime: real, width: dims.width, height: dims.height }
}
