import type { ConvolutionLayer, FilterGroup } from './api'

const positions = [
  'upper left', 'upper center', 'upper right',
  'middle left', 'center', 'middle right',
  'lower left', 'lower center', 'lower right',
]

export function responseDescription(layer: ConvolutionLayer, filterIndex: number) {
  return describeFilterResponse(layer.output_size, layer.peak_regions?.[filterIndex], layer.strong_area_percent?.[filterIndex])
}

export function describeFilterResponse(outputSize: readonly number[], peak?: number, area?: number) {
  if (peak == null || !Number.isInteger(peak) || Math.abs(peak) > 10) {
    return 'Peak measurements are unavailable for this saved filter.'
  }
  if (peak === 0) return 'Every position in the filter result was zero for this image.'
  const sign = peak > 0 ? 'positive' : 'negative'
  if (outputSize.every(size => size === 1)) {
    return `This filter produced one ${sign} value for the whole feature map.`
  }
  if (Math.abs(peak) === 10) return `This filter produced the same ${sign} response across the entire map.`
  const location = `The strongest response was ${sign} in the ${positions[Math.abs(peak) - 1]}.`
  if (area == null) return location
  const fraction = area === 0 ? 'Less than 1%' : `About ${area}%`
  return `${location} ${fraction} of positions reached at least half that strength.`
}

export function connectedInputs(layer: ConvolutionLayer, filter: number) {
  const count = layer.input_channels / layer.groups
  const first = Math.floor(filter / (layer.output_channels / layer.groups)) * count + 1
  return { count, first, last: first + count - 1 }
}

export function filterPattern(layer: ConvolutionLayer, filter: number, group?: FilterGroup) {
  const interpretation = layer.interpretations?.[filter]
  if (interpretation) return interpretation
  if (group) return group
  const { count } = connectedInputs(layer, filter)
  const inputs = `${count} input ${count === 1 ? 'channel' : 'channels'}`
  if (layer.kernel_size.every(size => size === 1)) {
    return { label: 'Pointwise channel weighting', explanation: `This filter weights ${inputs} at each position.` }
  }
  return {
    label: 'Learned spatial filter',
    explanation: `This filter combines a ${layer.kernel_size.join(' × ')} patch from ${inputs} at each position.`,
  }
}
