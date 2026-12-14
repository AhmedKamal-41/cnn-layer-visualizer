'use client'

import { useId } from 'react'
import FilterOrderIndex from '@/components/models/FilterOrderIndex'
import type { FilterOrderCatalog } from '@/lib/filter-order-catalog'

interface Props {
  catalog: FilterOrderCatalog
  layerIndex: number
  filterIndex: number
  onSelectFilter: (layer: number, filter: number) => void
  onViewFilter: (layer: number, filter: number) => void
}

export default function ConvolutionFilterGuide({ catalog, layerIndex, filterIndex, onSelectFilter, onViewFilter }: Props) {
  const headingId = useId()

  return (
    <section id="convolution-filter-guide" aria-labelledby={headingId} tabIndex={-1}
      className="w-full scroll-mt-20 space-y-2 rounded-2xl border border-line bg-surface p-3 text-left sm:p-4">
      <h2 id={headingId} className="text-lg font-semibold tracking-tight text-ink">Filters by convolution</h2>
      <p className="text-xs leading-snug text-muted">
        Convolutions are listed in execution order. Select a filter to see its result in the explorer.
      </p>
      <FilterOrderIndex catalog={catalog} layerIndex={layerIndex} filterIndex={filterIndex}
        onBrowse={onSelectFilter} onOpenFilter={onViewFilter} />
    </section>
  )
}
