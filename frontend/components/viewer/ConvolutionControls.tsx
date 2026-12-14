import { useEffect, useState } from 'react'
import { getImageUrl, type FilterSheet } from '@/lib/api'

export const navButton = 'min-h-9 rounded-lg border border-outline bg-surface px-2.5 text-sm font-medium text-ink hover:bg-inset disabled:cursor-not-allowed disabled:opacity-40'

export function JumpControl({ label, index, count, onJump }: {
  label: string
  index: number
  count: number
  onJump: (index: number) => void
}) {
  const [number, setNumber] = useState(String(index + 1))
  useEffect(() => { setNumber(String(index + 1)) }, [index])
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
      event.preventDefault()
      const field = event.currentTarget.elements.namedItem('number') as HTMLInputElement
      if (field.validity.valid) onJump(field.valueAsNumber - 1)
    }}>
      <label className="flex items-center gap-2 text-sm font-semibold text-ink">
        {label}
        <input type="number" inputMode="numeric" name="number" min={1} max={count}
          step={1} required value={number} onChange={event => setNumber(event.target.value)} aria-label={`Jump to ${label.toLowerCase()}`}
          className="min-h-9 w-[4rem] rounded-lg border border-outline bg-surface px-2 text-sm font-normal tabular-nums" />
      </label>
      <span className="text-sm text-muted">of {count}</span>
      <button type="submit" aria-label={`Go to ${label.toLowerCase()}`} className={navButton}>Go</button>
    </form>
  )
}

export function Preview({ label, caption, url, sheet, tile = 0, pixelated = false, assetOrigin = 'analysis' }: {
  label: string
  caption: string
  url?: string
  sheet?: Pick<FilterSheet, 'columns' | 'rows'>
  tile?: number
  pixelated?: boolean
  assetOrigin?: 'site' | 'analysis'
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const src = url && (assetOrigin === 'site' || url.startsWith('data:') ? url : getImageUrl(url))
  return (
    <figure className="min-w-0">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-line bg-inset">
        {!src || failedUrl === src ? (
          <span className="flex h-full items-center justify-center p-2 text-center text-xs text-muted">Preview unavailable</span>
        ) : (
          // Keep the original pixels and crop sprites without resampling across neighboring tiles.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} alt={label} src={src} loading="lazy"
            onError={() => setFailedUrl(src)}
            className="absolute inset-0 h-full w-full max-w-none object-contain"
            style={sheet ? {
              width: `${sheet.columns * 100}%`,
              height: `${sheet.rows * 100}%`,
              left: `${-(tile % sheet.columns) * 100}%`,
              top: `${-Math.floor(tile / sheet.columns) * 100}%`,
              objectFit: 'fill',
              imageRendering: 'pixelated',
            } : { imageRendering: pixelated ? 'pixelated' : 'auto' }}
          />
        )}
      </div>
      <figcaption className="mt-1">
        <strong className="block text-sm font-semibold text-ink">{label}</strong>
        <span className="block text-xs leading-snug text-muted">{caption}</span>
      </figcaption>
    </figure>
  )
}
