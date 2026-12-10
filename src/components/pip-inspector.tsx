import { useState, type ReactNode } from 'react'
import {
  aspectPresetFor,
  clampInset,
  defaultInset,
  dimensionError,
  hasOutgoing,
  framesToMs,
  isFrameStutter,
  msToFrames,
  stutterStepCount,
  itemHoldMs,
  itemStartMs,
  itemTransitionMs,
  PIP_EASINGS,
  PIP_LONG_EDGES,
  PIP_MAX_SCALE,
  PIP_MAX_SIDE,
  PIP_MIN_SCALE,
  PIP_MIN_SIDE,
  PIP_PACES,
  PIP_HOLD_PRESETS,
  PIP_MAX_TIMING_MS,
  pipDurationMs,
  pipPaceFor,
  sizeFor,
  windowContent,
  windowOwner,
  type PipDoc,
  type PipInset,
  type PipItem,
} from '../lib/pip'
import { FORMAT_PRESETS, GIF_BACKGROUNDS } from '../lib/platform-presets'
import { PhotoThumb } from './collage-photos'
import { Icon } from './icons'
import { InspectorSections, type InspectorSection } from './inspector-sections'

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(ms % 100 ? 2 : 1)}s`
}

const CUSTOM = 'custom'

/** Aspect ratio and size, chosen apart: the ratio sets the shape, the size the pixels. */
export function SizeFields({ doc, onResize, idPrefix }: { doc: PipDoc; onResize: (width: number, height: number) => void; idPrefix: string }) {
  const preset = aspectPresetFor(doc.width, doc.height)
  const long = Math.max(doc.width, doc.height)
  const [custom, setCustom] = useState<{ width: string; height: string } | null>(null)
  const draft = custom ?? (preset ? null : { width: String(doc.width), height: String(doc.height) })
  const error = draft ? dimensionError(Number(draft.width), Number(draft.height)) : null

  const applyDraft = (next: { width: string; height: string }) => {
    const width = Number(next.width)
    const height = Number(next.height)
    if (!dimensionError(width, height)) onResize(width, height)
  }

  return (
    <>
      <label htmlFor={`${idPrefix}-aspect`}>Shape</label>
      <select
        id={`${idPrefix}-aspect`}
        value={draft ? CUSTOM : (preset?.id ?? CUSTOM)}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom({ width: String(doc.width), height: String(doc.height) })
            return
          }
          const p = FORMAT_PRESETS.find((f) => f.id === e.target.value)
          if (!p) return
          setCustom(null)
          const size = sizeFor(p, long)
          onResize(size.width, size.height)
        }}
      >
        {FORMAT_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label} · {p.name}
          </option>
        ))}
        <option value={CUSTOM}>Custom size</option>
      </select>
      {draft ? (
        <>
          <span>Pixels</span>
          <span className="pip-size-inputs">
            <input
              type="number"
              inputMode="numeric"
              aria-label="Width in pixels"
              min={PIP_MIN_SIDE}
              max={PIP_MAX_SIDE}
              step={2}
              value={draft.width}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                const next = { ...draft, width: e.target.value }
                setCustom(next)
                applyDraft(next)
              }}
            />
            ×
            <input
              type="number"
              inputMode="numeric"
              aria-label="Height in pixels"
              min={PIP_MIN_SIDE}
              max={PIP_MAX_SIDE}
              step={2}
              value={draft.height}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                const next = { ...draft, height: e.target.value }
                setCustom(next)
                applyDraft(next)
              }}
            />
          </span>
          {error ? (
            <p className="pip-size-error" role="alert">
              {error}. The video stays {doc.width} × {doc.height} until it’s fixed.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <label htmlFor={`${idPrefix}-size`}>Size</label>
          <select
            id={`${idPrefix}-size`}
            value={PIP_LONG_EDGES.includes(long as (typeof PIP_LONG_EDGES)[number]) ? long : ''}
            onChange={(e) => {
              const size = sizeFor(preset!, Number(e.target.value))
              onResize(size.width, size.height)
            }}
          >
            {PIP_LONG_EDGES.includes(long as (typeof PIP_LONG_EDGES)[number]) ? null : (
              <option value="" disabled>
                {doc.width} × {doc.height}
              </option>
            )}
            {PIP_LONG_EDGES.map((edge) => {
              const size = sizeFor(preset!, edge)
              return (
                <option key={edge} value={edge}>
                  {size.width} × {size.height}
                  {edge === 1920 && Math.min(size.width, size.height) === 1080 ? ' · Full HD' : ''}
                </option>
              )
            })}
          </select>
        </>
      )}
    </>
  )
}

/** The video's shape, size, file type, fit and length: Studio's side panel on desktop, a tab on phones. */
export function PipVideoFields({
  doc,
  onPatch,
  onResize,
}: {
  doc: PipDoc
  onPatch: (patch: Partial<PipDoc>) => void
  onResize: (width: number, height: number) => void
}) {
  return (
    <div className="post-fields">
      <SizeFields doc={doc} onResize={onResize} idPrefix="pip" />
      <label htmlFor="pip-file">File</label>
      <select id="pip-file" value={doc.format} onChange={(e) => onPatch({ format: e.target.value as PipDoc['format'] })}>
        <option value="mp4" title="H.264 video, best for Reels and Stories">
          MP4
        </option>
        <option value="webm" title="Web video; less common on social">
          WebM
        </option>
      </select>
      <label htmlFor="pip-fit">Photos</label>
      <select id="pip-fit" value={doc.fit} onChange={(e) => onPatch({ fit: e.target.value as PipDoc['fit'] })}>
        <option value="cover">Fill the frame (crop)</option>
        <option value="contain">Show all (bars)</option>
      </select>
      <span>Length</span>
      <span className="post-readout">
        {(pipDurationMs(doc) / 1000).toFixed(1)} s at {doc.fps} fps
      </span>
    </div>
  )
}

type Props = {
  variant: 'panel' | 'sheet'
  doc: PipDoc
  selected: PipItem | null
  onPatch: (patch: Partial<PipDoc>) => void
  onResize: (width: number, height: number) => void
  onPatchItem: (id: string, patch: Partial<PipItem>) => void
  onInsetToAll: (inset: PipInset) => void
  onMove: (dir: -1 | 1) => void
  onRemove: (id: string) => void
  /** The phone sheet has no side panel, so the photos and video settings become tabs. */
  photos?: ReactNode
}

/** A slider with a switch: the photo follows the doc's value until "Own" is on. */
function OverrideField({
  label,
  title,
  value,
  fallback,
  max,
  onChange,
}: {
  label: string
  title: string
  value: number | null | undefined
  fallback: number
  max: number
  onChange: (value: number | null) => void
}) {
  const own = value !== null && value !== undefined
  return (
    <div className="pip-override">
      <label className="pip-override-toggle" title={title}>
        <input type="checkbox" checked={own} onChange={(e) => onChange(e.target.checked ? fallback : null)} />
        Own {label.toLowerCase()}
      </label>
      <label className="range-field" title={title}>
        <span>{label}</span>
        <input
          type="range"
          min={0}
          max={max}
          step={50}
          disabled={!own}
          value={own ? value : fallback}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output>{seconds(own ? value : fallback)}</output>
      </label>
    </div>
  )
}

/** Studio's inspector: the window in this photo, this photo's timing and crop, then the whole video's motion. */
/** Shared by Quick and Studio so the frame cadence is never hidden behind a mode switch. */
export function PipFrameMotionFields({ doc, onPatch }: { doc: PipDoc; onPatch: (patch: Partial<PipDoc>) => void }) {
  const steps = stutterStepCount(doc)
  const transitionFrames = msToFrames(doc.transitionMs, doc.fps)
  const perPose = transitionFrames / steps
  const mode = doc.stutter === false ? 'smooth' : isFrameStutter(doc) ? 'frames' : 'bursts'
  return (
    <div className="inspector-fields">
      <label className="range-field">
        <span>Motion style</span>
        <select aria-label="Motion style" value={mode} onChange={(e) => {
          const style = e.target.value
          onPatch(style === 'smooth' ? { stutter: false } : { stutter: true, stutterStyle: style === 'frames' ? 'frames' : 'bursts' })
        }}>
          <option value="frames">Stop motion</option>
          <option value="smooth">Smooth zoom</option>
          <option value="bursts">Eased bursts (classic)</option>
        </select>
      </label>
      <div className="pip-default-hold">
        <label className="range-field">
          <span>Default photo hold</span>
          <select aria-label="Default photo hold" value={PIP_HOLD_PRESETS.some((p) => p.ms === doc.holdMs) ? String(doc.holdMs) : ''} onChange={(e) => { if (e.target.value) onPatch({ holdMs: Number(e.target.value) }) }}>
            <option value="">Custom duration</option>
            {PIP_HOLD_PRESETS.map((p) => <option key={p.ms} value={p.ms}>{p.label}</option>)}
          </select>
        </label>
        <p className="inspector-note">Time each full photo stays visible, independent of its transition. Set individual holds in the photo menu.</p>
      </div>
      {mode === 'frames' ? (
        <>
          <label className="range-field">
            <span>Poses</span>
            <input aria-label="Transition poses" type="range" min={2} max={12} step={1} value={steps} onChange={(e) => {
              const next = Number(e.target.value)
              onPatch({ stutterSteps: next, transitionMs: framesToMs(next * Math.max(1, Math.round(perPose)), doc.fps) })
            }} />
            <output>{steps}</output>
          </label>
          <label className="range-field">
            <span>Frames / pose</span>
            <input aria-label="Frames per pose" type="range" min={1} max={Math.max(12, Math.ceil(perPose))} step={1} value={Math.max(1, Math.round(perPose))} onChange={(e) => onPatch({ transitionMs: framesToMs(steps * Number(e.target.value), doc.fps) })} />
            <output>{Number.isInteger(perPose) ? perPose : `${Math.floor(perPose)}–${Math.ceil(perPose)}`}</output>
          </label>
          <label className="range-field">
            <span>Photo hold</span>
            <input aria-label="Photo hold frames" type="range" min={0} max={Math.max(60, msToFrames(PIP_MAX_TIMING_MS, doc.fps))} step={1} value={msToFrames(doc.holdMs, doc.fps)} onChange={(e) => onPatch({ holdMs: framesToMs(Number(e.target.value), doc.fps) })} />
            <output>{msToFrames(doc.holdMs, doc.fps)}f · {seconds(doc.holdMs)}</output>
          </label>
          <button type="button" className="btn btn-outline" onClick={() => onPatch({ stutter: true, stutterStyle: 'frames', stutterSteps: 6, holdMs: framesToMs(6, doc.fps), transitionMs: framesToMs(24, doc.fps), direction: 'out' })}>Use reference timing</button>
          <details style={{ fontSize: 12 }}>
            <summary style={{ cursor: 'pointer', width: 'fit-content' }} aria-label="About stop-motion timing" onKeyDown={(e) => { if (e.key === ' ') e.stopPropagation() }}>ⓘ Timing tips</summary>
            <p className="inspector-note">At {doc.fps} fps, try 4–5 frames per pose. Each pose stays still before the next hard jump. Per-photo timing overrides still take precedence.</p>
          </details>
        </>
      ) : null}
    </div>
  )
}

export function PipInspector({ variant, doc, selected, onPatch, onResize, onPatchItem, onInsetToAll, onMove, onRemove, photos }: Props) {
  const n = doc.items.length
  const index = selected ? doc.items.indexOf(selected) : -1
  const owner = index >= 0 ? windowOwner(doc, index) : null
  const content = index >= 0 ? windowContent(doc, index) : null
  const ownerItem = owner !== null ? doc.items[owner]! : null
  const inset = ownerItem ? clampInset(ownerItem.inset) : null
  const pace = pipPaceFor(doc)

  const head = selected ? (
    <>
      <PhotoThumb item={selected} background={doc.background} />
      <span className="inspector-title">
        <strong>{selected.name}</strong>
        <span>
          Photo {index + 1} of {n} · fills the frame at {(itemStartMs(doc, index) / 1000).toFixed(1)} s
        </span>
      </span>
      <button type="button" className="icon-btn" aria-label="Move earlier" title="Move earlier" disabled={index <= 0} onClick={() => onMove(-1)}>
        <Icon name="chevron-left" size={16} />
      </button>
      <button type="button" className="icon-btn" aria-label="Move later" title="Move later" disabled={index >= n - 1} onClick={() => onMove(1)}>
        <Icon name="chevron-right" size={16} />
      </button>
      <button type="button" className="icon-btn" aria-label="Remove photo" title="Remove photo" onClick={() => onRemove(selected.id)}>
        <Icon name="trash" size={16} />
      </button>
    </>
  ) : (
    <span className="inspector-title">
      <strong>Photo in Photo</strong>
      <span>
        {doc.width} × {doc.height} · no photos yet
      </span>
    </span>
  )

  const setInset = (patch: Partial<PipInset>) => {
    if (ownerItem && inset) onPatchItem(ownerItem.id, { inset: clampInset({ ...inset, ...patch }) })
  }

  const windowBody = (
    <div className="inspector-fields">
      <label className="pip-override-toggle">
        <input type="checkbox" checked={doc.insetShadow === true} onChange={(e) => onPatch({ insetShadow: e.target.checked })} />
        Photo shadow
      </label>
      {!selected ? <p className="inspector-note">Pick a photo to place the window in it.</p> : null}
      {selected && (!ownerItem || !inset || content === null) ? (
        <p className="inspector-note">
          {n < 2
            ? 'Add another photo: it shows through a window in this one.'
            : doc.direction === 'in'
              ? 'The last photo has nothing inside it, since the video doesn’t loop. Turn on Loop to zoom back to the first.'
              : 'The first photo has nothing inside it, since the video doesn’t loop. Turn on Loop to pull back from the last.'}
        </p>
      ) : null}
      {selected && ownerItem && inset && content !== null ? (
        <>
          <p className="inspector-note">
            <strong>Photo {content + 1}</strong> shows through a window in this photo. Drag it on the paused preview, or set it here.
          </p>
          <label className="range-field">
            <span>Across</span>
            <input
              type="range"
              min={inset.scale / 2}
              max={1 - inset.scale / 2}
              step={0.005}
              value={inset.x}
              onChange={(e) => setInset({ x: Number(e.target.value) })}
            />
            <output>{Math.round(inset.x * 100)}%</output>
          </label>
          <label className="range-field">
            <span>Down</span>
            <input
              type="range"
              min={inset.scale / 2}
              max={1 - inset.scale / 2}
              step={0.005}
              value={inset.y}
              onChange={(e) => setInset({ y: Number(e.target.value) })}
            />
            <output>{Math.round(inset.y * 100)}%</output>
          </label>
          <label className="range-field">
            <span>Size</span>
            <input
              type="range"
              min={PIP_MIN_SCALE}
              max={PIP_MAX_SCALE}
              step={0.005}
              value={inset.scale}
              onChange={(e) => setInset({ scale: Number(e.target.value) })}
            />
            <output>{Math.round(inset.scale * 100)}%</output>
          </label>
          <div className="pip-inline-actions">
            <button type="button" className="btn btn-outline" onClick={() => setInset({ x: 0.5, y: 0.5 })}>
              Center
            </button>
            <button type="button" className="btn btn-outline" onClick={() => onPatchItem(ownerItem.id, { inset: defaultInset() })}>
              Reset
            </button>
            <button
              type="button"
              className="btn btn-outline"
              title="Every photo gets this window; their timing and crops stay as they are"
              onClick={() => onInsetToAll(inset)}
            >
              Apply to all
            </button>
          </div>
        </>
      ) : null}
    </div>
  )

  const photoBody = selected ? (
    <div className="inspector-fields">
      <OverrideField
        label="Hold"
        title="How long this photo sits still in full"
        value={selected.holdMs}
        fallback={itemHoldMs(doc, index)}
        max={PIP_MAX_TIMING_MS}
        onChange={(v) => onPatchItem(selected.id, { holdMs: v })}
      />
      {hasOutgoing(doc, index) ? (
        <OverrideField
          label="Zoom"
          title="How long the move from this photo to the next takes"
          value={selected.transitionMs}
          fallback={itemTransitionMs(doc, index)}
          max={5000}
          onChange={(v) => onPatchItem(selected.id, { transitionMs: v })}
        />
      ) : null}
      {doc.fit === 'cover' ? (
        <>
          <label className="range-field" title="Which part of the photo the crop keeps, left to right">
            <span>Crop across</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={selected.focusX ?? 0.5}
              onChange={(e) => onPatchItem(selected.id, { focusX: Number(e.target.value) })}
            />
            <output>{Math.round((selected.focusX ?? 0.5) * 100)}%</output>
          </label>
          <label className="range-field" title="Which part of the photo the crop keeps, top to bottom">
            <span>Crop down</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={selected.focusY ?? 0.5}
              onChange={(e) => onPatchItem(selected.id, { focusY: Number(e.target.value) })}
            />
            <output>{Math.round((selected.focusY ?? 0.5) * 100)}%</output>
          </label>
          <p className="inspector-note">Photos fill the frame, so a photo of another shape is cropped. Move the crop to keep what matters.</p>
        </>
      ) : null}
    </div>
  ) : (
    <div className="inspector-fields">
      <p className="inspector-note">Pick a photo to give it its own timing or crop.</p>
    </div>
  )

  const motion = (
    <div className="inspector-fields">
      <div className="segmented inspector-fit" role="group" aria-label="Direction">
        {(
          [
            ['out', 'Zoom out', 'Pull back from each photo to reveal it was inside the next'],
            ['in', 'Zoom in', 'Zoom into each window until the next photo fills the frame'],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            type="button"
            title={hint}
            className={`seg-btn ${doc.direction === id ? 'on' : ''}`}
            aria-pressed={doc.direction === id}
            onClick={() => onPatch({ direction: id })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="segmented inspector-fit" role="group" aria-label="Pace">
        {PIP_PACES.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.hint}
            className={`seg-btn ${pace === p.id ? 'on' : ''}`}
            aria-pressed={pace === p.id}
            onClick={() => onPatch(p.pace)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <label className="range-field" title="How long each photo sits still in full">
        <span>Hold</span>
        <input type="range" min={0} max={PIP_MAX_TIMING_MS} step={50} value={doc.holdMs} onChange={(e) => onPatch({ holdMs: Number(e.target.value) })} />
        <output>{seconds(doc.holdMs)}</output>
      </label>
      <label className="range-field" title="How long each zoom from one photo to the next takes">
        <span>Zoom</span>
        <input
          type="range"
          min={0}
          max={5000}
          step={50}
          value={doc.transitionMs}
          onChange={(e) => onPatch({ transitionMs: Number(e.target.value) })}
        />
        <output>{seconds(doc.transitionMs)}</output>
      </label>
      <PipFrameMotionFields doc={doc} onPatch={onPatch} />
      {!isFrameStutter(doc) ? <div className="segmented inspector-fit" role="group" aria-label="Easing">
        {PIP_EASINGS.map((e) => (
          <button
            key={e.id}
            type="button"
            className={`seg-btn ${doc.easing === e.id ? 'on' : ''}`}
            aria-pressed={doc.easing === e.id}
            onClick={() => onPatch({ easing: e.id })}
          >
            {e.label}
          </button>
        ))}
      </div> : null}
      <label className="pip-override-toggle">
        <input type="checkbox" checked={doc.loop} aria-describedby={doc.direction === 'out' && doc.loop && doc.items.length >= 2 ? 'pip-loop-hint' : undefined} onChange={(e) => onPatch({ loop: e.target.checked })} />
        Loop: the last photo leads back to the first
      </label>
      {doc.direction === 'out' && doc.loop && doc.items.length >= 2 ? (
        <p className="inspector-note pip-loop-hint" id="pip-loop-hint" role="note">
          Photo 1 shows photo {doc.items.length} inside, so the end meets the start. Turn Loop off to open on photo 1 alone.
        </p>
      ) : null}
    </div>
  )

  const look = (
    <div className="inspector-fields">
      <div className="swatches">
        {GIF_BACKGROUNDS.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-label={s.label}
            title={s.label}
            aria-pressed={doc.background === s.value}
            className={`swatch ${doc.background === s.value ? 'on' : ''}`}
            style={{ background: s.value }}
            onClick={() => onPatch({ background: s.value })}
          />
        ))}
        <label className="swatch swatch-custom" title="Custom color">
          <span className="visually-hidden">Custom background color</span>
          <input type="color" value={doc.background} onChange={(e) => onPatch({ background: e.target.value })} />
        </label>
      </div>
      <p className="inspector-note">Shows around photos set to Show all, and wherever a photo is missing.</p>
    </div>
  )

  const sizeError = dimensionError(doc.width, doc.height)
  const checks = (
    <div className="inspector-fields">
      {n < 2 ? (
        <p className="check-card is-warn">
          <Icon name="alert" size={16} />
          <span>Add at least two photos: one to hide inside the other.</span>
        </p>
      ) : null}
      {sizeError ? (
        <p className="check-card is-warn">
          <Icon name="alert" size={16} />
          <span>{sizeError}.</span>
        </p>
      ) : null}
      {n >= 2 && !sizeError ? (
        <p className="check-card is-ok">
          <Icon name="check" size={16} />
          <span>
            Ready · {n} photos · {(pipDurationMs(doc) / 1000).toFixed(1)} s · {doc.width} × {doc.height}
          </span>
        </p>
      ) : null}
    </div>
  )

  const sections: InspectorSection[] = [
    { id: 'window', label: 'Window', body: windowBody },
    { id: 'photo', label: 'This photo', body: photoBody },
    { id: 'motion', label: 'Motion', body: motion },
    { id: 'background', label: 'Background', body: look },
    { id: 'checks', label: 'Checks', body: checks, badge: (n < 2 ? 1 : 0) + (sizeError ? 1 : 0) },
  ]
  if (photos) {
    sections.unshift(
      { id: 'photos', label: 'Photos', body: <div className="inspector-fields">{photos}</div> },
      {
        id: 'video',
        label: 'Video',
        body: (
          <div className="inspector-fields">
            <PipVideoFields doc={doc} onPatch={onPatch} onResize={onResize} />
          </div>
        ),
      },
    )
  }

  return (
    <InspectorSections
      variant={variant}
      label={selected ? `Edit ${selected.name}` : 'Photo in Photo settings'}
      head={head}
      storageKey="stitcher.pip.sections"
      defaultOpen={['window', 'photo', 'motion', 'checks']}
      sections={sections}
    />
  )
}
