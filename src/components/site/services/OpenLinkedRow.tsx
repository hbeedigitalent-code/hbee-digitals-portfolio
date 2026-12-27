'use client'

import { useEffect } from 'react'

/** A link to a row (…#product-and-offer) opens it. Without JavaScript the page still scrolls to the closed row. */
export function OpenLinkedRow() {
  useEffect(() => {
    const open = () => {
      const row = document.getElementById(window.location.hash.slice(1))
      if (!(row instanceof HTMLDetailsElement)) return
      row.open = true
      row.scrollIntoView()
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  return null
}
