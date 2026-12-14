'use client'

import { JumpControl } from '@/components/viewer/ConvolutionControls'
import { filtersPerPage, type FilterOrderCatalog } from '@/lib/filter-order-catalog'

export function NumberedFilters({ start, names, selected, onSelect }: {
  start: number
  names: string[]
  selected: number
  onSelect?: (index: number) => void
}) {
  return (
    <ol start={start + 1} aria-label="Filters in output-channel order"
      className="grid grid-cols-2 gap-1 sm:grid-cols-4">
      {names.map((label, offset) => {
        const index = start + offset
        const active = selected === index
        const style = `flex h-full w-full items-baseline gap-2 rounded-md border px-2 py-1.5 text-left text-xs leading-snug ${active ? 'border-accent bg-tint text-ink' : 'border-line bg-surface text-body'}`
        const content = <><span aria-hidden="true" className="shrink-0 font-mono font-semibold text-accent">{index + 1}</span><span>{label}</span></>
        return (
          <li key={index} className="min-w-0">
            {onSelect ? <button type="button" aria-label={`Filter ${index + 1}: ${label}`} aria-pressed={active}
              className={style + ' hover:bg-tint'} onClick={() => onSelect(index)}>{content}</button>
              : <span className={style}><span className="sr-only">Filter {index + 1}. </span>{content}</span>}
          </li>
        )
      })}
    </ol>
  )
}

interface Props {
  catalog: FilterOrderCatalog
  layerIndex: number
  filterIndex: number
  onBrowse: (layer: number, filter: number) => void
  onOpenFilter?: (layer: number, filter: number) => void
}

export default function FilterOrderIndex({ catalog, layerIndex, filterIndex, onBrowse, onOpenFilter = onBrowse }: Props) {
  const { layers, patterns } = catalog
  const layer = layers[layerIndex]
  const start = Math.floor(filterIndex / filtersPerPage) * filtersPerPage
  const visible = layer.filterPatterns.slice(start, start + filtersPerPage)

  return (
    <div className="min-w-0 space-y-2">
      <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink">
        Convolution
        <select aria-label="Convolution in model order" value={layerIndex}
          onChange={event => onBrowse(Number(event.target.value), 0)}
          className="min-h-9 min-w-0 max-w-full flex-1 rounded-md border border-outline bg-canvas px-2 py-1 text-sm font-normal text-ink">
          {layers.map((entry, index) => <option key={index} value={index}>
            {index + 1} of {layers.length} · {entry.name}
          </option>)}
        </select>
      </label>
      <p className="text-xs text-muted">Filters {start + 1} to {start + visible.length} of {layer.outputs}, in output-channel order.</p>
      <NumberedFilters start={start} names={visible.map(id => patterns[id].label)} selected={filterIndex}
        onSelect={index => onOpenFilter(layerIndex, index)} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {layer.outputs > filtersPerPage && <div className="flex flex-wrap gap-3 text-xs font-semibold text-accent">
          <button type="button" aria-label="Show previous 8 filters" disabled={start === 0}
            onClick={() => onBrowse(layerIndex, start - filtersPerPage)} className="min-h-8 disabled:opacity-40">← Previous 8</button>
          <button type="button" aria-label="Show next 8 filters" disabled={start + filtersPerPage >= layer.outputs}
            onClick={() => onBrowse(layerIndex, start + filtersPerPage)} className="min-h-8 disabled:opacity-40">Next 8 →</button>
        </div>}
        <JumpControl key={layerIndex} label="Filter" index={filterIndex} count={layer.outputs} onJump={index => onOpenFilter(layerIndex, index)} />
      </div>
    </div>
  )
}
