'use client'

import Image from 'next/image'
import ModelEvidenceComparison from '@/components/ModelEvidenceComparison'
import { useRef, useState } from 'react'
import experiment from '@/lib/mask-experiment.json'

type Region = keyof typeof experiment.regions
const regions: Region[] = ['face', 'background']
const labels = { face: 'Face', background: 'Background' }
const original = '/imgs/mask-experiment/original.webp'
const primary = experiment.models.resnet50
const originalScore = primary.variants.original.score
const overlay = '/imgs/mask-experiment/' + primary.variants.original.overlay
const { targetClass, imageSize, maskSize } = experiment

function percent(score: number) {
  return (score * 100).toFixed(1) + '%'
}

function regionStyle(region: Region) {
  const { left, top } = experiment.regions[region]
  return {
    left: 100 * left / imageSize + '%',
    top: 100 * top / imageSize + '%',
    width: 100 * maskSize / imageSize + '%',
    height: 100 * maskSize / imageSize + '%',
  }
}

function change(region: Region) {
  return 100 * (primary.variants[region].score - originalScore)
}

export default function MaskExperiment() {
  const [guess, setGuess] = useState<Region | null>(null)
  const [view, setView] = useState<'heatmap' | 'compare' | null>(null)
  const heatmap = view === 'heatmap'
  const firstChoice = useRef<HTMLButtonElement>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const faceChange = Math.abs(change('face'))
  const backgroundChange = Math.abs(change('background'))
  const winner = faceChange >= backgroundChange ? 'face' : 'background'

  function choose(region: Region) {
    setGuess(region)
    requestAnimationFrame(() => resultHeading.current?.focus({ preventScroll: true }))
  }

  function replay() {
    setGuess(null)
    setView(null)
    requestAnimationFrame(() => firstChoice.current?.focus({ preventScroll: true }))
  }

  return (
    <section id="experiment" aria-labelledby="experiment-title" className="scroll-mt-16 border-b border-indigo-100 bg-gradient-to-br from-white via-indigo-50/60 to-violet-50 px-4 py-8 text-slate-900 sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="grid gap-6 sm:grid-cols-[1.15fr_1fr] sm:items-center sm:gap-x-12">
          <div>
            <p className="mb-3 text-sm font-semibold text-indigo-700">{primary.name} · ImageNet</p>
            <h1 id="experiment-title" className="max-w-xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Which part of this photo changes the prediction more?</h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">The model’s first guess is “{targetClass}.” Pick the region you think will change its score more when covered.</p>
          </div>
          <figure className="mx-auto w-full max-w-[15rem] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm sm:col-start-2 sm:row-span-2 sm:max-w-[22rem]">
            <div className="relative">
              <Image src={original} alt="A striped kitten sitting on pale gravel" width={imageSize} height={imageSize} priority unoptimized className="block h-auto w-full" />
              {regions.map(region => (
                <span key={region} style={regionStyle(region)} className="absolute rounded-sm border-2 border-white shadow-[0_0_0_1px_#29235a]">
                  {!guess && <button type="button" aria-label={'Pick ' + labels[region].toLowerCase() + ' on the photo'} onClick={() => choose(region)} className="absolute inset-0 cursor-pointer rounded-sm hover:bg-white/20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-400" />}
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 bg-indigo-950 px-1 text-[10px] font-semibold text-white sm:text-xs">{labels[region]}</span>
                </span>
              ))}
            </div>
            <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-700 sm:text-sm">
              <span>Original prediction</span>
              <strong>{targetClass} · {percent(originalScore)}</strong>
            </figcaption>
          </figure>
          <div className="sm:col-start-1">
            {!guess ? (
              <div role="group" aria-label="Pick a region" className="flex flex-wrap gap-3">
                {regions.map(region => (
                  <button key={region} ref={region === 'face' ? firstChoice : undefined} type="button" onClick={() => choose(region)} className="rounded-lg border border-indigo-700 bg-white px-5 py-3 font-semibold text-indigo-800 transition hover:bg-indigo-700 hover:text-white focus-visible:outline-indigo-700">
                    {region === 'face' ? 'Cover the face' : 'Cover the background'}
                  </button>
                ))}
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-indigo-700">Your guess · {labels[guess]}</p>
                <h2 ref={resultHeading} tabIndex={-1} className="mt-1 text-2xl font-bold tracking-tight outline-none">{faceChange === backgroundChange ? 'Both masks changed the score equally.' : 'Covering the ' + winner + ' changed it more.'}</h2>
                <p className="mt-2 text-slate-700">Compare the model’s score for “{targetClass}” across the three images below.</p>
              </div>
            )}
          </div>
        </div>
        {guess && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:mt-10 sm:p-6">
            <div className="grid grid-cols-3 gap-2 sm:gap-5">
              {(['original', ...regions] as const).map(variant => (
                <figure key={variant} className="min-w-0">
                  <div className="relative overflow-hidden rounded-lg">
                    <Image src={original} width={imageSize} height={imageSize} unoptimized alt={variant === 'original' ? 'Unedited model input' : labels[variant] + ' covered by a gray square'} className="block h-auto w-full" />
                    {variant !== 'original' && <span aria-hidden="true" className="absolute bg-[#808080]" style={regionStyle(variant)} />}
                  </div>
                  <figcaption className="pt-2">
                    <span className="block text-xs font-semibold text-slate-600 sm:text-base">{variant === 'original' ? 'Original' : labels[variant] + ' covered'}</span>
                    <strong className="block text-xl tabular-nums sm:text-3xl">{percent(variant === 'original' ? originalScore : primary.variants[variant].score)}</strong>
                    <span className="block text-xs text-slate-600 sm:text-sm">{variant === 'original' ? 'Baseline' : (change(variant) > 0 ? '+' : '−') + Math.abs(change(variant)).toFixed(1) + ' pts'}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-4 text-sm text-slate-600">Both gray squares cover the same area. Scores were computed in advance from these three images.</p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-indigo-700">
              <button type="button" aria-expanded={heatmap} aria-controls="experiment-heatmap" onClick={() => setView(heatmap ? null : 'heatmap')} className="py-2 underline underline-offset-4">{heatmap ? 'Hide heatmap' : 'Show heatmap'}</button>
              <button type="button" aria-expanded={view === 'compare'} aria-controls="model-comparison" onClick={() => setView(view === 'compare' ? null : 'compare')} className="py-2 underline underline-offset-4">{view === 'compare' ? 'Hide model comparison' : 'Compare with MobileNet V2'}</button>
              <button type="button" onClick={replay} className="py-2 underline underline-offset-4">Try again</button>
              <a href="#get-started" className="py-2 underline underline-offset-4">Analyze your own photo</a>
            </div>
            <div id="model-comparison" hidden={view !== 'compare'}>
              {view === 'compare' && <ModelEvidenceComparison initialVariant={guess} />}
            </div>
            <div id="experiment-heatmap" hidden={!heatmap}>
              {heatmap && (
                <figure className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 p-3">
                  <Image src={overlay} alt="Grad-CAM overlay for the original tabby prediction" width={imageSize} height={imageSize} unoptimized className="w-36 rounded-lg" />
                  <figcaption className="max-w-sm text-sm text-slate-700">Grad-CAM on the original photo. Warmer regions contributed more strongly to the model’s “{targetClass}” score in its last convolutional layer.</figcaption>
                </figure>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
