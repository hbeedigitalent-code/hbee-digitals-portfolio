import { PackagePage, packagePageMetadata } from '@/components/site/pricing/PackagePage'

export const metadata = packagePageMetadata('monthly-growth-plan')

export default function MonthlyGrowthPlanPage() {
  return <PackagePage slug="monthly-growth-plan" />
}
