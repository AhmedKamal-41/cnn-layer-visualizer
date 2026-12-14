'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { getImageUrl, type ConvolutionLayer, type ConvolutionResult } from '@/lib/api'
import { connectedInputs, filterPattern, responseDescription } from '@/lib/filter-response'
import { getConvolutionOrder } from '@/lib/convolution-order'
import { loadFilterOrderCatalog, type FilterOrderCatalog } from '@/lib/filter-order-catalog'
import { recordedFindings } from '@/lib/layer-takeaway'
import { recordedFilterOrder } from '@/lib/recorded-filter-order'
import LayerTakeawayPanel from './LayerTakeawayPanel'
import ConvolutionChannelSteps from './ConvolutionChannelSteps'
import FilterResponseComparison from './FilterResponseComparison'
import ConvolutionFilterGuide from './ConvolutionFilterGuide'
import { JumpControl, navButton, Preview } from './ConvolutionControls'
import styles from './ConvolutionExplorer.module.css'

function FilterResult({ data, layer, filterIndex, originalUrl }: {
  data: ConvolutionResult
  layer: ConvolutionLayer
  filterIndex: number
  originalUrl?: string
}) {
  const interpretation = layer.interpretations?.[filterIndex]
  const strongestInput = layer.kernel_inputs?.[filterIndex]
  const kernelSize = layer.kernel_size.join(' × ')
  const sheet = layer.response_sheet
  const pooled = sheet && (sheet.tile_height < layer.output_size[0] || sheet.tile_width < layer.output_size[1])
  return (
    <>
      <div className={styles.previewPair}>
        <Preview label="Input image" caption="Model input crop" url={data.input_url} />
        <Preview label="Combined filter result" caption={`${layer.output_size.join(' × ')} before activation`}
          url={sheet?.url} sheet={sheet} tile={filterIndex} />
      </div>
      <p className="mt-2 text-xs leading-snug text-muted">
        Gray is zero. Lighter is positive, darker is negative.
        {pooled && ' Nearby values are averaged for display. The peak is measured at full resolution.'}
      </p>
      {originalUrl && <a className="mt-1 inline-block text-xs font-medium text-accent underline" href={getImageUrl(originalUrl)} target="_blank" rel="noreferrer">View uncropped image</a>}

      {(interpretation || layer.kernel_sheet) && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-medium text-accent">
            {interpretation?.reference_url ? 'View weights and reference comparison' : 'View learned weights'}
          </summary>
          <div className={`mt-2 ${styles.previewPair}`}>
            {interpretation ? <Preview label="Learned RGB weights" caption={`${kernelSize} color kernel · gray is zero`}
              url={interpretation.kernel_url} pixelated />
              : layer.kernel_sheet && <Preview label="Learned weights" caption={strongestInput == null
                ? `${kernelSize} kernel slice`
                : `${kernelSize} slice for layer input ${strongestInput + 1}, which has the largest weight magnitude (RMS).`}
                url={layer.kernel_sheet.url} sheet={layer.kernel_sheet} tile={filterIndex} />}
            {interpretation?.reference_url && (
              <Preview label="Reference response" caption={interpretation.label} url={interpretation.reference_url} />
            )}
          </div>
          {interpretation?.reference_url && interpretation.similarity != null && (
            <p className="mt-2 text-xs leading-relaxed text-muted">The kernel similarity is {interpretation.similarity.toFixed(2)} on a 0–1 scale. Compare the reference response with the combined result above. Each uses its own brightness scale.</p>
          )}
        </details>
      )}
    </>
  )
}

function ReferenceShortcuts({ layer, onJump }: { layer: ConvolutionLayer; onJump: (filter: number) => void }) {
  const matches = new Map<string, { index: number; score: number }>()
  layer.interpretations?.forEach((item, index) => {
    if (!item.reference_url || item.similarity == null) return
    if (item.similarity > (matches.get(item.label)?.score ?? -1)) {
      matches.set(item.label, { index, score: item.similarity })
    }
  })
  if (!matches.size) return null
  return (
    <details className="mt-1.5">
      <summary className="cursor-pointer text-xs font-medium text-accent">Jump to a reference match</summary>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {Array.from(matches.entries()).sort((a, b) => a[1].index - b[1].index).map(([label, match]) => (
          <button key={match.index} type="button" onClick={() => onJump(match.index)}
            className="rounded-lg border border-accent-line bg-surface px-2.5 py-1.5 text-xs text-accent hover:bg-tint">
            Filter {match.index + 1} · {label}
          </button>
        ))}
      </div>
    </details>
  )
}

function FilterWalkthrough({ jobId, data, layerIndex, filterIndex, originalUrl, showChannels, toggleChannels }: {
  jobId: string
  data: ConvolutionResult
  layerIndex: number
  filterIndex: number
  originalUrl?: string
  showChannels: boolean
  toggleChannels: () => void
}) {
  const layer = data.layers[layerIndex]
  const interpretation = layer.interpretations?.[filterIndex]
  const group = layer.filter_groups?.find(item => item.filter_indices.includes(filterIndex))
  const inputCount = layer.input_channels / layer.groups
  const productsPerPosition = layer.kernel_size[0] * layer.kernel_size[1] * inputCount
  const strongestInput = layer.kernel_inputs?.[filterIndex]
  const { label: title, explanation: description } = filterPattern(layer, filterIndex, group)

  return (
    <div className={`${styles.filterBody} mt-2.5 border-t border-line pt-3`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="text-xs font-semibold text-analysis">Filter {filterIndex + 1} of {layer.output_channels}</p>
          {layer.channel_steps && (
            <button type="button" aria-expanded={showChannels} aria-controls="filter-channel-steps"
              className="min-h-9 rounded-lg border border-accent-line bg-surface px-3 text-sm font-semibold text-accent hover:bg-tint"
              onClick={toggleChannels}>
              {showChannels ? '← Back to filter result' : `See channel steps (${inputCount})`}
            </button>
          )}
        </div>
        <h3 className="mt-1 text-lg font-semibold tracking-tight text-ink">{title}</h3>
        <p className="mt-1 text-sm leading-snug text-body">
          {description}
          {strongestInput != null && (inputCount === 1
            ? ` Its input is layer channel ${strongestInput + 1}.`
            : ` Its weights are strongest overall on input channel ${strongestInput + 1}.`)}
        </p>
        <p className="mt-2.5 border-l-2 border-analysis pl-2.5 text-sm leading-snug text-ink">
          <strong>On this image</strong><br />{responseDescription(layer, filterIndex)}
        </p>
        <details className="mt-1.5 text-sm leading-snug text-body">
          <summary className="w-fit cursor-pointer py-1 text-xs font-semibold text-accent hover:underline">Why this response?</summary>
          <p className="mt-1">
            {filterInputDescription(layer, filterIndex, layerIndex === 0 && !!interpretation)}
            {' '}It multiplies each value by its learned weight.
            Adding {productsPerPosition === 1 ? 'that product' : `those ${productsPerPosition} products`} and any bias
            gives one value in output channel {filterIndex + 1}.
          </p>
        </details>
        {!layer.channel_steps && (
          <p className="mt-3 text-xs text-muted">
            <a className="font-medium text-accent underline" href="/#get-started">Run a new analysis</a> to see individual channel contributions.
          </p>
        )}
      </div>
      <div className="min-w-0">
        <div id="filter-channel-steps" hidden={!showChannels}>
          {showChannels && <ConvolutionChannelSteps jobId={jobId} layerIndex={layerIndex} filterIndex={filterIndex} layer={layer} />}
        </div>
        {!showChannels && <FilterResult data={data} layer={layer} filterIndex={filterIndex} originalUrl={originalUrl} />}
      </div>
    </div>
  )
}

function filterInputDescription(layer: ConvolutionLayer, filter: number, rgb: boolean) {
  const { count: channels, first, last } = connectedInputs(layer, filter)
  let inputs = `each of the ${channels} input channels`
  if (rgb && channels === 3) inputs = 'each of the red, green and blue channels'
  else if (channels === 1) inputs = `input channel ${first}`
  else if (layer.groups > 1) inputs = `each connected input channel (${first} through ${last})`
  const [height, width] = layer.kernel_size
  const samples = height === 1 && width === 1 ? 'one value' : `a ${height} × ${width} patch`
  return `For each position in the result, filter ${filter + 1} reads ${samples} from ${inputs}.`
}

export default function ConvolutionExplorer({ jobId, modelId, data, stagePath, originalUrl }: {
  jobId: string
  modelId?: string
  data: ConvolutionResult
  stagePath?: string
  originalUrl?: string
}) {
  const { layers } = data
  const [layerIndex, setLayerIndex] = useState(() => Math.max(0, layers.findIndex(layer =>
    layer.name === stagePath || (stagePath && layer.name.startsWith(stagePath + '.')))))
  const [filterIndex, setFilterIndex] = useState(0)
  const [showChannels, setShowChannels] = useState(false)
  const explorerRef = useRef<HTMLElement>(null)
  const checkpointRef = useRef<HTMLDivElement>(null)
  const [browsingSummaries, setBrowsingSummaries] = useState(false)
  const [modelCatalog, setModelCatalog] = useState<FilterOrderCatalog>()
  useEffect(() => {
    if (!modelId || !getConvolutionOrder(modelId)) return
    let active = true
    loadFilterOrderCatalog(modelId).then(result => {
      if (active) setModelCatalog(result)
    }).catch(() => {
      // Saved outputs remain available when optional branch information is unavailable.
    })
    return () => { active = false }
  }, [modelId])
  const catalog = useMemo(() => recordedFilterOrder(layers, modelId, modelCatalog), [layers, modelId, modelCatalog])
  const findings = useMemo(() => recordedFindings(layers, catalog), [layers, catalog])
  const layer = layers[layerIndex]
  const atLayerStart = filterIndex === 0
  const atLayerEnd = filterIndex === layer.output_channels - 1
  const primaryButton = 'inline-flex min-h-9 items-center justify-center rounded-lg bg-action px-3 text-sm font-semibold text-white hover:bg-action-hover'

  function selectFilter(nextLayer: number, nextFilter: number) {
    setBrowsingSummaries(false)
    setLayerIndex(nextLayer)
    setFilterIndex(nextFilter)
    setShowChannels(false)
  }

  function viewFilterResult(nextLayer: number, nextFilter: number) {
    selectFilter(nextLayer, nextFilter)
    requestAnimationFrame(() => {
      explorerRef.current?.focus({ preventScroll: true })
      explorerRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  function previous() {
    if (atLayerStart) selectFilter(layerIndex - 1, layers[layerIndex - 1].output_channels - 1)
    else selectFilter(layerIndex, filterIndex - 1)
  }

  function focusTakeaway() {
    checkpointRef.current?.focus({ preventScroll: true })
    checkpointRef.current?.scrollIntoView({ block: 'start' })
  }
  function next() {
    if (atLayerEnd) focusTakeaway()
    else selectFilter(layerIndex, filterIndex + 1)
  }

  return (
    <div className="w-full space-y-3">
      <ConvolutionFilterGuide modelId={modelId} data={data} catalog={catalog} findings={findings} layerIndex={layerIndex} filterIndex={filterIndex}
        onSelectFilter={selectFilter} onViewFilter={viewFilterResult} />
      <section ref={explorerRef} id="convolution-explorer" aria-label="Convolution explorer" tabIndex={-1}
        className={`${styles.explorer} w-full scroll-mt-20 rounded-2xl border border-line bg-canvas p-3 text-left sm:p-4`}>
        <h2 className="text-xl font-semibold tracking-tight text-ink">Convolution explorer</h2>
        <p className={`${styles.intro} text-sm text-muted`}>Layers follow execution order. Each filter produces one output channel.</p>

        <div className={`${styles.toolbar} mt-2.5`}>
          <label className={`${styles.layerPicker} text-sm font-semibold text-body`}>
            Layer
            <select aria-label="Convolution layer" className="min-h-9 min-w-0 flex-1 rounded-lg border border-outline bg-surface px-2 text-sm font-normal text-ink"
              value={layerIndex} onChange={event => selectFilter(Number(event.target.value), 0)}>
              {layers.map((item, index) => <option key={index} value={index}>{index + 1} of {layers.length} · {item.name}</option>)}
            </select>
          </label>
          <JumpControl key={layerIndex} label="Filter" index={filterIndex} count={layer.output_channels} onJump={index => selectFilter(layerIndex, index)} />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={`${navButton} min-w-9`} disabled={layerIndex === 0 && atLayerStart}
              onClick={previous} aria-label={atLayerStart && layerIndex > 0 ? 'Previous layer, last filter' : 'Previous filter'}>
              ←<span className={styles.directionLabel}> {atLayerStart && layerIndex > 0 ? 'Previous layer' : 'Previous filter'}</span>
            </button>
            <button type="button" className={`${primaryButton} min-w-9 gap-1`} onClick={next}
                aria-label={atLayerEnd ? 'View layer takeaway' : 'Next filter'}>
                <span className={styles.directionLabel}>{atLayerEnd ? 'Layer takeaway' : 'Next filter'} </span>{atLayerEnd ? '↓' : '→'}
              </button>
          </div>
        </div>
        <ReferenceShortcuts key={layerIndex} layer={layer} onJump={index => selectFilter(layerIndex, index)} />
        <span className="sr-only" aria-live="polite">
          Layer {layerIndex + 1} of {layers.length}, filter {filterIndex + 1} of {layer.output_channels}.
        </span>
        <FilterWalkthrough key={`${layerIndex}-${filterIndex}`} jobId={jobId} data={data} layerIndex={layerIndex}
          filterIndex={filterIndex} originalUrl={originalUrl} showChannels={showChannels}
          toggleChannels={() => setShowChannels(open => !open)} />
        {!showChannels && <FilterResponseComparison key={`comparison-${layerIndex}-${filterIndex}`} layer={layer}
          selected={filterIndex} firstLayer={layerIndex === 0} />}
        {(atLayerEnd || browsingSummaries) && <div className="mt-3 scroll-mt-20" ref={checkpointRef} tabIndex={-1}>
          <LayerTakeawayPanel catalog={catalog} findings={findings} layerIndex={layerIndex} atLayerEnd={atLayerEnd}
            images={{ imageKind: 'analysis', inputUrl: data.input_url, responseUrl: layer.response_sheet?.url,
              columns: layer.response_sheet?.columns, rows: layer.response_sheet?.rows, outputSize: layer.output_size }}
            onBrowseLayer={index => {
              selectFilter(index, 0)
              setBrowsingSummaries(true)
              requestAnimationFrame(focusTakeaway)
            }}
            onStartLayer={index => viewFilterResult(index, 0)} onInspect={filter => viewFilterResult(layerIndex, filter)} />
        </div>}
      </section>
    </div>
  )
}
