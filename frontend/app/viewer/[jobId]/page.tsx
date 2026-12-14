'use client'

import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useParams } from 'next/navigation'
import { getJobStatus, JobResponse, JobUnavailableError, getImageUrl } from '@/lib/api'
import { markJobFinished, forgetJob } from '@/lib/recent-jobs'
import JobProgress from '@/components/viewer/JobProgress'
import NetworkDiagram from '@/components/NetworkDiagram'
import LayerPicker from '@/components/LayerPicker'
import ConvolutionExplorer from '@/components/viewer/ConvolutionExplorer'
import FeatureMapGrid from '@/components/FeatureMapGrid'
import GradCAMTimeline from '@/components/GradCAMTimeline'
import RightDetailsPanel from '@/components/RightDetailsPanel'
import ErrorBoundary from '@/components/ErrorBoundary'
import ComparePrediction from '@/components/viewer/ComparePrediction'
import MethodCitations from '@/components/viewer/MethodCitations'
import { useLabelMap } from '@/lib/useLabelMap'

export default function ViewerPage() {
  const params = useParams<{ jobId: string }>()
  return <JobViewer key={params.jobId} jobId={params.jobId} />
}

function JobViewer({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<JobResponse | null>(null)
  const topPrediction = job?.prediction?.topk?.[0]
  const recordedName = topPrediction?.class_name?.trim()
  const needsClassName = !!topPrediction && (!recordedName || /^(?:class_)?\d+$/i.test(recordedName))
  const classNames = useLabelMap(needsClassName)
  const predictionLabel = needsClassName ? classNames?.[String(topPrediction.class_id)] : recordedName
  const [selectedStage, setSelectedStage] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)
  const playIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const resultsReady = job?.status === 'succeeded'

  // The progress screen and the finished analysis share a URL. Set the
  // opening position when the viewer mounts and when the results replace progress.
  useLayoutEffect(() => {
    const hash = window.location.hash
    const target = resultsReady && hash ? document.getElementById(hash.slice(1)) : null
    if (target) {
      target.scrollIntoView()
    } else {
      window.scrollTo(0, 0)
    }
  }, [resultsReady])
  
  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current)
      }
    }
  }, [])

  useEffect(() => {
    let stopped = false
    let failures = 0
    let timer: ReturnType<typeof setTimeout>
    let request: AbortController | null = null

    async function refresh() {
      if (stopped || request || document.visibilityState === 'hidden') return
      clearTimeout(timer)
      const controller = new AbortController()
      request = controller
      const timeout = setTimeout(() => controller.abort(), 15000)
      try {
        const latest = await getJobStatus(jobId, controller.signal)
        if (stopped) return
        setJob(latest)
        setReconnecting(false)
        failures = 0
        if (latest.status === 'succeeded' || latest.status === 'failed') {
          stopped = true
          markJobFinished(jobId, latest.expires_at)
          return
        }
      } catch (error) {
        if (stopped) return
        if (error instanceof JobUnavailableError) {
          stopped = true
          setUnavailable(true)
          forgetJob(jobId)
          return
        }
        setReconnecting(true)
        failures += 1
      } finally {
        clearTimeout(timeout)
        request = null
      }
      if (!stopped) timer = setTimeout(refresh, Math.min(1500 * 2 ** failures, 15000))
    }

    refresh()
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stopped = true
      clearTimeout(timer)
      request?.abort()
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [jobId])

  if (unavailable || !job || job.status !== 'succeeded') {
    return <JobProgress jobId={jobId} job={job} unavailable={unavailable} reconnecting={reconnecting} />
  }

  const jobData = job as any
  const layers = jobData.layers || []
  const selectedLayer = layers.find((layer: { stage: string }) => layer.stage === selectedStage)
  const convolution = job.convolution
  const model = job.model ?? (job.model_id ? { id: job.model_id, display_name: job.model_id } : undefined)
  const explorer = convolution?.layers.length ? (
    <ConvolutionExplorer
      key={selectedStage || 'all'}
      data={convolution}
      jobId={job.job_id}
      modelId={model?.id}
      predictionLabel={predictionLabel}
      stagePath={selectedLayer?.name}
      originalUrl={jobData.input?.image_url}
    />
  ) : (
    <p className="rounded-lg border border-line bg-canvas p-3 text-sm text-muted">
      This saved analysis contains stage feature maps.{' '}
      <a href="/#get-started" className="font-medium text-accent underline">Run a new analysis</a> to trace individual convolution filters.
    </p>
  )

  return (
    <div className="min-h-screen bg-canvas flex flex-col">

      <ErrorBoundary>
        <>
          {/* Top Section - Network Diagram */}
          <div className="bg-surface border-b">
            <NetworkDiagram
              layers={layers}
              selectedStage={selectedStage}
              onLayerSelect={setSelectedStage}
              inputImageUrl={jobData.input?.image_url ? getImageUrl(jobData.input.image_url) : undefined}
              predictionLabel={predictionLabel}
            />
            {convolution?.layers.length ? (
              <a href="#convolution-filter-guide" className="mx-4 mb-3 inline-flex min-h-10 items-center rounded-lg border border-outline bg-canvas px-3 text-sm font-semibold text-accent hover:bg-tint">
                Explore convolution filters
              </a>
            ) : null}
          </div>

          {topPrediction && model && (
            <ComparePrediction key={job.job_id} jobId={job.job_id} model={model} target={topPrediction} />
          )}

          {/* Main Content */}
          <div className="grid min-w-0 flex-1 grid-cols-1 content-start lg:grid-cols-[14rem_minmax(0,1fr)_16rem] xl:grid-cols-[16rem_minmax(0,1fr)_20rem]">
            {/* Left Sidebar - Layers */}
            <aside className="min-w-0 border-b bg-surface lg:border-b-0 lg:border-r">
              {layers.length > 0 && (
                <>
                  <button
                    type="button"
                    aria-controls="viewer-layer-picker"
                    aria-expanded={layersOpen}
                    onClick={() => setLayersOpen(open => !open)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-accent lg:hidden"
                  >
                    {layersOpen ? 'Hide layers' : 'Choose a layer'}
                    <span className="truncate text-muted">{selectedStage}</span>
                  </button>
                  <div id="viewer-layer-picker" className={layersOpen ? 'block' : 'hidden lg:block'}>
                  {/* Play Button */}
                  <div className="p-4 border-b">
                    <button
                      onClick={() => {
                        if (isPlaying) {
                          // Stop playing
                          if (playIntervalRef.current) {
                            clearInterval(playIntervalRef.current)
                            playIntervalRef.current = null
                          }
                          setIsPlaying(false)
                        } else {
                          // Start playing
                          setIsPlaying(true)
                          let currentIndex = layers.findIndex((l: any) => l.stage === selectedStage)
                          if (currentIndex === -1) currentIndex = 0
                          
                          const interval = setInterval(() => {
                            if (currentIndex < layers.length) {
                              setSelectedStage(layers[currentIndex].stage || null)
                              currentIndex++
                            } else {
                              clearInterval(interval)
                              playIntervalRef.current = null
                              setIsPlaying(false)
                            }
                          }, 2000)
                          
                          // Store interval in ref for cleanup
                          playIntervalRef.current = interval
                        }
                      }}
                      className={`w-full px-4 py-2 rounded-lg transition-colors flex items-center justify-center gap-2 ${
                        isPlaying
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-action text-white hover:bg-action-hover'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <svg
                            className="w-4 h-4"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
                          </svg>
                          Stop
                        </>
                      ) : (
                        <>
                          <svg
                            className="w-4 h-4"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                          Play
                        </>
                      )}
                    </button>
                  </div>

                  {/* Layer Picker */}
                  <div className="flex-1">
                    <LayerPicker
                      layers={layers}
                      selectedStage={selectedStage}
                      onStageSelect={stage => {
                        setSelectedStage(stage)
                        setLayersOpen(false)
                      }}
                    />
                  </div>
                  </div>
                </>
              )}
            </aside>

            {/* Main Visualization Area */}
            <div className="min-w-0 bg-surface">
              <div className="space-y-6 p-4 sm:p-6">
                  {/* If layer is selected, show layer details first */}
                  {selectedStage ? (
                    <>
                      {explorer}
                      <details key={`maps-${selectedStage}`} className="rounded-lg border border-line bg-surface p-3" open={!convolution?.layers.length}>
                        <summary className="cursor-pointer text-sm font-semibold text-accent">Stage feature maps · {selectedLayer?.name || selectedStage}</summary>
                        <FeatureMapGrid job={job} selectedStage={selectedStage} />
                      </details>
                      {/* Grad-CAM below layer details */}
                      <div className="mt-8">
                        <GradCAMTimeline job={job} predictionLabel={predictionLabel} />
                      </div>

                      <MethodCitations />
                    </>
                  ) : (
                    /* If no layer selected, show Grad-CAM prominently in center */
                    <div className="flex flex-col items-center justify-center min-h-[400px]">
                      <div className="w-full max-w-4xl">
                        <GradCAMTimeline job={job} predictionLabel={predictionLabel} />
                      </div>
                      <div className="mt-6 w-full max-w-4xl">{explorer}</div>
                      <div className="w-full max-w-4xl">
                        <MethodCitations />
                      </div>
                    </div>
                  )}
                </div>
            </div>

            {/* Right Sidebar - Details */}
            <RightDetailsPanel job={job} selectedStage={selectedStage} />
          </div>
        </>
      </ErrorBoundary>
    </div>
  )
}
