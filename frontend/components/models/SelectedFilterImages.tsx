import { Preview } from '@/components/viewer/ConvolutionControls'

export type FilterImages = {
  imageKind: 'analysis' | 'example'
  inputUrl?: string
  responseUrl?: string
  columns?: number
  rows?: number
  outputSize?: [number, number]
}

export default function SelectedFilterImages({ images, filterIndex }: { images: FilterImages; filterIndex: number }) {
  const { columns, rows, outputSize } = images
  const sheet = columns && rows && filterIndex < columns * rows ? { columns, rows } : undefined
  const example = images.imageKind === 'example'
  const origin = example ? 'site' : 'analysis'
  const scalar = outputSize?.[0] === 1 && outputSize[1] === 1
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-2 items-start gap-3">
        <Preview label={example ? 'Example input' : 'Uploaded input'} assetOrigin={origin} url={images.inputUrl}
          caption={example ? 'Cat photo cropped for this model' : 'Your image cropped for this model'} />
        <Preview label={`Filter ${filterIndex + 1} output`} assetOrigin={origin}
          url={sheet ? images.responseUrl : undefined} sheet={sheet} tile={filterIndex}
          caption={outputSize ? `${outputSize.join(' × ')} before activation` : 'Response before activation'} />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {scalar && 'This filter returns one value for the whole map. '}
        Midgray is zero. Lighter values are positive and darker values are negative. Each filter has its own brightness scale.
        {!scalar && outputSize && ' Larger maps are averaged for display. The measurements use the full map.'}
      </p>
    </div>
  )
}
