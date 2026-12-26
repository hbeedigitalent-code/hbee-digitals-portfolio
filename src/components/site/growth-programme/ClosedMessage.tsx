import Link from 'next/link'

import { GROWTH_REVIEW_HREF } from '@/lib/site/routes'
import { FORM } from './programme-content'
import styles from './growth-programme.module.css'

/** Shown in place of the button and the form once the places are taken. */
export function ClosedMessage({ className }: { className?: string }) {
  return (
    <p className={className}>
      {FORM.closed.lead}{' '}
      <Link href={GROWTH_REVIEW_HREF} className={styles.textLink}>{FORM.closed.link}</Link>.
    </p>
  )
}
