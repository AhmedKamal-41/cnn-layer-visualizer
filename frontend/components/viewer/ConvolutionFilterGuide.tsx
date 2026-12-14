'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import { getImageUrl, type ConvolutionLayer, type ConvolutionResult, type FilterGroup } from '@/lib/api'
import { getLayerFilterGroups } from '@/lib/convolution-groups'
import { getConvolutionOrder, getFilterOrderHref } from '@/lib/convolution-order'
import { loadFilterOrderCatalog, type FilterOrderCatalog } from '@/lib/filter-order-catalog'
import { recordedFilterOrder } from '@/lib/recorded-filter-order'
import { responseDescription } from '@/lib/filter-response'
import ActualFilterOrder from '@/components/models/ActualFilterOrder'
import FilterOrderExplanation from '@/components/models/FilterOrderExplanation'
import ReferenceFilterSequence from '@/components/models/ReferenceFilterSequence'
import styles from './ConvolutionFilterGuide.module.css'

const kindLabels = {
  reference: 'Reference match',
  learned: 'Learned pattern',
  operation: 'Layer operation',
}

function GroupEntry({ group, onSelectFilter }: { group: FilterGroup; onSelectFilter: (filter: number) => void }) {
  const [selected, setSelected] = useState(group.filter_indices[0])
  const count = group.filter_indices.length
  return (
    <li className="py-2 text-sm text-body">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <strong className="font-semibold text-ink">{group.label}</strong>
        <span className="text-xs text-muted">{kindLabels[group.kind]} · {count} {count === 1 ? 'filter' : 'filters'} · First seen at filter {group.filter_indices[0] + 1}</span>
      </div>
      <p className="mt-0.5 leading-snug">{group.explanation}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        {count > 1 && (
          <label className="flex items-center gap-1.5 text-xs text-muted">
            Choose filter
            <select aria-label={`Choose filter in ${group.label}`} value={selected}
              onChange={event => setSelected(Number(event.target.value))}
              className="min-h-7 rounded-md border border-outline bg-surface px-1.5 text-xs tabular-nums text-ink">
              {group.filter_indices.map(index => <option key={index} value={index}>{index + 1}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="min-h-7 rounded text-xs font-semibold text-accent underline"
          onClick={() => onSelectFilter(selected)}>View filter {selected + 1}</button>
      </div>
    </li>
  )
}

function LayerRow({ layer, index, expanded, onToggle, onSelectFilter }: {
  layer: ConvolutionLayer
  index: number
  expanded: boolean
  onToggle: () => void
  onSelectFilter: (filter: number) => void
}) {
  const panelId = useId()
  const groups = useMemo(() => [...getLayerFilterGroups(layer)].sort(
    (a, b) => a.filter_indices[0] - b.filter_indices[0]
  ), [layer])
  const filterCount = `${layer.output_channels} ${layer.output_channels === 1 ? 'filter' : 'filters'}`

  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={panelId}
        aria-describedby={`${panelId}-patterns`}
        aria-label={`Conv ${index + 1}, ${layer.name}, ${filterCount}`}
        className={`${styles.row} w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-tint focus-visible:bg-tint`}>
        <span className={`${styles.identity} min-w-0`}>
          <strong className="block font-semibold text-ink">Conv {index + 1}</strong>
          <span title={layer.name} className={`block font-mono text-xs text-muted ${expanded ? 'break-all' : 'truncate'}`}>
            {layer.name}
          </span>
        </span>
        <span id={`${panelId}-patterns`} className={`${styles.patterns} min-w-0 text-xs leading-snug text-body`}>
          {groups.slice(0, 2).map((group, groupIndex) => (
            <span key={group.label}>
              {groupIndex > 0 && ' · '}{group.label} <span className="whitespace-nowrap text-muted">× {group.filter_indices.length}</span>
            </span>
          ))}
          {groups.length > 2 && <span className="whitespace-nowrap text-accent"> · +{groups.length - 2} more</span>}
        </span>
        <span className={`${styles.count} whitespace-nowrap text-xs tabular-nums text-muted`}>{filterCount}</span>
        <span className={`${styles.arrow} text-accent`} aria-hidden="true">{expanded ? '▾' : '▸'}</span>
      </button>
      <div id={panelId} hidden={!expanded} className="px-2 pb-2.5">
        {expanded && (
          <ul className="divide-y divide-line rounded-lg border border-line bg-canvas px-2.5">
            {groups.map(group => <GroupEntry key={group.label} group={group} onSelectFilter={onSelectFilter} />)}
          </ul>
        )}
      </div>
    </li>
  )
}

export default function ConvolutionFilterGuide({ modelId, data, layerIndex, filterIndex, onSelectFilter, onViewFilter }: {
  modelId?: string
  data: ConvolutionResult
  layerIndex: number
  filterIndex: number
  onSelectFilter: (layer: number, filter: number) => void
  onViewFilter: (layer: number, filter: number) => void
}) {
  const [allLayers, setAllLayers] = useState(false)
  const [expandedLayer, setExpandedLayer] = useState<number | null>(null)
  const headingId = useId()
  const listId = useId()
  const { layers, reference_guide: references } = data
  const architecture = getConvolutionOrder(modelId)
  const [modelCatalog, setModelCatalog] = useState<FilterOrderCatalog>()
  useEffect(() => {
    if (!modelId || !architecture) return
    let active = true
    loadFilterOrderCatalog(modelId).then(result => {
      if (active) setModelCatalog(result)
    }).catch(() => {
      // All recorded filters remain available if the optional architecture data cannot be loaded.
    })
    return () => { active = false }
  }, [modelId, architecture])
  const catalog = useMemo(() => recordedFilterOrder(layers, modelId, modelCatalog), [layers, modelId, modelCatalog])
  const selectedLayer = layers[layerIndex]
  const start = allLayers ? 0 : Math.min(layerIndex, Math.max(0, layers.length - 2))
  const visibleLayers = allLayers ? layers : layers.slice(start, start + 2)

  return (
    <section id="convolution-filter-guide" aria-labelledby={headingId} tabIndex={-1}
      className={`${styles.guide} w-full scroll-mt-20 rounded-2xl border border-line bg-surface p-3 text-left sm:p-4`}>
      <h2 id={headingId} className="text-lg font-semibold tracking-tight text-ink">Filters by convolution</h2>
      <ActualFilterOrder catalog={catalog} layerIndex={layerIndex} filterIndex={filterIndex}
        onSelect={onSelectFilter} measuredDescription={responseDescription(selectedLayer, filterIndex)}
        images={{ imageKind: 'analysis', inputUrl: data.input_url, responseUrl: selectedLayer.response_sheet?.url,
          columns: selectedLayer.response_sheet?.columns, rows: selectedLayer.response_sheet?.rows, outputSize: selectedLayer.output_size }}
        selectedAction={<button type="button" className="min-h-8 text-xs font-semibold text-accent underline"
          onClick={() => onViewFilter(layerIndex, filterIndex)}>View filter result</button>} />
      {layers.some(layer => !layer.filter_groups?.length && !layer.interpretations?.length) && (
        <p className="mt-1 text-xs leading-snug text-muted">Some layers in this saved analysis have only operation details.{' '}
          <a href="/#get-started" className="font-medium text-accent underline">Run a new analysis</a> for current weight-pattern descriptions.</p>
      )}
      <details className="mt-2">
        <summary className="min-h-7 w-fit cursor-pointer content-center text-xs font-semibold text-accent hover:underline">Browse filters by pattern</summary>
        <ul id={listId} className={`mt-1 border-y border-line ${allLayers ? styles.fullList : ''}`}>
          {visibleLayers.map((layer, offset) => {
            const index = start + offset
            return <LayerRow key={index} layer={layer} index={index} expanded={expandedLayer === index}
              onToggle={() => setExpandedLayer(expandedLayer === index ? null : index)}
              onSelectFilter={filter => {
                setAllLayers(false)
                setExpandedLayer(null)
                onViewFilter(index, filter)
              }} />
          })}
        </ul>
        {layers.length > 2 && (
          <button type="button" className="min-h-7 rounded text-xs font-semibold text-accent hover:underline"
            aria-controls={listId} aria-expanded={allLayers} onClick={() => {
              setAllLayers(!allLayers)
              setExpandedLayer(null)
            }}>
            {allLayers ? 'Show nearby convolutions' : `Show all ${layers.length} convolutions`}
          </button>
        )}
      </details>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
        <details className={styles.glossary}>
          <summary className="min-h-7 cursor-pointer content-center text-xs font-semibold text-accent hover:underline">Why this order?</summary>
          <div className="mb-2 max-w-prose rounded-lg border border-line bg-canvas p-3">
            <FilterOrderExplanation architecture={architecture} />
            {architecture && modelId && <a href={getFilterOrderHref(modelId)} target="_blank" rel="noreferrer"
              className="mt-3 inline-block text-xs font-semibold text-accent underline">
              View {architecture.title} on the Models dashboard<span className="sr-only"> (opens in a new tab)</span>
            </a>}
          </div>
        </details>
        {!!references?.length && (
          <details className={styles.glossary}>
            <summary className="min-h-7 cursor-pointer content-center text-xs font-medium text-accent hover:underline">Reference filter guide</summary>
            <p className="mb-1 text-xs leading-snug text-muted">These are the patterns ConvLens checks for. A layer lists a reference match when its learned weights closely resemble that pattern.</p>
            <dl className="grid gap-x-4 gap-y-2 rounded-lg border border-line bg-canvas p-2.5 text-xs leading-snug sm:grid-cols-2">
              {references.map(reference => (
                <div key={reference.label}>
                  <dt className="font-semibold text-ink">{reference.label}</dt>
                  <dd className="mt-0.5 text-body">{reference.explanation}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
      {data.input_url && <ReferenceFilterSequence imageUrl={getImageUrl(data.input_url)} />}
    </section>
  )
}
