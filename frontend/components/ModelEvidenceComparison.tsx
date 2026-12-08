'use client'

import { useState } from 'react'
import Image from 'next/image'
import data from '@/lib/mask-experiment.json'

type Variant = keyof typeof data.models.resnet50.variants
const variants: Variant[] = ['original', 'face', 'background']
const labels = { original: 'Original', face: 'Face covered', background: 'Background covered' }
const assets = '/imgs/mask-experiment/'

function formatChange(points: number) {
  const digits = Math.abs(points) < 0.1 ? 2 : 1
  return (points < 0 ? '−' : '+') + Math.abs(points).toFixed(digits) + ' pts'
}

export default function ModelEvidenceComparison({ initialVariant = 'original' }: { initialVariant?: Variant }) {
  const [variant, setVariant] = useState<Variant>(initialVariant)
  const [showMaps, setShowMaps] = useState(true)
  const { resnet50, mobilenet_v2 } = data.models
  const region = variant === 'original' ? null : data.regions[variant]
  const topA = resnet50.variants[variant].topClass
  const topB = mobilenet_v2.variants[variant].topClass

  return (
    <section id="model-evidence" aria-label="Compare model evidence" className="mt-6 scroll-mt-20 rounded-2xl border border-analysis/30 bg-analysis-tint/70 p-4 text-ink sm:p-6">
      <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Do both models see a tabby?</h2>
      <p className="mt-1 text-sm text-body">Switch the input to compare each model’s “{data.targetClass}” score with its own original score.</p>
      <div role="group" aria-label="Comparison input" className="my-4 flex flex-wrap gap-1.5">
        {variants.map(v => (
          <button type="button" key={v} aria-pressed={variant === v} onClick={() => setVariant(v)}
            className={'rounded-lg border px-3 py-2 text-sm font-semibold ' + (variant === v ? 'border-accent bg-action-hover text-white' : 'border-outline bg-surface text-body hover:border-accent')}>
            {labels[v]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {Object.values(data.models).map(model => {
          const result = model.variants[variant]
          const change = 100 * (result.score - model.variants.original.score)
          return (
            <figure key={model.name} className="min-w-0 rounded-xl border border-line bg-surface p-2.5 sm:p-4">
              <figcaption className="mb-2 font-bold">{model.name}</figcaption>
              <div className="relative mx-auto max-w-60">
                <Image unoptimized width={data.imageSize} height={data.imageSize}
                  src={assets + (showMaps ? result.overlay : 'original.webp')}
                  alt={model.name + ' · ' + labels[variant] + (showMaps ? ' · Grad-CAM for tabby' : ' · model input')}
                  className="h-auto w-full rounded-md" />
                {!showMaps && region && <span aria-hidden="true" className="absolute bg-[#808080]" style={{
                  top: 100 * region.top / data.imageSize + '%', left: 100 * region.left / data.imageSize + '%',
                  width: 100 * data.maskSize / data.imageSize + '%', height: 100 * data.maskSize / data.imageSize + '%',
                }} />}
              </div>
              <dl className="mt-3 text-sm">
                <dt className="text-muted">Tabby score</dt>
                <dd className="text-2xl font-bold tabular-nums text-analysis">{(result.score * 100).toFixed(1)}%</dd>
                <dd className="text-xs text-muted sm:text-sm">{variant === 'original' ? 'Baseline' : formatChange(change) + ' vs. original'}</dd>
                <dt className="mt-2 text-muted">Top prediction</dt>
                <dd className="font-semibold">{result.topClass}</dd>
              </dl>
            </figure>
          )
        })}
      </div>
      <p aria-live="polite" className="mt-4 font-semibold">{topA === topB ? 'Both models now predict “' + topA + '.”' : resnet50.name + ' predicts “' + topA + '” and ' + mobilenet_v2.name + ' predicts “' + topB + '.”'}</p>
      <button type="button" aria-pressed={showMaps} onClick={() => setShowMaps(!showMaps)} className="my-2 py-1 text-sm font-semibold text-accent underline underline-offset-4">{showMaps ? 'View inputs without heatmaps' : 'Show Grad-CAM heatmaps'}</button>
      <p className="text-xs leading-relaxed text-muted">Both maps explain “tabby,” even when another class ranks first. Warmer regions are stronger within each map. Each map has its own intensity scale.</p>
    </section>
  )
}
