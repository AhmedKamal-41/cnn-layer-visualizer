/**
 * Backend API client using fetch()
 */

import type { LayerTakeaway } from './layer-takeaway'

// Get API base URL from environment or use relative path for local dev
// Next.js replaces NEXT_PUBLIC_* variables at build time with their actual values
declare const process: {
  env: {
    NEXT_PUBLIC_API_URL?: string
  }
}
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || ''

// Helper function to build API URLs
function getApiUrl(path: string): string {
  if (API_BASE_URL) {
    // Remove trailing slash from base URL if present
    const base = API_BASE_URL.replace(/\/$/, '')
    // Ensure path starts with /
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    return `${base}${cleanPath}`
  }
  // Local dev: use relative path (will use Next.js rewrites)
  return path
}

/**
 * Convert relative image URLs to absolute URLs using API base URL
 * This is needed when frontend and backend are on different domains
 */
export function getImageUrl(relativeUrl: string): string {
  if (!relativeUrl) return relativeUrl
  // If it's already an absolute URL, return as-is
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) {
    return relativeUrl
  }
  // Use getApiUrl to convert relative path to absolute URL
  return getApiUrl(relativeUrl)
}

export interface CreateJobRequest {
  image: File
  model_id: string
}

export interface Model {
  id: string
  display_name: string
  input_size: number[]
}

export interface FilterSheet {
  url: string
  columns: number
  rows: number
  tile_width: number
  tile_height: number
}

interface FilterInterpretation {
  label: string
  explanation: string
  kernel_url: string
  reference_url?: string | null
  similarity?: number | null
}

export interface FilterGroup {
  label: string
  explanation: string
  kind: 'reference' | 'learned' | 'operation'
  filter_indices: number[]
}

export interface ConvolutionLayer {
  takeaway?: LayerTakeaway | null
  name: string
  input_channels: number
  output_channels: number
  groups: number
  channel_steps?: boolean
  kernel_size: [number, number]
  output_size: [number, number]
  response_sheet: FilterSheet
  kernel_sheet?: FilterSheet | null
  kernel_inputs?: number[] | null
  peak_regions: number[]
  strong_area_percent?: number[] | null
  interpretations?: FilterInterpretation[] | null
  filter_groups?: FilterGroup[] | null
}

export interface ConvolutionResult {
  input_url: string
  layers: ConvolutionLayer[]
  reference_guide?: { label: string; explanation: string }[] | null
}

export interface ConvolutionChannelStep {
  input_channel: number
  input_png: string
  kernel_png: string
  contribution_png: string
  bias: number
}

export async function getConvolutionChannel(
  jobId: string,
  layerIndex: number,
  filterIndex: number,
  channelIndex: number,
  signal: AbortSignal,
): Promise<ConvolutionChannelStep> {
  const path = `/api/v1/jobs/${encodeURIComponent(jobId)}/convolutions/${layerIndex}/filters/${filterIndex}/channels/${channelIndex}`
  const response = await fetch(getApiUrl(path), { signal })
  if (!response.ok) throw new Error('Could not load this channel step.')
  return response.json()
}

export interface JobResponse {
  job_id: string
  prediction?: { topk: Pick<GradCAMClassInfo, 'class_id' | 'class_name' | 'prob'>[] }
  layer_takeaways?: LayerTakeaway[]
  model?: Pick<Model, 'id' | 'display_name'>
  model_id?: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  progress: number
  stage?: string
  message?: string
  created_at: string
  expires_at?: string | null
  convolution?: ConvolutionResult | null
  result?: any
}

export interface HealthResponse {
  status: string
}

export interface GradCAMOverlayInfo {
  layer: string
  url: string
}

export interface GradCAMClassInfo {
  class_id: number
  class_name: string
  prob: number
  overlays: GradCAMOverlayInfo[]
}

export interface GradCAMInfo {
  top_k: number
  classes: GradCAMClassInfo[]
  layers: string[]
  warnings?: string[]
}

/**
 * Get list of available models
 */
export async function getModels(): Promise<Model[]> {
  const response = await fetch(getApiUrl('/api/v1/models'))

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(error.detail || `HTTP error! status: ${response.status}`)
  }

  return response.json()
}

/**
 * Create a new inference job
 */
export async function createJob(
  image: File,
  modelId: string,
  topK?: number,
  camLayers?: string[]
): Promise<JobResponse> {
  const formData = new FormData()
  formData.append('image', image)
  formData.append('model_id', modelId)
  
  if (topK !== undefined) {
    formData.append('top_k', topK.toString())
  }
  
  if (camLayers !== undefined && camLayers.length > 0) {
    formData.append('cam_layers', camLayers.join(','))
  }

  const response = await fetch(getApiUrl('/api/v1/jobs'), {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(error.detail || `HTTP error! status: ${response.status}`)
  }

  return response.json()
}

export class JobUnavailableError extends Error {}

/** Read the latest worker state, including after this page is reopened. */
export async function getJobStatus(jobId: string, signal?: AbortSignal): Promise<JobResponse> {
  const response = await fetch(getApiUrl(`/api/v1/jobs/${encodeURIComponent(jobId)}`), {
    cache: 'no-store',
    signal,
  })

  if ([404, 410, 422].includes(response.status)) {
    throw new JobUnavailableError('This job link is invalid or the analysis has expired.')
  }
  if (!response.ok) throw new Error(`Could not read job status (HTTP ${response.status}).`)
  return response.json()
}

/**
 * Health check endpoint
 */
export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(getApiUrl('/api/v1/health'))

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`)
  }

  return response.json()
}

export interface PredictionComparison {
  status: JobResponse['status']
  model_id: string
  target_id: number
  target_score: number | null
  top_prediction: { class_id: number; class_name: string; prob: number } | null
}

export async function comparePrediction(jobId: string, start: boolean, signal: AbortSignal): Promise<PredictionComparison> {
  const response = await fetch(getApiUrl(`/api/v1/jobs/${encodeURIComponent(jobId)}/comparison`), {
    method: start ? 'POST' : 'GET', cache: 'no-store', signal,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.detail || 'Could not load the comparison.')
  }
  return response.json()
}
