'use client'

import { ReactNode, useState } from 'react'
import { getImageUrl, type FilterSheet, type ConvolutionLayer, type ConvolutionResult } from '@/lib/api'

const positions = [
  'upper left', 'upper center', 'upper right',
  'middle left', 'center', 'middle right',
  'lower left', 'lower center', 'lower right',
]

function referenceExamples(layer: ConvolutionLayer) {
  const matches = new Map<string, { label: string; id: number; score: number }>()
  layer.interpretations?.forEach((filter, id) => {
    if (!filter.reference_url || filter.similarity == null) return
    if (filter.similarity > (matches.get(filter.label)?.score ?? -1)) {
      matches.set(filter.label, { label: filter.label, id, score: filter.similarity })
    }
  })
  return Array.from(matches.values()).sort((a, b) => b.score - a.score)
}

function responseDescription(layer: ConvolutionLayer, channel: number) {
  const peak = layer.peak_regions[channel]
  if (peak === 0) return 'This filter produced zero across the entire map for this image.'
  const sign = peak > 0 ? 'positive' : 'negative'
  if (layer.output_size[0] === 1 && layer.output_size[1] === 1) {
    return `This layer produces one value for the whole feature map. The response here is ${sign}.`
  }
  if (Math.abs(peak) === 10) return `This filter produced the same ${sign} response across the map.`
  return `A peak response occurs in the ${positions[Math.abs(peak) - 1]} of the map. Its sign is ${sign}.`
}

function FilterImage({ url, description, sheet, channel = 0 }: {
  url: string
  description: string
  sheet?: FilterSheet
  channel?: number
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  if (failedUrl === url) {
    return <span className="flex h-full items-center justify-center p-2 text-center text-xs text-muted">Preview unavailable</span>
  }
  return (
    // Use the original PNG so optimization cannot resample the scientific values or bleed between tiles.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={description}
      src={getImageUrl(url)}
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className="absolute inset-0 h-full w-full max-w-none object-contain"
      style={sheet ? {
        width: `${sheet.columns * 100}%`,
        height: `${sheet.rows * 100}%`,
        left: `${-(channel % sheet.columns) * 100}%`,
        top: `${-Math.floor(channel / sheet.columns) * 100}%`,
        objectFit: 'fill',
        imageRendering: 'pixelated',
      } : undefined}
    />
  )
}

function Preview({ label, caption, children, pixelated = false }: {
  label: string
  caption: string
  children: ReactNode
  pixelated?: boolean
}) {
  return (
    <figure className="min-w-0">
      <div className={`relative mx-auto aspect-square overflow-hidden rounded-lg border border-line bg-inset ${pixelated ? '[&_img]:[image-rendering:pixelated]' : ''}`}>
        {children}
      </div>
      <figcaption className="mt-2">
        <strong className="block text-sm font-semibold text-ink">{label}</strong>
        <span className="block text-xs leading-relaxed text-muted">{caption}</span>
      </figcaption>
    </figure>
  )
}

export default function ConvolutionExplorer({ data, stagePath, originalUrl }: {
  data: ConvolutionResult
  stagePath?: string
  originalUrl?: string
}) {
  const { layers } = data
  const [layerIndex, setLayerIndex] = useState(() => Math.max(0, layers.findIndex(layer =>
    layer.name === stagePath || (stagePath && layer.name.startsWith(stagePath + '.')))))
  const layer = layers[layerIndex]
  const examples = referenceExamples(layer)
  const [channel, setChannel] = useState(() => examples[0]?.id ?? 0)
  const interpretation = layer.interpretations?.[channel]
  const kernelInput = layer.kernel_inputs?.[channel]
  const inputCount = layer.input_channels / layer.groups
  const isPointwise = layer.kernel_size.every(side => side === 1)
  const title = interpretation?.label || (isPointwise ? 'Pointwise channel weighting' : 'Learned spatial filter')
  const pooled = layer.response_sheet.tile_height < layer.output_size[0]
    || layer.response_sheet.tile_width < layer.output_size[1]

  function selectFilter(nextLayer: number, nextChannel: number) {
    setLayerIndex(nextLayer)
    setChannel(nextChannel)
  }

  function step(direction: number) {
    const next = channel + direction
    if (next < 0) selectFilter(layerIndex - 1, layers[layerIndex - 1].output_channels - 1)
    else if (next >= layer.output_channels) selectFilter(layerIndex + 1, 0)
    else setChannel(next)
  }

  const navButton = 'min-h-10 rounded-lg border border-outline bg-surface px-3 text-sm font-medium text-ink hover:bg-inset disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <section id="convolution-explorer" aria-label="Convolution explorer" className="scroll-mt-20 w-full rounded-2xl border border-line bg-canvas p-4 text-left sm:p-5">
      <h2 className="text-xl font-semibold tracking-tight text-ink">Convolution explorer</h2>
      <p className="mt-1 text-sm text-muted">Follow a learned filter from its weights to its response on your image.</p>

      <label className="mt-5 block text-xs font-semibold text-body">
        Convolution layer
        <select className="mt-1 block min-h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm font-normal text-ink"
          value={layerIndex} onChange={event => {
            const index = Number(event.target.value)
            selectFilter(index, referenceExamples(layers[index])[0]?.id ?? 0)
          }}>
          {layers.map((item, index) => <option key={index} value={index}>{index + 1} of {layers.length} · {item.name}</option>)}
        </select>
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <form className="flex flex-wrap items-center gap-1.5" onSubmit={event => {
          event.preventDefault()
          const field = event.currentTarget.elements.namedItem('channel') as HTMLInputElement
          if (field.validity.valid) setChannel(field.valueAsNumber)
        }}>
          <label className="flex items-center gap-2 text-xs font-semibold text-body">
            Filter ID
            <input key={layerIndex + '-' + channel} type="number" name="channel" aria-label="Filter ID"
              min={0} max={layer.output_channels - 1} step={1} required defaultValue={channel}
              className="min-h-10 w-20 rounded-lg border border-outline bg-surface px-2 text-sm text-ink" />
          </label>
          <span className="text-xs text-muted">(0–{layer.output_channels - 1})</span>
          <button className={navButton} type="submit">Go</button>
        </form>
        <div className="flex gap-1">
          <button className={navButton} type="button" disabled={layerIndex === 0 && channel === 0}
            onClick={() => step(-1)} aria-label="Previous filter">← Previous</button>
          <button className={navButton} type="button" disabled={layerIndex === layers.length - 1 && channel === layer.output_channels - 1}
            onClick={() => step(1)} aria-label="Next filter">Next →</button>
        </div>
      </div>
      {examples.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted">Try a filter</span>
          {examples.map(({ label, id }) => (
            <button key={id} type="button" aria-pressed={channel === id} onClick={() => setChannel(id)}
              className="rounded-full border border-accent-line bg-surface px-2.5 py-1 text-xs text-accent hover:bg-tint aria-pressed:bg-tint">
              {label} · {id}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 border-t border-line pt-4" aria-live="polite">
        <p className="break-all font-mono text-xs text-analysis">{layer.name} · filter {channel}</p>
        <h3 className="mt-1 text-lg font-semibold text-ink">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-body">
          {interpretation?.explanation ?? (isPointwise
            ? `This filter weights ${inputCount} input feature ${inputCount === 1 ? 'channel' : 'channels'} at each position to produce one output channel.`
            : `This filter combines a ${layer.kernel_size.join(' × ')} neighborhood from ${inputCount} input feature ${inputCount === 1 ? 'channel' : 'channels'} at each position.`)}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>figure:last-child]:col-span-2 sm:[&>figure:last-child]:col-span-1">
        <Preview label="Original image" caption={interpretation ? 'Model input crop, shown before RGB normalization' : 'Original model crop for orientation'}>
          <FilterImage url={data.input_url} description="Original image cropped to the model input" />
        </Preview>
        <Preview label="Learned filter" pixelated caption={interpretation ? `${layer.kernel_size.join(' × ')} RGB weights` :
          `${layer.kernel_size.join(' × ')} weights · input channel ${kernelInput ?? 'unavailable'}`}>
          {interpretation ? <FilterImage url={interpretation.kernel_url} description={`RGB weights of filter ${channel}`} />
            : layer.kernel_sheet && <FilterImage url={layer.kernel_sheet.url} sheet={layer.kernel_sheet} channel={channel}
              description={`Learned weights of filter ${channel} from input channel ${kernelInput}`} />}
        </Preview>
        <Preview label="Filter response" caption={`${layer.output_size.join(' × ')} output · before activation`}>
          <FilterImage url={layer.response_sheet.url} sheet={layer.response_sheet} channel={channel} description={`Convolution response of filter ${channel}`} />
        </Preview>
      </div>
      <p className="mt-3 text-sm text-body">{responseDescription(layer, channel)}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {interpretation
          ? 'The kernel shows its red, green, and blue weights. Each color component is neutral at mid-gray.'
          : `The filter acts on earlier feature maps. The kernel preview shows the input slice with the largest weight magnitude (RMS).`}
        {' '}Response brightness shows the signed output on this filter’s own scale. Gray is zero, lighter is positive, and darker is negative.
        {pooled && ' Each preview pixel averages a region of the full response. The peak location is measured at full resolution.'}
      </p>
      {originalUrl && <a className="mt-2 inline-block text-xs font-medium text-accent underline" href={getImageUrl(originalUrl)} target="_blank" rel="noreferrer">View uncropped image</a>}

      {interpretation?.reference_url && interpretation.similarity != null && (
        <details key={layer.name + channel} className="mt-4 rounded-lg border border-line bg-surface p-3">
          <summary className="cursor-pointer text-sm font-semibold text-accent">Compare with the reference filter</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Preview label="Reference response" caption={interpretation.label}>
              <FilterImage url={interpretation.reference_url} description="Response of the matching classical filter on the model input" />
            </Preview>
            <Preview label="Model response" caption={`Learned filter ${channel}`}>
              <FilterImage url={layer.response_sheet.url} sheet={layer.response_sheet} channel={channel} description="Learned filter response for comparison" />
            </Preview>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">Kernel similarity {interpretation.similarity.toFixed(2)} on a 0–1 scale, measured from the weight patterns. The previews use independent brightness scales.</p>
        </details>
      )}
    </section>
  )
}
