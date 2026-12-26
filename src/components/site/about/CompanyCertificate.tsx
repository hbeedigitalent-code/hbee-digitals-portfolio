'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import Image from 'next/image'
import { X, ZoomIn } from 'lucide-react'
import { COMPANY } from '@/lib/site/company'
import styles from './about.module.css'

/** Resized WebP of the owner-supplied artwork (already framed, tax number and code blurred). The original is not published. */
const CERTIFICATE = { src: '/images/company/hbee-cac-certificate.webp', width: 1920, height: 2290 }
const ALT = `Certificate of incorporation for ${COMPANY.legalName}, ${COMPANY.registrationNumber}, dated ${COMPANY.incorporated}`

/**
 * The framed certificate. It is an ordinary link to a large image, so it works without JavaScript; with it, the larger view
 * opens in a native modal dialog (focus stays inside, Escape or the backdrop closes it, focus returns to the certificate).
 */
export function CompanyCertificate() {
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const node = dialog.current
    if (!open || !node) return
    const overflow = document.body.style.overflow
    node.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [open])

  function enlarge(event: MouseEvent) {
    // Leave "open in a new tab" clicks, and browsers without <dialog>, to the link itself.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || typeof dialog.current?.showModal !== 'function') return
    event.preventDefault()
    setOpen(true)
  }

  return (
    <>
      <a href={CERTIFICATE.src} onClick={enlarge} aria-haspopup="dialog" className={styles.certificate}>
        <Image {...CERTIFICATE} alt={ALT} sizes="(min-width: 768px) 400px, 80vw" className={styles.certificateImage} />
        <span className={styles.certificateAction}>
          <ZoomIn size={18} aria-hidden="true" />
          View larger certificate
        </span>
      </a>
      <dialog
        ref={dialog}
        data-tone="white"
        aria-label="Certificate of incorporation, larger view"
        className={styles.certificateDialog}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <button type="button" aria-label="Close larger view" className={styles.certificateClose} onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
        {/* Focusable so the keyboard can scroll it; on phones the image stays readable and pans. */}
        <div tabIndex={0} role="group" aria-label="Certificate image, scrollable" className={styles.certificateScroll}>
          {/* The file is already optimized: serving it directly avoids a blank wait while a new size is made. */}
          {open && <Image {...CERTIFICATE} alt={ALT} unoptimized loading="eager" className={styles.certificateImage} />}
        </div>
      </dialog>
    </>
  )
}
