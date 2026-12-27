import { LEAKS } from './home-page-content'
import { SampleFinder } from './SampleFinder'
import { SamplePhone } from './SamplePhone'

/** Store leak finder: a sample product page with four points, each a question a buyer asks. */
export function StoreLeakFinder({ legend = 'Four questions a buyer asks on a product page', hint = LEAKS.hint }: { legend?: string; hint?: string }) {
  return (
    <SampleFinder id="leak" legend={legend} label={LEAKS.label} hint={hint} points={LEAKS.points} markers>
      <SamplePhone stage="finder" />
    </SampleFinder>
  )
}
