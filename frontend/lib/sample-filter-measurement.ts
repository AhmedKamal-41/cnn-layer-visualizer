'use client'

import { useEffect, useState } from 'react'
import type { FilterOrderCatalog } from './filter-order-catalog'
import { describeFilterResponse } from './filter-response'

const requests = new Map<string, Promise<Uint8Array>>()

function loadMeasurements(catalog: FilterOrderCatalog) {
  const cached = requests.get(catalog.modelId)
  if (cached) return cached
  const request = fetch(`/filter-previews/measurements/${encodeURIComponent(catalog.modelId)}.bin`)
    .then(async response => {
      if (!response.ok) throw new Error('Sample measurements unavailable')
      const bytes = new Uint8Array(await response.arrayBuffer())
      const count = catalog.layers.reduce((sum, layer) => sum + layer.outputs, 0)
      if (bytes.length !== count * 2) throw new Error('Incomplete sample measurements')
      return bytes
    })
    .catch(error => {
      requests.delete(catalog.modelId)
      throw error
    })
  requests.set(catalog.modelId, request)
  return request
}

export function useSampleFilterMeasurement(
  catalog: FilterOrderCatalog | null,
  layerIndex: number,
  filterIndex: number,
  outputSize?: readonly number[],
) {
  const [loaded, setLoaded] = useState<{ modelId: string; bytes: Uint8Array }>()
  useEffect(() => {
    if (!catalog) return
    let current = true
    loadMeasurements(catalog).then(bytes => {
      if (current) setLoaded({ modelId: catalog.modelId, bytes })
    }).catch(() => {
      if (current) setLoaded(undefined)
    })
    return () => { current = false }
  }, [catalog])

  if (!catalog || loaded?.modelId !== catalog.modelId || !outputSize) return
  let channel = filterIndex
  for (let i = 0; i < layerIndex; i++) channel += catalog.layers[i].outputs
  // Each output channel stores its signed region code shifted by ten, then its coverage percentage.
  const peak = loaded.bytes[2 * channel] - 10
  const area = loaded.bytes[2 * channel + 1]
  if (Math.abs(peak) > 10 || area > 100) return
  return describeFilterResponse(outputSize, peak, area)
}
