'use client'

import { useRef, type ReactNode } from 'react'
import type { LayerFinding } from '@/lib/layer-takeaway'
import LayerTakeawayPanel from '@/components/viewer/LayerTakeawayPanel'
import { JumpControl, navButton } from '@/components/viewer/ConvolutionControls'
import SelectedFilterImages, { type FilterImages } from './SelectedFilterImages'
import styles from './ActualFilterOrder.module.css'

import { filtersPerPage, type FilterOrderCatalog, type FilterOrderLayer, type FilterOrderPreview } from '@/lib/filter-order-catalog'
export type { FilterOrderCatalog, FilterOrderLayer } from '@/lib/filter-order-catalog'

function inputDescription(layer: FilterOrderLayer, layerIndex: number, filterIndex: number) {
  const connected = layer.inputs / layer.groups
  const first = Math.floor(filterIndex / (layer.outputs / layer.groups)) * connected
  const isRgb = layerIndex === 0 && layer.inputs === 3 && layer.groups === 1
  let inputs = `all ${connected} input channels`
  if (isRgb) inputs = 'the red, green and blue channels of the image'
  else if (connected === 1) inputs = `input channel ${first + 1}`
  else if (layer.groups > 1) inputs = `input channels ${first + 1} through ${first + connected} in its group`
  const strongest = layer.strongestInputs?.[filterIndex]
  let description = `At each position its ${layer.kernel.join(' × ')} kernel reads ${inputs}.`
  if (connected > 1 && strongest != null && strongest >= first && strongest < first + connected) {
    const channel = isRgb ? ['red', 'green', 'blue'][strongest] : `input channel ${strongest + 1}`
    description += ` Its weights have the largest root mean square magnitude on ${channel}.`
  }
  return description
}

function LayerSources({ layers, sources }: { layers: FilterOrderLayer[]; sources?: number[] }) {
  if (!sources?.length) return null
  const labels = sources.map(index => index === -1 ? 'the model input' : `Conv ${index + 1} (${layers[index].name})`)
  if (labels.length <= 3) return <p>This layer’s inputs trace back to {labels.join(', ')}.</p>
  return (
    <details>
      <summary className="w-fit cursor-pointer font-medium text-accent">Trace this layer’s {labels.length} input sources</summary>
      <p className="mt-1 break-words">{labels.join(', ')}.</p>
    </details>
  )
}

function NumberedFilters({ start, names, selected, onSelect }: {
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

export function InitialFilterOrder({ preview }: { preview: FilterOrderPreview }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-ink">Conv 1 of {preview.layerCount} · {preview.layerName}</p>
      <p className="text-xs text-muted">Filters 1 to {preview.names.length} of {preview.outputs}</p>
      <NumberedFilters start={0} names={preview.names} selected={0} />
    </div>
  )
}

type ActualFilterOrderProps = {
  catalog: FilterOrderCatalog
  layerIndex: number
  filterIndex: number
  onSelect: (layer: number, filter: number) => void
  measuredDescription?: string
  findings?: LayerFinding[]
  findingsUnavailable?: boolean
  selectedAction?: ReactNode
  images: FilterImages
}

export default function ActualFilterOrder({ catalog, layerIndex, filterIndex, onSelect, measuredDescription, selectedAction, images, findings, findingsUnavailable }: ActualFilterOrderProps) {
  const { layers, patterns } = catalog
  const layer = layers[layerIndex]
  const takeawayRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLElement>(null)
  const atLayerEnd = filterIndex === layer.outputs - 1
  const start = Math.floor(filterIndex / filtersPerPage) * filtersPerPage
  const visible = layer.filterPatterns.slice(start, start + filtersPerPage)
  const pattern = patterns[layer.filterPatterns[filterIndex]]
  function previous() {
    if (filterIndex > 0) onSelect(layerIndex, filterIndex - 1)
    else if (layerIndex > 0) onSelect(layerIndex - 1, layers[layerIndex - 1].outputs - 1)
  }
  function focusTakeaway() {
    takeawayRef.current?.focus({ preventScroll: true })
    takeawayRef.current?.scrollIntoView({ block: 'start' })
  }
  function inspectFilter(layer: number, filter: number) {
    onSelect(layer, filter)
    requestAnimationFrame(() => {
      filterRef.current?.focus({ preventScroll: true })
      filterRef.current?.scrollIntoView({ block: 'start' })
    })
  }
  function next() {
    if (atLayerEnd) focusTakeaway()
    else onSelect(layerIndex, filterIndex + 1)
  }
  return (
    <section aria-label="Actual filter order" className="min-w-0 space-y-2">
      <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink">
        Convolution
        <select aria-label="Convolution in model order" value={layerIndex}
          onChange={event => onSelect(Number(event.target.value), 0)}
          className="min-h-9 min-w-0 max-w-full flex-1 rounded-md border border-outline bg-canvas px-2 py-1 text-sm font-normal text-ink">
          {layers.map((entry, index) => <option key={index} value={index}>
            {index + 1} of {layers.length} · {entry.name}
          </option>)}
        </select>
      </label>
      <p className="text-xs text-muted">Filters {start + 1} to {start + visible.length} of {layer.outputs}, in output-channel order.</p>
      <NumberedFilters start={start} names={visible.map(id => patterns[id].label)} selected={filterIndex}
        onSelect={index => onSelect(layerIndex, index)} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {layer.outputs > filtersPerPage && <div className="flex flex-wrap gap-3 text-xs font-semibold text-accent">
          <button type="button" aria-label="Show previous 8 filters" disabled={start === 0}
            onClick={() => onSelect(layerIndex, start - filtersPerPage)} className="min-h-8 disabled:opacity-40">← Previous 8</button>
          <button type="button" aria-label="Show next 8 filters" disabled={start + filtersPerPage >= layer.outputs}
            onClick={() => onSelect(layerIndex, start + filtersPerPage)} className="min-h-8 disabled:opacity-40">Next 8 →</button>
        </div>}
        <JumpControl label="Filter" index={filterIndex} count={layer.outputs} onJump={index => onSelect(layerIndex, index)} />
      </div>
      <section ref={filterRef} tabIndex={-1} aria-label="Selected filter explanation" className={`${styles.explanation} scroll-mt-20 rounded-xl border border-line bg-canvas p-3 sm:p-4`}>
        <h4 className="mb-2.5 text-base font-semibold leading-snug text-ink" aria-live="polite" aria-atomic="true">
          Filter {filterIndex + 1} · {pattern.label}
        </h4>
        <div className={styles.content}>
          <div className="min-w-0 space-y-2 break-words text-sm leading-relaxed text-body">
            <p>{pattern.explanation} {inputDescription(layer, layerIndex, filterIndex)}</p>
            <p><strong className="text-ink">Why here?</strong> {layerIndex === 0 ? 'This convolution reads the image first.' : `Conv ${layerIndex + 1} runs once its input features are ready.`}
              {' '}This filter appears {filterIndex === 0 ? 'first' : `at position ${filterIndex + 1}`} because the model stores its weights in output channel {filterIndex + 1}.
              {' '}{layer.outputs === 1 ? 'This is the layer’s only output.' : 'The filters in this layer work side by side.'}</p>
            <LayerSources layers={layers} sources={layer.sourceLayers} />
            {measuredDescription && <p className="border-l-2 border-analysis pl-2.5">
              <strong className="text-ink">{images.imageKind === 'example' ? 'On the example image.' : 'On this image.'}</strong>{' '}
              {measuredDescription}
            </p>}
          </div>
          <SelectedFilterImages images={images} filterIndex={filterIndex} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button type="button" className={navButton} aria-label="Previous filter" onClick={previous}
            disabled={layerIndex === 0 && filterIndex === 0}>← Previous filter</button>
          <button type="button" className={navButton} aria-label={atLayerEnd ? "View layer takeaway" : "Next filter"} onClick={next}>
            {atLayerEnd ? `What did Conv ${layerIndex + 1} find? ↓` : "Next filter →"}</button>
          {selectedAction}
        </div>
      </section>
      <div ref={takeawayRef} tabIndex={-1} className="scroll-mt-20">
        <LayerTakeawayPanel catalog={catalog} findings={findings} unavailable={findingsUnavailable}
          layerIndex={layerIndex} atLayerEnd={atLayerEnd} images={images}
          onBrowseLayer={index => {
            onSelect(index, 0)
            requestAnimationFrame(focusTakeaway)
          }}
          onStartLayer={index => inspectFilter(index, 0)}
          onInspect={filter => inspectFilter(layerIndex, filter)} />
      </div>
    </section>
  )
}
