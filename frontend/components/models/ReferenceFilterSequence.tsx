'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { calculateSequence, referenceFilters, type PixelMap, type ReferenceFilter } from '@/lib/reference-sequence'

const sampleUrl = '/imgs/cat.png'
const firstStep = {
  gaussian: 'Nearby brightness values are averaged. Fine texture softens.',
  sobelX: 'Left-to-right brightness changes stand out, often along vertical edges.',
  sobelY: 'Top-to-bottom brightness changes stand out, often along horizontal edges.',
  magnitude: 'Horizontal and vertical brightness changes combine into one edge strength.',
}

function secondStep(first: ReferenceFilter, second: ReferenceFilter) {
  if (second === 'gaussian') {
    if (first === 'gaussian') return 'A second round of averaging softens detail over a wider area.'
    if (first === 'magnitude') return 'The blur spreads the edge strengths from Step 1 across nearby pixels.'
    return 'The blur averages the signed edge responses from Step 1. Nearby changes in opposite directions can cancel.'
  }
  const source = first === 'gaussian' ? 'the softened image'
    : first === 'magnitude' ? 'the edge strengths from Step 1' : 'the signed edge responses from Step 1'
  if (second === 'magnitude') return `Measures how strongly ${source} changes in any direction.`
  const direction = second === 'sobelX' ? 'left to right' : 'top to bottom'
  return `Shows where ${source} changes from ${direction}.`
}

function swapExplanation(first: ReferenceFilter, second: ReferenceFilter, changed: number, count: number) {
  if (first === second) return 'Both steps use the same filter, so swapping them repeats the same sequence.'
  if (first !== 'magnitude' && second !== 'magnitude') {
    return 'These two linear filters give the same final values in either order. Swap them to see which details each first step reveals.'
  }
  if (!changed) return 'Edge strength combines both directions before the next step. On this image the final maps look the same at this display scale.'
  const percent = Math.round(100 * changed / count)
  return `Edge strength combines both directions and loses their signs. Swapping these steps changes the final brightness at ${percent ? `about ${percent}%` : 'less than 1%'} of the displayed positions on this image.`
}

function readBrightness(image: HTMLImageElement): PixelMap {
  const shrink = Math.min(1, 176 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.round(image.naturalWidth * shrink)
  const height = Math.round(image.naturalHeight * shrink)
  if (width < 5 || height < 5) throw new Error('This preview is too small for two 3 × 3 filters.')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser could not draw the image preview.')
  context.fillStyle = 'white'
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  const rgba = context.getImageData(0, 0, width, height).data
  const values = new Float64Array(width * height)
  for (let pixel = 0; pixel < values.length; pixel++) {
    const start = pixel * 4
    values[pixel] = Math.round(0.2126 * rgba[start] + 0.7152 * rgba[start + 1] + 0.0722 * rgba[start + 2])
  }
  return { width, height, values }
}

function Preview({ label, map, scale, caption }: { label: string; map: PixelMap; scale: number; caption: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const rgba = context.createImageData(map.width, map.height)
    const gain = scale ? 255 / scale : 0
    for (let p = 0; p < map.values.length; p++) {
      const brightness = Math.round(Math.abs(map.values[p]) * gain)
      const start = p * 4
      rgba.data[start] = rgba.data[start + 1] = rgba.data[start + 2] = brightness
      rgba.data[start + 3] = 255
    }
    context.putImageData(rgba, 0, 0)
  }, [map, scale])
  return (
    <figure className="min-w-0">
      <canvas ref={canvas} role="img" aria-label={label} width={map.width} height={map.height}
        className="h-24 w-full rounded-md border border-line bg-canvas object-contain sm:h-32" />
      <figcaption className="mt-1 text-xs leading-snug text-body"><strong className="block text-ink">{label}</strong>{caption}</figcaption>
    </figure>
  )
}

function Picker({ label, value, onChange }: { label: string; value: ReferenceFilter; onChange: (filter: ReferenceFilter) => void }) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-semibold text-body">
      {label}
      <select value={value} onChange={event => onChange(event.target.value as ReferenceFilter)}
        className="min-w-0 rounded-md border border-outline bg-surface px-1.5 py-1.5 text-sm font-normal text-ink">
        {Object.entries(referenceFilters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )
}

function Experiment({ imageUrl }: { imageUrl?: string }) {
  const [first, setFirst] = useState<ReferenceFilter>('gaussian')
  const [second, setSecond] = useState<ReferenceFilter>('sobelX')
  const [useSample, setUseSample] = useState(false)
  const [input, setInput] = useState<PixelMap | null>(null)
  const [error, setError] = useState('')
  const source = useSample || !imageUrl ? sampleUrl : imageUrl
  useEffect(() => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      try {
        setInput(readBrightness(image))
      } catch {
        setError('This image could not be read for the filter experiment.')
      }
    }
    image.onerror = () => setError('This image could not be loaded for the filter experiment.')
    image.src = source
    return () => { image.onload = null; image.onerror = null }
  }, [source])
  const sequence = useMemo(() => input && calculateSequence(input, first, second), [input, first, second])
  return (
    <div className="mt-2 space-y-3 rounded-lg border border-line bg-surface p-3 text-sm text-body">
      <p>In this experiment, Step 2 takes the image made by Step 1. The trained model keeps its own filters and prediction.</p>
      {error ? <div role="status">
        {error}
        {source !== sampleUrl && <button type="button" className="ml-2 font-semibold text-accent underline"
          onClick={() => { setError(''); setUseSample(true) }}>Use the example photo</button>}
      </div> : !input || !sequence ? <p role="status">Loading image…</p> : <>
        <div className="flex flex-wrap items-end gap-2">
          <Picker label="First filter" value={first} onChange={setFirst} />
          <Picker label="Second filter" value={second} onChange={setSecond} />
          <button type="button" className="rounded-md border border-accent-line px-2.5 py-1.5 text-sm font-semibold text-accent hover:bg-tint"
            onClick={() => { setFirst(second); setSecond(first) }}>Swap order</button>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Preview label="Input brightness" map={input} scale={255}
            caption={source === sampleUrl ? 'Example cat photo, shown in grayscale.' : 'Your model input crop, shown in grayscale.'} />
          <Preview label="Step 1 result" map={sequence.middle} scale={sequence.scale} caption={referenceFilters[first]} />
          <Preview label="Step 2 result" map={sequence.final} scale={sequence.scale} caption={referenceFilters[second]} />
        </div>
        <div aria-live="polite" className="space-y-1 leading-snug">
          <p><strong>Step 1.</strong> {firstStep[first]}</p>
          <p><strong>Step 2.</strong> {secondStep(first, second)}</p>
          <p>{swapExplanation(first, second, sequence.changed, sequence.final.values.length)}</p>
        </div>
        <p className="text-xs leading-snug text-muted">Both result images use one brightness scale across both orders. Bright means a larger absolute response.
          Step 2 uses the original signed values. Each 3 × 3 step trims one pixel from each edge of this preview.</p>
      </>}
    </div>
  )
}

export default function ReferenceFilterSequence({ imageUrl }: { imageUrl?: string }) {
  const [opened, setOpened] = useState(false)
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function openLinkedExperiment() {
      if (!details.current || window.location.hash !== '#reference-filter-sequence') return
      details.current.open = true
      setOpened(true)
      details.current.scrollIntoView({ block: 'start' })
    }
    openLinkedExperiment()
    window.addEventListener('hashchange', openLinkedExperiment)
    return () => window.removeEventListener('hashchange', openLinkedExperiment)
  }, [])
  return (
    <details ref={details} id="reference-filter-sequence" className="mt-2 scroll-mt-20"
      onToggle={event => { if (event.currentTarget.open) setOpened(true) }}>
      <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-accent hover:underline">Try two reference filters in order</summary>
      {opened && <Experiment key={imageUrl ?? sampleUrl} imageUrl={imageUrl} />}
    </details>
  )
}
