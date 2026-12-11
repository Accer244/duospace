import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { navItem } from '@/lib/navigation'

/** Kerangka halaman fitur yang belum diimplementasikan (Tahap 2). */
export function PlannedFeaturePage({ path }: { path: string }) {
  const item = navItem(path)
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <EmptyState icon={item.icon} title={item.emptyTitle} description={item.emptyDescription} stage={item.stage} />
    </>
  )
}
