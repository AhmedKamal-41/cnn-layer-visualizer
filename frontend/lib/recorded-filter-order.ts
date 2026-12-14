import type { ConvolutionLayer } from './api'
import type { FilterOrderCatalog } from './filter-order-catalog'
import { filterPattern } from './filter-response'

export function recordedFilterOrder(layers: ConvolutionLayer[], modelId?: string, architecture?: FilterOrderCatalog): FilterOrderCatalog {
  // Branch dependencies belong to this trace only if its entire architecture matches the catalog.
  const sameTrace = architecture !== undefined && architecture.modelId === modelId && architecture.layers.length === layers.length &&
    layers.every((layer, index) => {
      const knownLayer = architecture.layers[index]
      return layer.name === knownLayer.name && layer.input_channels === knownLayer.inputs &&
        layer.output_channels === knownLayer.outputs && layer.groups === knownLayer.groups &&
        layer.kernel_size.every((size, axis) => size === knownLayer.kernel[axis])
    })
  const patterns: FilterOrderCatalog['patterns'] = []
  const known = new Map<string, number>()
  function patternId({ label, explanation }: { label: string; explanation: string }) {
    const key = label + '\n' + explanation
    const existing = known.get(key)
    if (existing !== undefined) return existing
    const index = patterns.length
    patterns.push({ label, explanation })
    known.set(key, index)
    return index
  }
  const orderedLayers = layers.map((layer, index) => {
    const filterPatterns = new Array<number>(layer.output_channels)
    for (const group of layer.filter_groups ?? []) {
      const pattern = patternId(group)
      for (const channel of group.filter_indices) filterPatterns[channel] = pattern
    }
    for (let i = 0; i < layer.output_channels; i++) {
      // RGB interpretations describe the individual filter. Older runs may only have the layer geometry.
      if (layer.interpretations?.[i] || filterPatterns[i] === undefined) {
        filterPatterns[i] = patternId(filterPattern(layer, i))
      }
    }
    return {
      name: layer.name, inputs: layer.input_channels, outputs: layer.output_channels,
      groups: layer.groups, kernel: layer.kernel_size, filterPatterns,
      strongestInputs: layer.kernel_inputs ?? undefined,
      sourceLayers: sameTrace ? architecture.layers[index].sourceLayers : undefined,
    }
  })
  return { modelId: modelId ?? '', patterns, layers: orderedLayers }
}
