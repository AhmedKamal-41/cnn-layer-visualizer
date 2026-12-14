import type { FilterImages } from '@/components/models/SelectedFilterImages'
import { describeFilterResponse } from '@/lib/filter-response'
import { layerFindingText, pooledResponseText, type LayerFinding } from '@/lib/layer-takeaway'
import { Preview } from './ConvolutionControls'

interface Props {
  takeaway: LayerFinding
  onSelectFilter?: (index: number) => void
  images?: FilterImages
  expanded?: boolean
}

const scoreFormat = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 })

function FilterName({ index, label, onSelect }: { index: number; label: string; onSelect?: (index: number) => void }) {
  const text = `Filter ${index + 1} · ${label}`
  return onSelect
    ? <button type="button" className="text-left font-semibold text-accent underline" onClick={() => onSelect(index)}
        aria-label={`Inspect ${text}`}>{text}</button>
    : <strong className="font-semibold text-ink">{text}</strong>
}

export default function LayerFindings({ takeaway, onSelectFilter, images, expanded = false }: Props) {
  if ('kind' in takeaway) {
    const { measured, responding, examples } = takeaway
    return (
      <div className="space-y-1 text-sm leading-snug text-body">
        <p>{measured === 0
          ? `This saved convolution produced ${takeaway.output_channels} output maps. Its image measurements are unavailable.`
          : `${responding} of ${measured} measured filters responded to this image.`}</p>
        {examples.length > 0 && <div>
          <p>The most common pattern among those filters was <strong>{examples[0].label}</strong> ({examples[0].count} filters).</p>
          <details open={expanded} className="mt-1">
            <summary className="w-fit cursor-pointer py-1 font-semibold text-accent">Recorded filter examples</summary>
            <p className="text-xs text-muted">This older run saved peak locations and coverage. The counts above describe how many filters responded.</p>
            {examples.map(example => <p key={example.index} className="mt-1">
              <FilterName index={example.index} label={example.label} onSelect={onSelectFilter} />{' '}
              {describeFilterResponse(takeaway.output_size, example.peak, example.area)}
            </p>)}
          </details>
        </div>}
      </div>
    )
  }
  const lead = takeaway.features[0]
  const sheet = images?.responseUrl && images.columns && images.rows
    ? { columns: images.columns, rows: images.rows } : undefined
  return (
    <div className="space-y-1 text-sm leading-snug text-body">
      <p>{layerFindingText(takeaway)}</p>
      {pooledResponseText(takeaway) && <p>{pooledResponseText(takeaway)}</p>}
      {lead && <details open={expanded} className="pt-0.5">
        <summary className="w-fit cursor-pointer py-1 text-xs font-semibold text-accent">See the filter evidence</summary>
        <p className="mb-2 text-xs text-muted">For each weight pattern, ConvLens takes the filter with the highest average absolute response before activation, then shows up to two patterns from this layer.</p>
        <div className={sheet ? 'grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]' : ''}>
          <ul className="space-y-2">
            {takeaway.features.map(feature => <li key={feature.filter_index}>
              <FilterName index={feature.filter_index} label={feature.label} onSelect={onSelectFilter} />
              <p className="mt-0.5 text-xs">{feature.explanation}</p>
              <p className="mt-0.5 text-xs">{describeFilterResponse(takeaway.output_size, feature.peak_region, feature.strong_area_percent)}</p>
              <p className="mt-0.5 text-xs text-muted">Mean absolute response {scoreFormat.format(feature.mean_abs_response)}</p>
            </li>)}
          </ul>
          {sheet && images && <div className="max-w-28"><Preview label={`Filter ${lead.filter_index + 1} response`}
            caption={lead.label} url={images.responseUrl} sheet={sheet} tile={lead.filter_index}
            assetOrigin={images.imageKind === 'example' ? 'site' : 'analysis'} /></div>}
        </div>
      </details>}
    </div>
  )
}
