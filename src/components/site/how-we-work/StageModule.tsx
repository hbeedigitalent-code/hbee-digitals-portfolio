import Image from 'next/image'
import { cn } from '@/lib/cn'
import styles from './how-we-work.module.css'

/**
 * One stage of the growth system as an Hbee brand module: the same 3D render as the six capability modules on the homepage,
 * without a capability's icon or name. stage.webp comes from experience.webp and stage-signal.webp (with the orange Signal)
 * from growth.webp, so the depth, light and glass are the originals. The words are live text on the face.
 */
export function StageModule({ number, name, signal, sizes, priority, className }: { number: number; name?: string; signal?: boolean; sizes: string; priority?: boolean; className?: string }) {
  return (
    <span className={cn(styles.module, className)}>
      <Image src={signal ? '/brand/modules/stage-signal.webp' : '/brand/modules/stage.webp'} alt="" width={512} height={signal ? 511 : 500} sizes={sizes} priority={priority} className={styles.moduleArt} />
      <span aria-hidden="true" className={styles.moduleNumber} data-alone={name ? undefined : ''} data-signal={signal && !name ? '' : undefined}>{String(number).padStart(2, '0')}</span>
      {name && <span className={styles.moduleName}>{name}</span>}
    </span>
  )
}
