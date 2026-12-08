'use client'

import { useEffect, useState } from 'react'
import { comparePrediction, PredictionComparison } from '@/lib/api'

interface Props {
  jobId: string
  model: { id: string; display_name: string }
  target: { class_id: number; class_name: string; prob: number }
}

export default function ComparePrediction({ jobId, model, target }: Props) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<PredictionComparison | null>(null)
  const [error, setError] = useState('')
  const secondModel = model.id === 'mobilenet_v2' ? 'ResNet-50' : 'MobileNet V2'

  useEffect(() => {
    if (!attempt) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function load(start: boolean) {
      try {
        const response = await comparePrediction(jobId, start, controller.signal)
        if (controller.signal.aborted) return
        if (response.status === 'failed') throw new Error('The comparison failed. You can retry it.')
        setResult(response)
        if (response.status !== 'succeeded') timer = setTimeout(() => load(false), 1500)
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load the comparison.')
      }
    }
    load(true)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [attempt, jobId])

  const finished = result?.status === 'succeeded' && result.target_score !== null && result.top_prediction
  return (
    <section aria-label="Second model prediction" className="border-b border-indigo-100 bg-indigo-50 px-4 py-5 text-slate-900">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-lg font-semibold">Does another model agree?</h2>
        <p className="mt-1 text-sm">{model.display_name} predicted “{target.class_name}” with a score of {(100 * target.prob).toFixed(1)}%.</p>
        {!finished && <button type="button" disabled={attempt > 0 && !error} onClick={() => { setError(''); setAttempt(attempt + 1) }}
          className="my-2 rounded-lg border border-indigo-700 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 disabled:opacity-60">
          {error ? 'Retry comparison' : 'Compare with ' + secondModel}
        </button>}
        <div aria-live="polite" className="text-sm">
          {error ? error : finished && result.top_prediction && result.target_score !== null ? (
            <p className="mt-2"><strong>{secondModel} {result.top_prediction.class_id === target.class_id ? 'agrees' : 'disagrees'}.</strong> Its top prediction is “{result.top_prediction.class_name}” ({(100 * result.top_prediction.prob).toFixed(1)}%). Its score for “{target.class_name}” is {(100 * result.target_score).toFixed(1)}%.</p>
          ) : attempt > 0 ? (result?.status === 'running' ? 'Scoring your photo…' : 'Waiting for the comparison…') : 'Compare the scores on this same photo with one additional prediction.'}
        </div>
      </div>
    </section>
  )
}
