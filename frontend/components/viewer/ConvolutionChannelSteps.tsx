import { useEffect, useState } from 'react'
import { getConvolutionChannel, type ConvolutionChannelStep, type ConvolutionLayer } from '@/lib/api'
import { JumpControl, navButton, Preview } from './ConvolutionControls'

type Selection = {
  jobId: string
  layerIndex: number
  filterIndex: number
}

const colors = ['Red', 'Green', 'Blue']

function ChannelPreviews({ jobId, layerIndex, filterIndex, channelIndex, layer }: Selection & {
  channelIndex: number
  layer: ConvolutionLayer
}) {
  const [step, setStep] = useState<ConvolutionChannelStep>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getConvolutionChannel(jobId, layerIndex, filterIndex, channelIndex, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setStep(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [jobId, layerIndex, filterIndex, channelIndex, attempt])

  if (error) {
    return (
      <div role="alert" className="mt-4 rounded-lg border border-line bg-surface p-3 text-sm text-body">
        This channel’s previews could not be loaded.{' '}
        <button type="button" className="font-semibold text-accent underline"
          onClick={() => { setError(false); setAttempt(value => value + 1) }}>Try again</button>
      </div>
    )
  }
  if (!step) return <p role="status" className="mt-4 text-sm text-muted">Loading channel {channelIndex + 1}…</p>

  const inputNumber = step.input_channel + 1
  const color = layer.interpretations && colors[step.input_channel]
  const biasDescription = step.bias === 0 ? 'This filter has zero bias.' : `The filter also adds a bias of ${Number(step.bias.toPrecision(4))}.`
  return (
    <div className="mt-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>figure:last-child]:col-span-2 sm:[&>figure:last-child]:col-span-1">
        <Preview label={color ? `${color} input` : `Layer input ${inputNumber}`}
          caption={color ? 'Normalized color values' : 'Feature map entering this layer'}
          url={step.input_png} pixelated />
        <Preview label="Channel weights" caption={`${layer.kernel_size.join(' × ')} learned kernel`}
          url={step.kernel_png} pixelated />
        <Preview label="Channel contribution" caption="Signed response from this input alone"
          url={step.contribution_png} pixelated />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-body">
        The filter adds its channel contributions at each position. {biasDescription}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Each preview has its own scale. Gray is zero, lighter values are positive and darker values are negative.
        Larger maps are averaged for display.
      </p>
    </div>
  )
}

export default function ConvolutionChannelSteps({ jobId, layerIndex, filterIndex, layer }: Selection & {
  layer: ConvolutionLayer
}) {
  const [channelIndex, setChannelIndex] = useState(0)
  const count = layer.input_channels / layer.groups
  const group = Math.floor(filterIndex / (layer.output_channels / layer.groups))
  const first = group * count + 1
  return (
    <section aria-label="Channel steps" className="mt-4 rounded-xl border border-accent-line bg-surface p-3 sm:p-4">
      <h4 className="text-base font-semibold text-ink">Channel steps</h4>
      <p className="mt-1 text-sm text-body">
        {layer.groups > 1 ? count === 1
          ? `This filter connects only to layer input ${first}.`
          : `This filter connects to layer inputs ${first} through ${first + count - 1}. Step through them in order.`
          : 'Follow one input through its weights to see what it contributes to the filter result.'}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {count > 1 ? <>
          <JumpControl label="Channel" index={channelIndex} count={count} onJump={setChannelIndex} />
          <div className="flex gap-1.5">
            <button type="button" className={navButton} disabled={channelIndex === 0}
              aria-label="Previous channel" onClick={() => setChannelIndex(channelIndex - 1)}>← Previous channel</button>
            <button type="button" className={navButton} disabled={channelIndex === count - 1}
              aria-label="Next channel" onClick={() => setChannelIndex(channelIndex + 1)}>Next channel →</button>
          </div>
        </> : <p className="text-sm font-medium text-ink">Channel 1 of 1</p>}
      </div>
      <span aria-live="polite" className="sr-only">Channel {channelIndex + 1} of {count}</span>
      <ChannelPreviews key={channelIndex} jobId={jobId} layerIndex={layerIndex} filterIndex={filterIndex} channelIndex={channelIndex} layer={layer} />
    </section>
  )
}
