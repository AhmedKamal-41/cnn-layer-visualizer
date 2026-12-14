import type { ConvolutionLayer } from './api'
import type { FilterOrderCatalog, FilterOrderLayer } from './filter-order-catalog'

export interface LayerFeature {
  filter_index: number
  label: string
  explanation: string
  mean_abs_response: number
  peak_region: number
  strong_area_percent: number
  strongest_input: number
}

export interface LayerTakeaway {
  layer_index: number
  name: string
  input_channels: number
  output_channels: number
  kernel_size: [number, number]
  groups: number
  output_size: [number, number]
  map_peak_region: number
  map_strong_area_percent: number
  features: LayerFeature[]
}

type SavedExample = {
  label: string
  count: number
  index: number
  peak: number
  area?: number
}

export interface SavedLayerFinding {
  kind: 'archived'
  layer_index: number
  name: string
  output_channels: number
  output_size: [number, number]
  measured: number
  responding: number
  examples: SavedExample[]
}

export type LayerFinding = LayerTakeaway | SavedLayerFinding

const regions = [
  'upper left', 'upper center', 'upper right',
  'middle left', 'center', 'middle right',
  'lower left', 'lower center', 'lower right',
]

export function regionName(code: number) {
  return regions[Math.abs(code) - 1]
}

const patternDescriptions: Record<string, string> = {
  'Shared brightness pattern': 'brightness changes shared across the color channels',
  'Mixed RGB pattern': 'a mix of brightness and color differences',
  'Color-contrast pattern': 'differences between color channels',
  'Learned spatial mixture': 'a learned combination of neighboring features',
  'Center-weighted pattern': 'features near the center of each patch',
  'Local contrast pattern': 'differences between neighboring features',
  'Broad spatial weighting': 'features spread across each patch',
  'Pointwise channel mixing': 'a combination of incoming features at each position',
  'Pointwise channel scaling': 'a rescaled input channel',
  'Gaussian-like smoothing': 'a smoothed local pattern',
  'Local averaging': 'the average across neighboring values',
  'Laplacian-like detail': 'changes between a patch’s center and its surroundings',
  'Oriented stripes · Gabor-like': 'repeating light and dark bands',
  'Blue-weighted pattern': 'a pattern weighted toward blue',
  'Green-weighted pattern': 'a pattern weighted toward green',
  'Red-weighted pattern': 'a pattern weighted toward red',
  'Zero-weight filter': 'a constant response from the filter bias',
}

function featurePhrase(label: string) {
  if (label.startsWith('Vertical edge')) return 'vertical boundaries'
  if (label.startsWith('Horizontal edge')) return 'horizontal boundaries'
  return patternDescriptions[label] ?? label.toLowerCase()
}

export function layerHeadline(layer: LayerFinding) {
  if ('kind' in layer) {
    if (!layer.measured) return 'Image measurements unavailable'
    if (!layer.responding) return 'No response in the measured maps'
    return layer.examples[0]?.label ?? 'Recorded filter responses'
  }
  const strongest = layer.features[0]
  if (!strongest) return 'All output maps stayed at zero'
  const phrase = featurePhrase(strongest.label)
  const region = regionName(layer.map_peak_region)
  return phrase[0].toUpperCase() + phrase.slice(1) + (region ? ' · layer peak in the ' + region : '')
}

export function layerFindingText(layer: LayerTakeaway) {
  const first = layer.features[0]
  if (!first) return 'Every filter returned zero across its output map for this image.'
  const scalar = layer.output_size.every(size => size === 1)
  const prefix = scalar ? 'This layer produced one value per channel. The largest absolute value came from '
    : 'The strongest average response came from '
  const subject = first.label === 'Zero-weight filter' ? 'a filter with a constant bias response'
    : 'a filter responding to ' + featurePhrase(first.label)
  return prefix + subject + '.'
}

export function pooledResponseText(layer: LayerTakeaway) {
  if (layer.output_size.every(size => size === 1) || !layer.features.length) return ''
  if (layer.map_peak_region === 10) return 'Averaged across channels, response magnitude was uniform across the map.'
  const region = regionName(layer.map_peak_region)
  if (!region) return ''
  const share = layer.map_strong_area_percent === 0 ? 'Less than 1%' : 'About ' + layer.map_strong_area_percent + '%'
  return 'Across all ' + layer.output_channels + ' maps, average response magnitude peaked in the ' + region +
    '. ' + share + ' of positions reached at least half that peak.'
}

function savedFinding(layer: ConvolutionLayer, index: number, order: FilterOrderLayer, catalog: FilterOrderCatalog): SavedLayerFinding {
  const byLabel = new Map<string, SavedExample>()
  let measured = 0
  let responding = 0
  for (let channel = 0; channel < layer.output_channels; channel++) {
    const peak = layer.peak_regions?.[channel]
    if (!Number.isInteger(peak) || Math.abs(peak) > 10) continue
    measured++
    if (peak === 0) continue
    responding++
    const label = catalog.patterns[order.filterPatterns[channel]]?.label
    if (!label) continue
    const entry = byLabel.get(label)
    if (entry) entry.count++
    else byLabel.set(label, {label, count: 1, index: channel, peak, area: layer.strong_area_percent?.[channel]})
  }
  return {
    kind: 'archived', layer_index: index, name: layer.name, output_channels: layer.output_channels,
    output_size: layer.output_size, measured, responding,
    examples: [...byLabel.values()].sort((a, b) => b.count - a.count || a.index - b.index).slice(0, 2),
  }
}

export function recordedFindings(layers: ConvolutionLayer[], catalog: FilterOrderCatalog): LayerFinding[] {
  return layers.map((layer, index) => layer.takeaway ?? savedFinding(layer, index, catalog.layers[index], catalog))
}
