'use client'

import { useState } from 'react'
import type { FilterImages } from '@/components/models/SelectedFilterImages'
import type { FilterOrderCatalog } from '@/lib/filter-order-catalog'
import { layerHeadline, type LayerFinding } from '@/lib/layer-takeaway'
import LayerFindings from './LayerFindings'

interface Props {
  findings?: LayerFinding[]
  catalog: FilterOrderCatalog
  layerIndex: number
  atLayerEnd: boolean
  images: FilterImages
  predictionLabel?: string
  onBrowseLayer: (layer: number) => void
  onStartLayer: (layer: number) => void
  onInspect: (filter: number) => void
  unavailable?: boolean
}

export default function LayerTakeawayPanel({ findings, catalog, layerIndex, atLayerEnd, images, predictionLabel, onBrowseLayer, onStartLayer, onInspect, unavailable }: Props) {
  const [listOpen, setListOpen] = useState(false)
  const atLast = layerIndex === catalog.layers.length - 1
  const finding = findings?.[layerIndex]
  const exampleFilter = finding && ('kind' in finding ? finding.examples[0]?.index : finding.features[0]?.filter_index)
  return (
    <section aria-label="Layer takeaway" className="scroll-mt-20 rounded-xl border border-accent-line bg-surface p-3 sm:p-4">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="text-base font-semibold text-ink">What Conv {layerIndex + 1} found</h4>
        <span className="text-xs text-muted">{images.imageKind === 'example' ? 'Example image' : 'Your image'} · {catalog.layers[layerIndex].outputs} output maps</span>
      </div>
      {finding ? <LayerFindings key={`${layerIndex}-${atLayerEnd}`} takeaway={finding} images={images}
          onSelectFilter={onInspect} expanded={atLayerEnd} />
        : <p role="status" className="text-sm text-muted">{unavailable ? 'The layer measurements could not be loaded.' : 'Loading layer measurements…'}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-1.5 text-xs font-semibold">
        {images.imageKind === 'analysis' && exampleFilter != null && <button type="button" className="min-h-8 text-accent underline"
          onClick={() => onInspect(exampleFilter)}>View example output from filter {exampleFilter + 1}</button>}
        {atLayerEnd && !atLast && <button type="button" className="min-h-9 rounded-md border border-accent-line px-2.5 text-accent hover:bg-tint"
          onClick={() => onStartLayer(layerIndex + 1)}>Start Conv {layerIndex + 2} filters →</button>}
        {layerIndex > 0 && <button type="button" className="min-h-8 text-accent hover:underline"
          aria-label="Previous layer summary" onClick={() => onBrowseLayer(layerIndex - 1)}>← Conv {layerIndex} summary</button>}
        {!atLast && <button type="button" className="min-h-8 text-accent hover:underline"
          aria-label="Next layer summary" onClick={() => onBrowseLayer(layerIndex + 1)}>Conv {layerIndex + 2} summary →</button>}
        {atLast && images.imageKind === 'analysis' && (predictionLabel
          ? <div className="flex min-w-0 basis-full flex-wrap items-baseline gap-x-2">
              <span className="text-muted">Final decision</span>
              <a className="inline-flex min-h-8 min-w-0 items-center break-words text-sm text-accent underline" href="#prediction-results">{predictionLabel}</a>
            </div>
          : <a className="inline-flex min-h-8 items-center text-accent underline" href="#prediction-results">View prediction results →</a>)}
        {atLast && images.imageKind === 'example' && <span className="text-muted">Final convolution</span>}
      </div>
      {findings && findings.length > 1 && <details onToggle={event => setListOpen(event.currentTarget.open)}>
        <summary className="w-fit cursor-pointer py-1 text-xs font-semibold text-accent">Layer-by-layer findings</summary>
        {listOpen && <ol aria-label="Findings in convolution order" className="mt-1 max-h-56 overflow-auto rounded-lg border border-line">
          {findings.map((item, index) => <li key={item.name} className="border-b border-line last:border-0">
            <button type="button" onClick={() => onBrowseLayer(index)} aria-current={layerIndex === index ? 'step' : undefined}
              className={`flex w-full items-baseline gap-2 px-2 py-1.5 text-left text-xs hover:bg-tint ${layerIndex === index ? 'bg-tint text-ink' : 'text-body'}`}>
              <strong className="shrink-0">Conv {index + 1}</strong><span>{layerHeadline(item)}</span>
            </button>
          </li>)}
        </ol>}
      </details>}
    </section>
  )
}
