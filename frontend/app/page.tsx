'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Footer from '@/components/Footer'
import LandingHero from '@/components/landing/LandingHero'
import ModelsDashboardPromo from '@/components/landing/ModelsDashboardPromo'
import RunInferenceSection from '@/components/landing/RunInferenceSection'
import { rememberJob } from '@/lib/recent-jobs'
import { createJob, getModels, Model } from '@/lib/api'

const HOW_STEPS = [
  {
    title: 'Upload Image',
    iconTone: 'bg-tint text-accent',
    desc: 'Upload any image you want to analyze.',
    icon: (
      <svg className="h-9 w-9" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
        />
      </svg>
    ),
  },
  {
    title: 'CNN Processing',
    iconTone: 'bg-analysis-tint text-analysis',
    desc: 'The CNN extracts features through multiple layers.',
    icon: (
      <svg className="h-9 w-9" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1H5a1 1 0 01-1-1v-3zM14 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1h-4a1 1 0 01-1-1v-3z" />
        <circle cx="7" cy="8.5" r="1" fill="currentColor" stroke="none" />
        <circle cx="17" cy="8.5" r="1" fill="currentColor" stroke="none" />
        <circle cx="7" cy="18" r="1" fill="currentColor" stroke="none" />
        <circle cx="17" cy="18" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    title: 'Visualization',
    iconTone: 'bg-copper-tint text-copper',
    desc: 'Explore feature maps and Grad-CAM heatmaps.',
    icon: (
      <svg className="h-9 w-9" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v14H4V5z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 12h16M12 5v14" opacity={0.5} />
        <circle cx="9" cy="9" r="1.5" fill="currentColor" />
        <circle cx="15" cy="15" r="2" fill="currentColor" opacity={0.6} />
      </svg>
    ),
  },
  {
    title: 'Prediction',
    iconTone: 'bg-analysis-tint text-analysis',
    desc: 'View the final prediction with confidence scores.',
    icon: (
      <svg className="h-9 w-9" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
]

export default function Home() {
  const router = useRouter()
  const [selectedModel, setSelectedModel] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [models, setModels] = useState<Model[]>([])
  const [isLoadingModels, setIsLoadingModels] = useState(true)
  const [modelsError, setModelsError] = useState<string | null>(null)

  const fetchModels = async () => {
    setIsLoadingModels(true)
    setModelsError(null)
    try {
      const modelsData = await getModels()
      setModels(modelsData)
    } catch (err) {
      console.error('Failed to fetch models:', err)
      setModelsError('Could not load models.')
    } finally {
      setIsLoadingModels(false)
    }
  }

  useEffect(() => {
    fetchModels()
  }, [])

  const handleAnalyze = async () => {
    if (!selectedFile || !selectedModel) {
      setError('Please select both an image and a model')
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const jobResponse = await createJob(selectedFile, selectedModel)
      const displayName = models.find(model => model.id === selectedModel)?.display_name || selectedModel
      rememberJob(jobResponse.job_id, displayName)
      router.push(`/viewer/${jobResponse.job_id}`)
    } catch (err) {
      console.error('Failed to create job:', err)
      setError(err instanceof Error ? err.message : 'Failed to create job. Please try again.')
      setIsSubmitting(false)
    }
  }

  const modelInfo: Record<string, { description: string; tags: string[] }> = {
    resnet18: {
      description: 'Lightweight and efficient, perfect for quick experiments.',
      tags: ['Fast', 'Lightweight', '18 layers'],
    },
    resnet50: {
      description: 'Deeper network with improved accuracy for complex patterns.',
      tags: ['Accurate', 'Deep', '50 layers'],
    },
    vgg16: {
      description: 'Classic architecture, great for learning CNN structure.',
      tags: ['Classic', 'Well-studied', '16 layers'],
    },
  }

  return (
    <div className="min-h-screen bg-surface">

      <main>
        <LandingHero />

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-20 bg-canvas/50 py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <h2 className="mb-4 text-3xl font-bold text-ink md:text-4xl">How It Works</h2>
              <p className="mx-auto max-w-2xl text-lg text-muted">
                Understand the process from image upload to visualization
              </p>
            </div>

            <div className="flex flex-col gap-10 md:hidden">
              {HOW_STEPS.map((step, idx) => (
                <div key={step.title} className="flex gap-4">
                  <div className={`flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-full ${step.iconTone}`}>
                    {step.icon}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Step {idx + 1}</p>
                    <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-base leading-relaxed text-muted">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:flex md:items-start md:justify-between md:gap-2">
              {HOW_STEPS.flatMap((step, idx) => [
                <div key={step.title} className="flex min-w-0 flex-1 flex-col items-center px-1 text-center">
                  <div className={`mb-4 flex h-20 w-20 items-center justify-center rounded-full ${step.iconTone}`}>
                    {step.icon}
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Step {idx + 1}</p>
                  <h3 className="mt-1 text-lg font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-muted">{step.desc}</p>
                </div>,
                idx < HOW_STEPS.length - 1 ? (
                  <div
                    key={`conn-${idx}`}
                    className="mt-10 hidden h-0.5 w-6 flex-shrink-0 self-start border-0 border-t-2 border-dashed border-accent-line bg-transparent md:block lg:w-10"
                    aria-hidden
                  />
                ) : null,
              ])}
            </div>
          </div>
        </section>

        {/* What You'll See */}
        <section id="features" className="scroll-mt-20 bg-surface py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <h2 className="mb-4 text-3xl font-bold text-ink md:text-4xl">What You&apos;ll See</h2>
              <p className="mx-auto max-w-2xl text-lg text-muted">
                Explore every layer of a CNN&apos;s decision-making process
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-accent-line hover:shadow-md hover:shadow-violet-400/10">
                <div className="mb-4 aspect-video overflow-hidden rounded-lg bg-inset">
                  <div className="grid h-full grid-cols-2 grid-rows-2 gap-1 p-1">
                    <div className="rounded-sm bg-gradient-to-br from-amber-400 to-rose-500" />
                    <div className="rounded-sm bg-gradient-to-br from-cyan-400 to-action" />
                    <div className="rounded-sm bg-gradient-to-br from-emerald-400 to-teal-600" />
                    <div className="rounded-sm bg-gradient-to-br from-violet-400 to-fuchsia-600" />
                  </div>
                </div>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-tint">
                  <svg className="h-6 w-6 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1H5a1 1 0 01-1-1v-3zM14 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1h-4a1 1 0 01-1-1v-3z"
                    />
                  </svg>
                </div>
                <h3 className="mb-3 text-xl font-bold text-ink">Feature Maps</h3>
                <p className="leading-relaxed text-muted">
                  See what each layer focuses on as the network processes your image through different levels of abstraction.
                </p>
              </div>

              <div className="rounded-xl border border-line bg-surface p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-accent-line hover:shadow-md hover:shadow-violet-400/10">
                <div className="mb-4 aspect-video overflow-hidden rounded-lg bg-action/5">
                  <img
                    src="/imgs/cat_gradcam.png"
                    alt="Example Grad-CAM heatmap visualization"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-copper-tint">
                  <svg className="h-6 w-6 text-copper" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <defs>
                      <linearGradient id="heatmapGradCard" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
                        <stop offset="50%" stopColor="currentColor" stopOpacity="0.6" />
                        <stop offset="100%" stopColor="currentColor" stopOpacity="1" />
                      </linearGradient>
                    </defs>
                    <rect x="3" y="3" width="18" height="18" rx="2" fill="url(#heatmapGradCard)" stroke="currentColor" strokeWidth="2" />
                    <circle cx="9" cy="9" r="1.5" fill="currentColor" />
                    <circle cx="15" cy="9" r="1.5" fill="currentColor" />
                    <circle cx="9" cy="15" r="1.5" fill="currentColor" />
                    <circle cx="15" cy="15" r="1.5" fill="currentColor" />
                  </svg>
                </div>
                <h3 className="mb-3 text-xl font-bold text-ink">Grad-CAM</h3>
                <p className="leading-relaxed text-muted">
                  Understand why the model predicted that class with heatmap visualizations showing the most important regions.
                </p>
              </div>

              <div className="rounded-xl border border-line bg-surface p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-accent-line hover:shadow-md hover:shadow-violet-400/10">
                <div className="mb-4 aspect-video overflow-hidden rounded-lg bg-canvas p-4">
                  <div className="flex h-full flex-col justify-center gap-2">
                    <div className="h-2.5 w-full max-w-full rounded bg-track">
                      <div className="h-full w-[94%] rounded bg-analysis" />
                    </div>
                    <div className="h-2.5 w-full max-w-full rounded bg-track">
                      <div className="h-full w-[4%] rounded bg-violet-500" />
                    </div>
                    <div className="h-2.5 w-full max-w-full rounded bg-track">
                      <div className="h-full w-[2%] rounded bg-amber-500" />
                    </div>
                  </div>
                </div>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-analysis-tint">
                  <svg className="h-6 w-6 text-analysis" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
                <h3 className="mb-3 text-xl font-bold text-ink">Prediction Breakdown</h3>
                <p className="leading-relaxed text-muted">
                  Track confidence scores and explore the top predicted classes with detailed probability breakdowns.
                </p>
              </div>
            </div>
          </div>
        </section>

        <ModelsDashboardPromo />

        <RunInferenceSection
          models={models}
          modelInfo={modelInfo}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          isLoadingModels={isLoadingModels}
          modelsError={modelsError}
          onRetryModels={fetchModels}
          selectedFile={selectedFile}
          onFileSelect={setSelectedFile}
          onAnalyze={handleAnalyze}
          isSubmitting={isSubmitting}
          jobError={error}
        />
      </main>

      <Footer />
    </div>
  )
}
