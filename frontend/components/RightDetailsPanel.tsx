'use client'

import { JobResponse } from '@/lib/api'

interface RightDetailsPanelProps {
  job: JobResponse
  selectedStage: string | null
}

export default function RightDetailsPanel({ job, selectedStage }: RightDetailsPanelProps) {
  const jobData = job as any
  const predictions = jobData.prediction?.topk || []
  const selectedLayerData = jobData.layers?.find((l: any) => l.stage === selectedStage)

  const formatProbability = (prob: number) => {
    return `${(prob * 100).toFixed(2)}%`
  }

  return (
    <div className="min-w-0 border-t bg-surface lg:border-l lg:border-t-0">
      <div className="p-6 space-y-6">
        {/* Predictions Section */}
        <div>
          <h2 id="prediction-results" tabIndex={-1} className="mb-4 scroll-mt-20 text-lg font-semibold text-ink">Predictions</h2>
          {predictions.length > 0 ? (
            <div className="space-y-2">
              {predictions.map((pred: any, index: number) => (
                <div
                  key={pred.class_id || index}
                  className={`p-3 rounded-lg border ${
                    index === 0
                      ? 'bg-analysis-tint border-analysis/35'
                      : 'bg-canvas border-line'
                  }`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-sm font-medium text-ink">
                      {index + 1}. {pred.class_name || `Class ${pred.class_id}`}
                    </span>
                    <span className="text-sm font-semibold text-body">
                      {formatProbability(pred.prob)}
                    </span>
                  </div>
                  {pred.class_id !== undefined && (
                    <div className="text-xs text-muted mt-1">
                      ID: {pred.class_id}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted text-center py-4">
              No predictions available
            </div>
          )}
        </div>

        {/* Selected Layer Info */}
        {selectedLayerData && (
          <div>
            <h2 className="text-lg font-semibold text-ink mb-4">Layer Details</h2>
            <div className="space-y-3">
              <div>
                <span className="text-xs font-semibold text-muted uppercase tracking-wide">
                  Layer Name
                </span>
                <div className="mt-1 p-2 bg-canvas rounded border border-line">
                  <code className="text-sm text-ink font-mono">{selectedLayerData.name}</code>
                </div>
              </div>
              {selectedLayerData.shape && (
                <div>
                  <span className="text-xs font-semibold text-muted uppercase tracking-wide">
                    Shape
                  </span>
                  <div className="mt-1 p-2 bg-canvas rounded border border-line space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Channels:</span>
                      <span className="font-mono font-semibold text-ink">
                        {selectedLayerData.shape.c}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Height:</span>
                      <span className="font-mono font-semibold text-ink">
                        {selectedLayerData.shape.h}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Width:</span>
                      <span className="font-mono font-semibold text-ink">
                        {selectedLayerData.shape.w}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Job Info */}
        <div>
          <h2 className="text-lg font-semibold text-ink mb-4">Job Information</h2>
          <div className="space-y-2 text-sm">
            <div>
              <span className="font-medium text-body">Model:</span>{' '}
              <span className="text-muted">{jobData.model?.display_name || job.model_id}</span>
            </div>
            <div>
              <span className="font-medium text-body">Job ID</span>
              <code className="mt-1 block break-all text-xs text-muted">{job.job_id}</code>
            </div>
            {jobData.created_at && (
              <div>
                <span className="font-medium text-body">Created:</span>{' '}
                <span className="text-muted">
                  {new Date(jobData.created_at).toLocaleString()}
                </span>
              </div>
            )}
            {jobData.completed_at && (
              <div>
                <span className="font-medium text-body">Completed:</span>{' '}
                <span className="text-muted">
                  {new Date(jobData.completed_at).toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
