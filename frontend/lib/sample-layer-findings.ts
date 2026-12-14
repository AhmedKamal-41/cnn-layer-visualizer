'use client'

import { useEffect, useState } from 'react'
import type { FilterOrderCatalog } from './filter-order-catalog'
import type { LayerTakeaway } from './layer-takeaway'

const requests = new Map<string, Promise<LayerTakeaway[]>>()

function loadFindings(catalog: FilterOrderCatalog) {
  const cached = requests.get(catalog.modelId)
  if (cached) return cached
  const request = fetch(`/filter-previews/takeaways/${encodeURIComponent(catalog.modelId)}.json`).then(async response => {
    if (!response.ok) throw new Error('Layer measurements unavailable')
    const result: { model_id: string; layers: LayerTakeaway[] } = await response.json()
    if (result.model_id !== catalog.modelId || result.layers.length !== catalog.layers.length ||
        result.layers.some((layer, i) => layer.layer_index !== i || layer.name !== catalog.layers[i].name)) {
      throw new Error('Layer measurements do not match the filter catalog')
    }
    return result.layers
  }).catch(error => {
    requests.delete(catalog.modelId)
    throw error
  })
  requests.set(catalog.modelId, request)
  return request
}

export function useSampleLayerFindings(catalog: FilterOrderCatalog | null) {
  const [state, setState] = useState<{ id: string; findings?: LayerTakeaway[]; unavailable?: boolean }>()
  useEffect(() => {
    if (!catalog) return
    let current = true
    loadFindings(catalog).then(findings => {
      if (current) setState({ id: catalog.modelId, findings })
    }).catch(() => {
      if (current) setState({ id: catalog.modelId, unavailable: true })
    })
    return () => { current = false }
  }, [catalog])
  return state?.id === catalog?.modelId ? state : undefined
}
