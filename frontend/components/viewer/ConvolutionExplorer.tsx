'use client'

import { useRef, useState } from 'react'
import { getImageUrl, type ConvolutionLayer, type ConvolutionResult } from '@/lib/api'
import ConvolutionChannelSteps from './ConvolutionChannelSteps'
import ConvolutionFilterGuide from './ConvolutionFilterGuide'
import { JumpControl, navButton, Preview } from './ConvolutionControls'
import styles from './ConvolutionExplorer.module.css'

const positions = [
  'upper left', 'upper center', 'upper right',
  'middle left', 'center', 'middle right',
  'lower left', 'lower center', 'lower right',
]

function responseDescription(layer: ConvolutionLayer, filterIndex: number) {
  const peak = layer.peak_regions[filterIndex]
  if (peak === 0) return 'Every position in the filter result was zero for this image.'
  const sign = peak > 0 ? 'positive' : 'negative'
  if (layer.output_size.every(size => size === 1)) {
    return `This filter produced one ${sign} value for the whole feature map.`
  }
  if (Math.abs(peak) === 10) return `This filter produced the same ${sign} response across the entire map.`
  const location = `The strongest response was ${sign} in the ${positions[Math.abs(peak) - 1]}.`
  const area = layer.strong_area_percent?.[filterIndex]
  if (area == null) return location
  const fraction = area === 0 ? 'Less than 1%' : `About ${area}%`
  return `${location} ${fraction} of positions reached at least half that strength.`
}

function FilterResult({ data, layer, filterIndex, originalUrl }: {
  data: ConvolutionResult
  layer: ConvolutionLayer
  filterIndex: number
  originalUrl?: string
}) {
  const interpretation = layer.interpretations?.[filterIndex]
  const strongestInput = layer.kernel_inputs?.[filterIndex]
  const kernelSize = layer.kernel_size.join(' × ')
  const pooled = layer.response_sheet.tile_height < layer.output_size[0]
    || layer.response_sheet.tile_width < layer.output_size[1]
  return (
    <>
      <div className={styles.previewPair}>
        <Preview label="Input image" caption="Model input crop" url={data.input_url} />
        <Preview label="Combined filter result" caption={`${layer.output_size.join(' × ')} before activation`}
          url={layer.response_sheet.url} sheet={layer.response_sheet} tile={filterIndex} />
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
  const pointwise = layer.kernel_size.every(side => side === 1)
  const inputDescription = `${inputCount} input ${inputCount === 1 ? 'channel' : 'channels'}`
  const title = interpretation?.label ?? group?.label ?? (pointwise ? 'Pointwise channel weighting' : 'Learned spatial filter')
  const description = interpretation?.explanation ?? group?.explanation ?? (pointwise
    ? `This filter weights ${inputDescription} at each position.`
    : `This filter combines a ${layer.kernel_size.join(' × ')} patch from ${inputDescription} at each position.`)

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
  const channels = layer.input_channels / layer.groups
  const first = Math.floor(filter / (layer.output_channels / layer.groups)) * channels + 1
  let inputs = `each of the ${channels} input channels`
  if (rgb && channels === 3) inputs = 'each of the red, green and blue channels'
  else if (channels === 1) inputs = `input channel ${first}`
  else if (layer.groups > 1) inputs = `each connected input channel (${first} through ${first + channels - 1})`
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
  const layer = layers[layerIndex]
  const atLayerStart = filterIndex === 0
  const atLayerEnd = filterIndex === layer.output_channels - 1
  const atLastFilter = atLayerEnd && layerIndex === layers.length - 1
  const primaryButton = 'inline-flex min-h-9 items-center justify-center rounded-lg bg-action px-3 text-sm font-semibold text-white hover:bg-action-hover'

  function selectFilter(nextLayer: number, nextFilter: number) {
    setLayerIndex(nextLayer)
    setFilterIndex(nextFilter)
    setShowChannels(false)
  }

  function openGuideExample(nextLayer: number, nextFilter: number) {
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

  function next() {
    if (atLayerEnd) selectFilter(layerIndex + 1, 0)
    else selectFilter(layerIndex, filterIndex + 1)
  }

  return (
    <div className="w-full space-y-3">
      <ConvolutionFilterGuide modelId={modelId} data={data} layerIndex={layerIndex} onSelectFilter={openGuideExample} />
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
            {atLastFilter ? <a href="#prediction-results" className={primaryButton}>View prediction results →</a>
              : <button type="button" className={`${primaryButton} min-w-9 gap-1`} onClick={next}
                aria-label={atLayerEnd ? 'Next layer, first filter' : 'Next filter'}>
                <span className={styles.directionLabel}>{atLayerEnd ? 'Next layer' : 'Next filter'} </span>→
              </button>}
          </div>
        </div>
        <ReferenceShortcuts key={layerIndex} layer={layer} onJump={index => selectFilter(layerIndex, index)} />
        <span className="sr-only" aria-live="polite">
          Layer {layerIndex + 1} of {layers.length}, filter {filterIndex + 1} of {layer.output_channels}.
        </span>
        <FilterWalkthrough key={`${layerIndex}-${filterIndex}`} jobId={jobId} data={data} layerIndex={layerIndex}
          filterIndex={filterIndex} originalUrl={originalUrl} showChannels={showChannels}
          toggleChannels={() => setShowChannels(open => !open)} />
      </section>
    </div>
  )
}
