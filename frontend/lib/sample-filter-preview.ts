import index from './sample-filter-preview-index.json'

const models: Record<string, {inputSize: number; outputSizes: number[][]}> = index

export function sampleFilterPreview(modelId: string, layer: number, outputs: number) {
  const model = models[modelId]
  const size = model?.outputSizes[layer]
  if (!size) return undefined
  const columns = Math.min(16, outputs)
  return {
    inputUrl: `/filter-previews/crop-${model.inputSize}.webp`,
    responseUrl: `/filter-previews/sheets/${modelId}/${layer}.png`,
    columns,
    rows: Math.ceil(outputs / columns),
    outputSize: [size[0], size[1]] as [number, number],
    imageKind: 'example' as const,
  }
}
