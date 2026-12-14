import { useState } from 'react'
import { getImage } from '../lib/image-registry'
import { GIF_BACKGROUNDS } from '../lib/platform-presets'
import type { PipDoc, PipItem } from '../lib/pip'
import './pip-background.css'

type Props = {
  doc: PipDoc
  selected: PipItem | null
  onPatch: (patch: Partial<PipDoc>) => void
  showFit?: boolean
}

/** Sample the original decoded photo, not the composited canvas or its letterboxing. */
function photoColor(image: HTMLImageElement, x: number, y: number): string | null {
  const w = image.naturalWidth
  const h = image.naturalHeight
  if (!w || !h) return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const sx = Math.max(0, Math.min(w - 1, Math.floor(x * w)))
  const sy = Math.max(0, Math.min(h - 1, Math.floor(y * h)))
  ctx.drawImage(image, sx, sy, 1, 1, 0, 0, 1, 1)
  const rgba = ctx.getImageData(0, 0, 1, 1).data
  if (!rgba[3]) return null
  return '#' + Array.from(rgba.slice(0, 3), (v) => v.toString(16).padStart(2, '0')).join('')
}

const SAMPLE_POINTS = [
  { label: 'Top left', x: .12, y: .12 },
  { label: 'Top right', x: .88, y: .12 },
  { label: 'Center', x: .5, y: .5 },
  { label: 'Bottom left', x: .12, y: .88 },
  { label: 'Bottom right', x: .88, y: .88 },
] as const

export function PipBackgroundFields({ doc, selected, onPatch, showFit = false }: Props) {
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const record = selected ? getImage(selected.imageId) : undefined
  const sample = (x: number, y: number) => {
    if (!record) return
    try {
      const color = photoColor(record.image, x, y)
      if (!color) { setError('No visible color here. Try another spot.'); return }
      onPatch({ background: color })
      setError(null)
    } catch {
      setError('This photo could not be sampled. You can still choose a custom color.')
    }
  }
  return (
    <div className="pip-background-fields">
      {showFit ? <label>Photo fit
        <select aria-label="Photo fit" value={doc.fit} onChange={(e) => onPatch({ fit: e.target.value as PipDoc['fit'] })}>
          <option value="cover">Fill the frame (crop)</option>
          <option value="contain">Show all (background fill)</option>
        </select>
      </label> : null}
      <div className="swatches">
        {GIF_BACKGROUNDS.map((s) => (
          <button key={s.label} type="button" aria-label={s.label} title={s.label} aria-pressed={doc.background === s.value}
            className={`swatch ${doc.background === s.value ? 'on' : ''}`} style={{ background: s.value }} onClick={() => onPatch({ background: s.value })} />
        ))}
      </div>
      <label className="pip-background-color">Custom background color
        <input aria-label="Custom background color" type="color" value={doc.background} onChange={(e) => onPatch({ background: e.target.value })} />
        <span>{doc.background.toUpperCase()}</span>
      </label>
      <button type="button" className="btn btn-outline" disabled={!record} aria-expanded={picking && !!record} onClick={() => { setPicking(!picking); setError(null) }}>
        {picking && record ? 'Close photo sampler' : 'Pick color from photo'}
      </button>
      {picking && record ? (
        <div className="pip-color-sampler">
          <p>Tap a color in {selected?.name}, or use the sample points below.</p>
          <img src={record.url} alt="Selected source photo for color sampling" draggable={false} onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            if (rect.width && rect.height) sample((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
          }} />
          <div className="pip-color-points">
            {SAMPLE_POINTS.map((p) => <button type="button" key={p.label} className="btn btn-outline" onClick={() => sample(p.x, p.y)} aria-label={`Sample ${p.label.toLowerCase()}`}>{p.label}</button>)}
          </div>
          {error ? <p role="alert">{error}</p> : null}
        </div>
      ) : null}
      <p className="inspector-note">{doc.fit === 'cover' ? 'Choose Show all to reveal the background around photos of different shapes.' : 'This color fills empty space around each photo in preview and export.'}</p>
    </div>
  )
}
