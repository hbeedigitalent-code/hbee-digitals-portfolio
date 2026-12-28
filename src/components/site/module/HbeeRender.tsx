import type { ReactNode } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/cn'
import styles from './hbee-render.module.css'

/**
 * A named Hbee brand module that is not one of the six capabilities (People, Strategy, Connected Work…). It is the same 3D
 * render as the homepage hero: stage.webp and stage-signal.webp are the original experience and growth modules without their
 * icon and name, so depth, light, glass and proportions are identical. The icon and name are live, placed where the
 * originals carry them.
 *
 * The six capabilities themselves always use their own render (MODULE_IMAGE).
 */
export function HbeeRender({ label, icon, signal, sizes, priority, className }: { label: string; icon: ReactNode; signal?: boolean; sizes: string; priority?: boolean; className?: string }) {
  const longest = Math.max(...label.split(' ').map((word) => word.length))
  return (
    <span className={cn(styles.render, className)}>
      <Image src={signal ? '/brand/modules/stage-signal.webp' : '/brand/modules/stage.webp'} alt="" width={512} height={signal ? 511 : 500} sizes={sizes} priority={priority} className={styles.art} />
      <span aria-hidden="true" className={styles.icon}>{icon}</span>
      <span className={styles.label} data-size={longest > 10 ? 's' : longest > 7 ? 'm' : 'l'}>
        {label.split(' ').map((word) => <span key={word}>{word} </span>)}
      </span>
    </span>
  )
}
