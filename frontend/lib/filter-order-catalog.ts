export type FilterOrderLayer = {
  name: string
  kernel: number[]
  inputs: number
  outputs: number
  groups: number
  filterPatterns: number[]
  strongestInputs?: number[]
  sourceLayers?: number[]
}

export type FilterOrderCatalog = {
  modelId: string
  patterns: { label: string; explanation: string }[]
  layers: FilterOrderLayer[]
}

export const filtersPerPage = 8

export type FilterOrderPreview = {
  layerName: string
  layerCount: number
  outputs: number
  names: string[]
}

const catalogs = new Map<string, Promise<FilterOrderCatalog>>()

export function loadFilterOrderCatalog(modelId: string): Promise<FilterOrderCatalog> {
  const cached = catalogs.get(modelId)
  if (cached) return cached
  const request = fetch(`/filter-orders/${encodeURIComponent(modelId)}.json`).then(async response => {
    if (!response.ok) throw new Error('Filter order unavailable')
    const catalog: FilterOrderCatalog = await response.json()
    if (catalog.modelId !== modelId || !catalog.layers.length) throw new Error('Filter order unavailable')
    return catalog
  }).catch(error => {
    catalogs.delete(modelId)
    throw error
  })
  catalogs.set(modelId, request)
  return request
}
