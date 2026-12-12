import type { ConvolutionLayer, FilterGroup } from './api'

export function getLayerFilterGroups(layer: ConvolutionLayer): FilterGroup[] {
  if (layer.filter_groups?.length) return layer.filter_groups

  // Older analyses saved individual RGB interpretations and the deeper layers' geometry.
  const groups = new Map<string, FilterGroup>()
  const pointwise = layer.kernel_size.every(side => side === 1)
  const connected = layer.input_channels / layer.groups
  const inputs = `${connected} input ${connected === 1 ? 'channel' : 'channels'}`
  const operation = pointwise ? 'Pointwise channel weighting' : 'Learned spatial filter'
  const description = pointwise
    ? `Each filter weights ${inputs} at each position.`
    : `Each filter combines a ${layer.kernel_size.join(' × ')} patch from ${inputs}.`
  for (let index = 0; index < layer.output_channels; index++) {
    const item = layer.interpretations?.[index]
    const label = item?.label ?? operation
    let group = groups.get(label)
    if (!group) {
      // The opening sentence describes the family. Later sentences can contain
      // percentages or color gains measured for one particular RGB filter.
      const familyDescription = item?.explanation.split(/(?<=\.)\s+/, 1)[0]
      group = {
        label,
        explanation: familyDescription || description,
        kind: item ? (item.reference_url && item.similarity != null ? 'reference' : 'learned') : 'operation',
        filter_indices: [],
      }
      groups.set(label, group)
    }
    group.filter_indices.push(index)
  }
  return Array.from(groups.values())
}
