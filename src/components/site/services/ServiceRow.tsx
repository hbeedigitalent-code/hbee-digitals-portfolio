import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import shared from '../growth-support/growth-support.module.css'
import styles from './service-page.module.css'

/** One expandable row. Native details: the text is always in the page HTML, and touch, keyboard and find-in-page work. */
export function ServiceRow({ id, title, open, children }: { id?: string; title: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details id={id} open={open} className={cn(shared.faqItem, shared.anchored)}>
      <summary className={shared.faqQ}><h3>{title}</h3></summary>
      <div className={styles.rowBody}>{children}</div>
    </details>
  )
}
