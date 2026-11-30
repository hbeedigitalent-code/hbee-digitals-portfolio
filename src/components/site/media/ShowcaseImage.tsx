'use client'

import Image, { type ImageProps } from 'next/image'
import { useState } from 'react'

/**
 * A resized showcase image that falls back to the stored file. If the resized version cannot be loaded (an optimizer error or
 * an exhausted image quota), the original is requested directly, so a valid upload never becomes a broken card.
 */
export function ShowcaseImage({ alt, unoptimized, ...props }: ImageProps) {
  const [failedSource, setFailedSource] = useState<ImageProps['src'] | null>(null)
  return <Image {...props} alt={alt} unoptimized={unoptimized || failedSource === props.src} onError={() => setFailedSource(props.src)} />
}
