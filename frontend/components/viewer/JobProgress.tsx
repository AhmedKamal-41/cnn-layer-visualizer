'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { JobResponse } from '@/lib/api'
import { getConvolutionOrder, getFilterOrderHref } from '@/lib/convolution-order'
import { readRecentJobs } from '@/lib/recent-jobs'
import { layerHeadline, type LayerTakeaway } from '@/lib/layer-takeaway'
import LayerFindings from './LayerFindings'

const stages = [
  { key: 'model', label: 'Load model' },
  { key: 'preprocess', label: 'Prepare image' },
  { key: 'prediction', label: 'Predict classes' },
  { key: 'features', label: 'Extract feature maps' },
  { key: 'heatmaps', label: 'Generate heatmaps' },
  { key: 'saving', label: 'Save results' },
]

interface Props {
  jobId: string
  job: JobResponse | null
  unavailable: boolean
  reconnecting: boolean
}

function CompletedLayerFindings({ layers }: { layers: LayerTakeaway[] }) {
  const [pinned, setPinned] = useState<number | null>(null)
  const latest = layers.length - 1
  const pinnedPosition = layers.findIndex(layer => layer.layer_index === pinned)
  const position = pinnedPosition < 0 ? latest : pinnedPosition
  const layer = layers[position]
  const navClass = 'min-h-9 rounded-md border border-outline px-3 text-sm font-medium text-ink hover:bg-inset disabled:opacity-40'

  return (
    <section aria-label="What the layers found" className="mt-4 space-y-2 rounded-xl border border-line bg-canvas p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-base font-semibold text-ink">What the layers found</h3>
        <span className="text-xs text-muted">{layers.length} {layers.length === 1 ? 'layer complete' : 'layers complete'}</span>
      </div>
      <label className="block text-sm font-medium text-body">
        Browse completed convolutions
        <select aria-label="Browse completed convolutions" value={pinnedPosition < 0 ? 'latest' : String(layer.layer_index)}
          onChange={event => setPinned(event.target.value === 'latest' ? null : Number(event.target.value))}
          className="mt-1 block min-h-9 w-full min-w-0 rounded-md border border-outline bg-surface px-2 text-sm font-normal text-ink">
          <option value="latest">Follow latest (Conv {layers[latest].layer_index + 1})</option>
          {layers.map(item => (
            <option key={item.layer_index} value={item.layer_index}>Conv {item.layer_index + 1} · {layerHeadline(item)}</option>
          ))}
        </select>
      </label>
      <h4 className="break-words text-sm font-semibold text-ink">Conv {layer.layer_index + 1} · {layer.name}</h4>
      <LayerFindings takeaway={layer} />
      {layers.length > 1 && <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" aria-label="Previous layer" disabled={position === 0}
          onClick={() => setPinned(layers[position - 1].layer_index)} className={navClass}>← Previous layer</button>
        <button type="button" aria-label="Next layer" disabled={position === latest}
          onClick={() => setPinned(layers[position + 1].layer_index)} className={navClass}>Next layer →</button>
      </div>}
    </section>
  )
}

export default function JobProgress({ jobId, job, unavailable, reconnecting }: Props) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const [recentModelId, setRecentModelId] = useState<string>()
  useEffect(() => {
    const recent = readRecentJobs().find(entry => entry.id === jobId)
    setRecentModelId(typeof recent?.modelId === 'string' ? recent.modelId : undefined)
  }, [jobId])

  const modelId = job?.model?.id ?? job?.model_id ?? recentModelId
  const architecture = getConvolutionOrder(modelId)
  const current = stages.findIndex(stage => stage.key === job?.stage)
  const failed = job?.status === 'failed'
  const titles = { queued: 'Analysis queued', running: 'Analysis in progress', failed: 'Analysis failed', succeeded: 'Analysis complete' }
  const title = unavailable ? 'Analysis unavailable' : job ? titles[job.status] : 'Finding your analysis'
  const percent = typeof job?.progress === 'number' ? Math.max(0, Math.min(100, Math.round(job.progress))) : null

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  return (
    <main className="min-h-[calc(100svh-4rem)] bg-canvas px-4 py-9 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 text-body">
          {unavailable ? 'This job link is invalid or the analysis has expired.'
            : failed ? 'This run ended before the results were ready. You can start another analysis from the upload page.'
            : !job ? 'Checking the worker for the latest status…'
            : 'You can leave this page while the worker runs. Reopen this link to see progress or view results for 24 hours after completion.'}
        </p>
        {!unavailable && !failed && modelId && architecture && (
          <a href={getFilterOrderHref(modelId)} target="_blank" rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-accent-line bg-surface px-3 py-2 text-sm font-semibold text-accent hover:bg-tint">
            See why this model uses these filters <span aria-hidden="true">↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        {job && !unavailable && (
          <section aria-label="Analysis progress" className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">{job.model?.display_name || architecture?.title || modelId || 'Image analysis'}</h2>
              {percent !== null && <span className="font-mono text-sm font-medium text-analysis">{percent}%</span>}
            </div>
            {percent !== null && <div role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-2 overflow-hidden rounded-full bg-track">
              <div className="h-full rounded-full bg-analysis motion-safe:transition-[width]" style={{ width: percent + '%' }} />
            </div>}
            <p role="status" className={`mt-3 text-sm ${failed ? 'text-danger' : 'text-body'}`}>
              {job.message || (job.status === 'queued' ? 'Waiting for the worker.' : 'Reading the latest processing step.')}
            </p>
            {!!job.layer_takeaways?.length && <CompletedLayerFindings layers={job.layer_takeaways} />}
            <ol aria-label="Processing steps" className="mt-6 divide-y divide-line border-t border-line">
              {stages.map((stage, index) => {
                const active = index === current
                const done = index < current
                const status = active ? (failed ? 'Failed' : 'In progress') : done ? 'Done' : 'Pending'
                const tone = active ? (failed ? 'text-danger' : 'text-accent') : done ? 'text-analysis' : 'text-muted'
                return (
                  <li key={stage.key} aria-current={active ? 'step' : undefined} className={`flex items-center gap-3 py-3 text-sm ${tone}`}>
                    <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold">
                      {done ? '✓' : active && failed ? '!' : index + 1}
                    </span>
                    <span className={active ? 'font-semibold' : ''}>{stage.label}</span>
                    <span className="ml-auto text-right text-xs">{status}</span>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
        {reconnecting && !unavailable && <p role="status" className="mt-4 rounded-lg border border-warn bg-warn-bg p-3 text-sm text-warn">Connection interrupted. Reconnecting to your analysis…</p>}
        <div className="mt-6 rounded-xl border border-line bg-surface p-4">
          <div className="text-xs font-semibold text-muted">Job ID</div>
          <code className="mt-1 block break-all text-sm text-body">{jobId}</code>
          {copyState === 'manual' && <input aria-label="Job link to copy" readOnly value={window.location.href} onFocus={e => e.target.select()} className="mt-3 w-full rounded border border-line bg-canvas p-2 text-sm text-body" />}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold">
            {!unavailable && <button type="button" onClick={copyLink} className="min-h-10 text-accent hover:underline">{copyState === 'copied' ? 'Link copied' : 'Copy job link'}</button>}
            <Link href="/jobs" className="inline-flex min-h-10 items-center text-accent hover:underline">Recent analyses</Link>
            {(failed || unavailable) && <Link href="/#get-started" className="inline-flex min-h-10 items-center text-accent hover:underline">Analyze another image</Link>}
          </div>
        </div>
      </div>
    </main>
  )
}
