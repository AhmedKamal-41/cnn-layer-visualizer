'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Footer from '@/components/Footer'
import LandingHero from '@/components/landing/LandingHero'
import PredictionWalkthrough from '@/components/landing/PredictionWalkthrough'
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
      rememberJob(jobResponse.job_id, displayName, selectedModel)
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

        <PredictionWalkthrough />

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
