'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { JobResponse } from '@/lib/api'
import { getConvolutionOrder, getFilterOrderHref } from '@/lib/convolution-order'
import { readRecentJobs } from '@/lib/recent-jobs'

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
