import Image from 'next/image'
import type { PublicTrustBrand } from '@/lib/trusted-brands'
import { SiteContainer } from '../primitives/SiteContainer'
import { isOptimizable } from '../primitives/SiteImage'
import styles from './trusted-brands.module.css'

/**
 * 2. Selected brands we've supported: the logos from Admin > Trusted Brands, in their stored order. A still row on wide screens;
 * on phones (or with more logos than fit) the same row is swiped, or scrolled with the arrow keys once it has focus.
 */
export function HomeTrustedBrands({ brands }: { brands: PublicTrustBrand[] }) {
  if (!brands.length) return null
  return <section data-tone="white" aria-labelledby="home-trusted-brands-title" className={styles.band}>
    <SiteContainer>
      <h2 id="home-trusted-brands-title" className={styles.heading}>Selected brands we’ve supported</h2>
      <div className={styles.viewport} role="region" aria-label="Brand logos" tabIndex={0}>
        <ul className={styles.row}>
          {brands.map((brand, index) => {
            // Eager: a lazy logo outside the row's edge would only start loading once swiped into view.
            const image = <Image src={brand.logo} alt={brand.alt || brand.name} width={184} height={112} loading="eager" unoptimized={!isOptimizable(brand.logo)} className={styles.logo} />
            return <li key={index} className={styles.item}>
              {brand.url ? <a href={brand.url} target="_blank" rel="noopener noreferrer" className={styles.link}>{image}</a> : image}
            </li>
          })}
        </ul>
      </div>
    </SiteContainer>
  </section>
}
