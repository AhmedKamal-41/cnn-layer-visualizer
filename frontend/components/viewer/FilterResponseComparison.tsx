import { useMemo, useState } from 'react'
import type { ConvolutionLayer, FilterGroup } from '@/lib/api'
import { getLayerFilterGroups } from '@/lib/convolution-groups'
import { connectedInputs, filterPattern, responseDescription } from '@/lib/filter-response'
import { Preview } from './ConvolutionControls'

function suggestedFilter(groups: FilterGroup[], selected: number, count: number) {
  const current = groups.find(group => group.filter_indices.includes(selected))
  const alternatives = groups.filter(group => group.kind === 'reference' && group.label !== current?.label)
  const sobel = alternatives.find(group => group.label.includes('Sobel'))
  const gaussian = alternatives.find(group => group.label === 'Gaussian-like smoothing')
  const example = current?.label.includes('Sobel') ? gaussian ?? sobel : sobel ?? gaussian
  const suggested = example ?? alternatives[0]
  return suggested?.filter_indices[0] ?? (selected + 1 < count ? selected + 1 : selected - 1)
}

function inputRelationship(layer: ConvolutionLayer, selected: number, other: number) {
  if (layer.groups === 1) {
    if (layer.interpretations?.length && layer.input_channels === 3) {
      return 'Both read the same red, green and blue inputs independently.'
    }
    return `Both read the same ${layer.input_channels === 1 ? 'input channel' : `${layer.input_channels} input channels`} independently.`
  }
  const a = connectedInputs(layer, selected)
  const b = connectedInputs(layer, other)
  const channels = (range: typeof a) => range.count === 1
    ? `input channel ${range.first}` : `input channels ${range.first} through ${range.last}`
  if (a.first === b.first) return `Both independently read ${channels(a)} from the same group.`
  return `They read different groups of layer inputs. Filter ${selected + 1} reads ${channels(a)}. Filter ${other + 1} reads ${channels(b)}.`
}

type ComparisonProps = { layer: ConvolutionLayer; selected: number; firstLayer: boolean }

function ComparisonBody({ layer, selected, firstLayer }: ComparisonProps) {
  const groups = useMemo(() => getLayerFilterGroups(layer), [layer])
  const byFilter = useMemo(() => {
    const entries: FilterGroup[] = []
    for (const group of groups) {
      for (const index of group.filter_indices) entries[index] = group
    }
    return entries
  }, [groups])
  const [other, setOther] = useState(() => suggestedFilter(groups, selected, layer.output_channels))
  const first = Math.min(selected, other) + 1
  const last = Math.max(selected, other) + 1

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-line bg-surface p-3 text-sm leading-snug text-body">
      <label className="flex flex-wrap items-center gap-2 font-semibold text-ink">
        Compare with
        <select aria-label="Compare with" value={other} onChange={event => setOther(Number(event.target.value))}
          className="min-h-8 max-w-full rounded-md border border-outline bg-canvas px-2 text-sm font-normal">
          {Array.from({ length: layer.output_channels }, (_, index) => index !== selected && (
            <option key={index} value={index}>Filter {index + 1} · {byFilter[index]?.label ?? filterPattern(layer, index).label}</option>
          ))}
        </select>
      </label>
      <p>Filter {first} appears before filter {last} because the model stores its learned weights in numbered slots.
        Their names describe the patterns those weights emphasize. {inputRelationship(layer, selected, other)}
        {' '}Opening either filter first changes which map you see first.
        Both maps and the prediction stay the same.</p>
      <div className="grid grid-cols-2 items-start gap-3 border-t border-line pt-2">
        {[selected, other].map(index => {
          const pattern = filterPattern(layer, index, byFilter[index])
          const strongest = layer.kernel_inputs?.[index]
          return (
            <div key={index} className="min-w-0">
              <div className="max-w-36">
                <Preview label={`Filter ${index + 1} result`} caption={pattern.label}
                  url={layer.response_sheet?.url} sheet={layer.response_sheet} tile={index} />
              </div>
              <p className="mt-1 text-xs">
                {pattern.explanation}
                {strongest != null && layer.input_channels > layer.groups &&
                  ` Input channel ${strongest + 1} carries the most weight energy.`}
              </p>
              <p className="mt-1.5 text-xs text-ink">{responseDescription(layer, index)}</p>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted">
        {!firstLayer && 'At this depth, the maps show responses to incoming learned features. An edge-like pattern measures a change in those features. '}
        Each map has its own brightness scale. Light and dark show where the filter responded positively or negatively.
      </p>
    </div>
  )
}

export default function FilterResponseComparison({ layer, selected, firstLayer }: ComparisonProps) {
  const [open, setOpen] = useState(false)
  return (
    <details className="mt-2" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-accent hover:underline">Compare filter responses</summary>
      {open && (layer.output_channels === 1
        ? <p className="mt-1 text-sm text-body">This convolution has one filter. Its only output is the response map above.</p>
        : <ComparisonBody layer={layer} selected={selected} firstLayer={firstLayer} />)}
    </details>
  )
}
