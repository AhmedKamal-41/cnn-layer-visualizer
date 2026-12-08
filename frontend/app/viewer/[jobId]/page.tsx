'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getJobStatus, JobResponse, getImageUrl } from '@/lib/api'
import NetworkDiagram from '@/components/NetworkDiagram'
import LayerPicker from '@/components/LayerPicker'
import LayerExplainer from '@/components/LayerExplainer'
import FeatureMapGrid from '@/components/FeatureMapGrid'
import GradCAMTimeline from '@/components/GradCAMTimeline'
import RightDetailsPanel from '@/components/RightDetailsPanel'
import ErrorBoundary from '@/components/ErrorBoundary'
import ComparePrediction from '@/components/viewer/ComparePrediction'
import MethodCitations from '@/components/viewer/MethodCitations'

export default function ViewerPage() {
  const params = useParams()
  const router = useRouter()
  const jobId = params?.jobId as string

  const [job, setJob] = useState<JobResponse | null>(null)
  const [selectedStage, setSelectedStage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const playIntervalRef = useRef<NodeJS.Timeout | null>(null)
  
  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current)
      }
    }
  }, [])

  // Fetch job status
  useEffect(() => {
    if (!jobId) return

    const fetchJob = async () => {
      try {
        const jobData = await getJobStatus(jobId)
        setJob(jobData)

      } catch (err) {
        console.error('Failed to fetch job:', err)
        setError(err instanceof Error ? err.message : 'Failed to load job')
      }
    }

    fetchJob()

    // Poll job status if job is queued or running
    const interval = setInterval(() => {
      if (job?.status === 'queued' || job?.status === 'running') {
        fetchJob()
      } else {
        clearInterval(interval)
      }
    }, 2000) // Poll every 2 seconds

    return () => clearInterval(interval)
  }, [jobId, job?.status, selectedStage])


  if (error) {
    return (
      <div className="min-h-screen bg-canvas">

        <div className="container mx-auto px-4 py-8">
          <div className="bg-danger-bg border border-danger rounded-lg p-6">
            <h1 className="text-2xl font-bold text-danger mb-2">Error</h1>
            <p className="text-danger">{error}</p>
            <button
              onClick={() => router.push('/')}
              className="mt-4 px-4 py-2 bg-action text-white rounded-lg hover:bg-action-hover"
            >
              Go Back Home
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-canvas">

        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent mx-auto mb-4"></div>
              <p className="text-muted">Loading job...</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const jobData = job as any
  const layers = job.status === 'succeeded' ? (jobData.layers || []) : []

  return (
    <div className="min-h-screen bg-canvas flex flex-col">

      <ErrorBoundary>
        <>
          {/* Top Section - Network Diagram */}
          {job.status === 'succeeded' && (
            <div className="bg-surface border-b">
              {(() => {
                const jobData = job as any
                const layers = jobData.layers || []
                const topPrediction = jobData.prediction?.topk?.[0]
                const inputImageUrl = jobData.input?.image_url
                
                return (
                  <NetworkDiagram
                    layers={layers}
                    selectedStage={selectedStage}
                    onLayerSelect={setSelectedStage}
                    inputImageUrl={inputImageUrl ? getImageUrl(inputImageUrl) : undefined}
                    predictionLabel={topPrediction?.class_name}
                    predictionProb={topPrediction?.prob}
                  />
                )
              })()}
            </div>
          )}

          {job.status === 'succeeded' && jobData.prediction?.topk?.[0] && (
            <ComparePrediction key={job.job_id} jobId={job.job_id} model={jobData.model} target={jobData.prediction.topk[0]} />
          )}

          {/* Main Content */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left Sidebar - Layers */}
            <div className="w-64 border-r bg-surface overflow-y-auto flex flex-col">
              {job.status === 'succeeded' && layers.length > 0 && (
                <>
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
                      onStageSelect={setSelectedStage}
                    />
                  </div>
                </>
              )}

              {/* Loading State */}
              {job.status !== 'succeeded' && (
                <div className="p-4">
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto mb-4"></div>
                    <p className="text-sm text-muted">Loading layers...</p>
                  </div>
                </div>
              )}
            </div>

            {/* Main Visualization Area */}
            <div className="flex-1 flex flex-col overflow-hidden bg-surface">
              {job.status === 'succeeded' ? (
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {/* If layer is selected, show layer details first */}
                  {selectedStage ? (
                    <>
                      {/* Layer Title and Description */}
                      {(() => {
                        const selectedLayer = layers.find((l: any) => l.stage === selectedStage)
                        return (
                          <LayerExplainer
                            layerName={selectedLayer?.name || null}
                            layerStage={selectedStage}
                          />
                        )
                      })()}

                      {/* Feature Maps Grid */}
                      <div>
                        <h2 className="text-xl font-semibold text-ink mb-4">Top Feature Maps</h2>
                        {(() => {
                          const selectedLayer = layers.find((l: any) => l.stage === selectedStage)
                          const layerName = selectedLayer?.name || selectedStage
                          return (
                            <div className="mb-4">
                              <h3 className="text-lg font-medium text-body mb-4">
                                Feature Maps: {layerName}
                              </h3>
                              <FeatureMapGrid job={job} selectedStage={selectedStage} />
                            </div>
                          )
                        })()}
                      </div>

                      {/* Grad-CAM below layer details */}
                      <div className="mt-8">
                        <GradCAMTimeline job={job} selectedStage={selectedStage} />
                      </div>

                      <MethodCitations />
                    </>
                  ) : (
                    /* If no layer selected, show Grad-CAM prominently in center */
                    <div className="flex flex-col items-center justify-center min-h-[400px]">
                      <div className="w-full max-w-4xl">
                        <GradCAMTimeline job={job} selectedStage={selectedStage} />
                      </div>
                      <div className="mt-8 text-center">
                        <p className="text-muted text-sm">
                          Want to dig deeper? The selected layer&apos;s feature maps appear below ↓
                        </p>
                      </div>
                      <div className="w-full max-w-4xl">
                        <MethodCitations />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent mx-auto mb-4"></div>
                    <p className="text-muted">{job.message || 'Processing...'}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Right Sidebar - Details */}
            {job.status === 'succeeded' && (
              <RightDetailsPanel
                job={job}
                selectedStage={selectedStage}
              />
            )}
          </div>
        </>
      </ErrorBoundary>
    </div>
  )
}
