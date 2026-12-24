'use client'

import UploadDropzone from '@/components/UploadDropzone'
import { Model } from '@/lib/api'

export type ModelInfoMap = Record<string, { description: string; tags: string[] }>

export interface RunInferenceSectionProps {
  models: Model[]
  modelInfo: ModelInfoMap
  selectedModel: string | null
  onSelectModel: (id: string) => void
  isLoadingModels: boolean
  modelsError: string | null
  onRetryModels: () => void
  selectedFile: File | null
  onFileSelect: (file: File | null) => void
  onAnalyze: () => void
  isSubmitting: boolean
  jobError: string | null
}

export default function RunInferenceSection({
  models,
  modelInfo,
  selectedModel,
  onSelectModel,
  isLoadingModels,
  modelsError,
  onRetryModels,
  selectedFile,
  onFileSelect,
  onAnalyze,
  isSubmitting,
  jobError,
}: RunInferenceSectionProps) {
  const selectedModelData = models.find((m) => m.id === selectedModel)
  const selectedInfo = selectedModelData ? modelInfo[selectedModelData.id] : null
  const canAnalyze = Boolean(selectedFile && selectedModel && !isSubmitting)

  return (
    <section
      id="get-started"
      className="scroll-mt-20 bg-canvas/50 py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 text-center">
          <h2 className="mb-3 text-3xl font-bold text-ink md:text-4xl">Try it yourself</h2>
          <p className="mx-auto max-w-2xl text-lg text-muted">
            Pick a model, upload an image, then run analysis in one step
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-lg md:p-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10 lg:gap-12">
            {/* Left: models */}
            <div>
              <h3 className="mb-4 text-lg font-semibold text-ink">Choose a model</h3>
              {isLoadingModels ? (
                <div className="space-y-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-line bg-canvas p-4"
                    >
                      <div className="h-4 w-24 animate-pulse rounded bg-track" />
                      <div className="mt-3 h-3 w-full max-w-xs animate-pulse rounded bg-track" />
                    </div>
                  ))}
                </div>
              ) : modelsError ? (
                <div className="rounded-xl border border-warn bg-warn-bg p-6 text-center">
                  <p className="text-sm text-warn">{modelsError}</p>
                  <button
                    type="button"
                    onClick={onRetryModels}
                    className="mt-3 text-sm font-medium text-warn underline hover:text-warn"
                  >
                    Retry
                  </button>
                </div>
              ) : models.length === 0 ? (
                <div className="rounded-xl border border-line bg-canvas py-8 text-center">
                  <p className="text-sm text-muted">No models available. Check your backend connection.</p>
                </div>
              ) : (
                <div className="flex max-h-[min(420px,50vh)] flex-col gap-3 overflow-y-auto pr-1 md:max-h-none md:overflow-visible">
                  {models.map((model) => {
                    const info = modelInfo[model.id] || {
                      description: 'A powerful deep learning model for image classification.',
                      tags: ['Pre-trained', 'ImageNet'],
                    }
                    const isSelected = selectedModel === model.id
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => onSelectModel(model.id)}
                        className={`relative rounded-xl border-2 p-4 text-left transition-all focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 ring-offset-surface ${
                          isSelected
                            ? 'border-accent bg-tint shadow-md ring-2 ring-accent-line'
                            : 'border-line bg-surface hover:border-accent-line hover:shadow-sm'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-action shadow-md">
                            <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                        )}
                        <h4 className="pr-8 text-lg font-bold text-ink">{model.display_name}</h4>
                        <p className="mt-1 text-sm leading-relaxed text-muted">{info.description}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {info.tags.map((tag, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-inset px-2 py-0.5 text-xs font-medium text-body"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Right: upload */}
            <div>
              <h3 className="mb-4 text-lg font-semibold text-ink">Upload image</h3>
              <UploadDropzone onFileSelect={onFileSelect} selectedFile={selectedFile} />
            </div>
          </div>

          {selectedModelData && selectedInfo && (
            <div className="mt-8 rounded-xl border border-accent-line/60 bg-tint p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-accent">Selected model</p>
                  <p className="text-lg font-semibold text-ink">{selectedModelData.display_name}</p>
                  <p className="mt-1 text-sm text-body">{selectedInfo.description}</p>
                </div>
                <span className="text-sm text-muted">{selectedModelData.input_size.join(' × ')} px</span>
              </div>
            </div>
          )}

          <div className="mt-8 space-y-4">
            <button
              type="button"
              onClick={onAnalyze}
              disabled={!canAnalyze}
              className="flex w-full items-center justify-center rounded-lg bg-action py-4 px-6 text-lg font-semibold text-white transition-all hover:bg-action-hover hover:shadow-xl hover:shadow-violet-400/50 disabled:cursor-not-allowed disabled:bg-track disabled:text-muted disabled:hover:shadow-none active:scale-[0.98]"
            >
              {isSubmitting ? (
                <>
                  <svg
                    className="-ml-1 mr-3 h-5 w-5 animate-spin text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Analyzing...
                </>
              ) : (
                'Analyze Image'
              )}
            </button>

            <p className="text-center text-sm text-muted">
              Each IP address gets 15 runs per day, including new model comparisons. The limit resets at midnight UTC.
            </p>

            {!isLoadingModels &&
              !modelsError &&
              models.length > 0 &&
              (!selectedFile || !selectedModel) &&
              !isSubmitting && (
                <div className="rounded-lg border border-warn bg-warn-bg p-3">
                  <p className="text-sm text-warn">
                    <strong>Required:</strong> Select a model and an image to analyze.
                  </p>
                </div>
              )}

            {jobError && (
              <div role="alert" className="rounded-lg border border-danger bg-danger-bg p-4">
                <div className="flex">
                  <svg className="h-5 w-5 flex-shrink-0 text-danger" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <p className="ml-3 text-sm text-danger">{jobError}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
