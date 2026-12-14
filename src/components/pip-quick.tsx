import { useRef, type CSSProperties, type ReactNode } from 'react'
import { IMAGE_ACCEPT, listFiles } from '../lib/load-image'
import { aspectPresetFor, clampInset, INSET_PRESETS, isFrameStutter, msToFrames, stutterStepCount, PIP_PACES, pipPaceFor, sizeFor, windowOwner, type PipDoc, type PipInset, type PipItem } from '../lib/pip'
import { FORMAT_PRESETS } from '../lib/platform-presets'
import { PhotoThumb } from './collage-photos'
import { Icon } from './icons'
import { PipFrameMotionFields } from './pip-inspector'
import { PipBackgroundFields } from './pip-background'

type Props = {
  doc: PipDoc
  /** The preview, drawn by the Photo in Photo tool, with the window editor over it when paused. */
  player: ReactNode
  /** The photo list, shared with Studio. */
  photos: ReactNode
  selected: PipItem | null
  timeMs: number
  durationMs: number
  playing: boolean
  onTogglePlay: () => void
  onScrub: (ms: number) => void
  onAddFiles: (files: File[]) => void
  onPatch: (patch: Partial<PipDoc>) => void
  onResize: (width: number, height: number) => void
  onInsetToAll: (inset: PipInset) => void
  onPatchItem: (id: string, patch: Partial<PipItem>) => void
  onMove: (dir: -1 | 1) => void
  onRemove: (id: string) => void
  onStudio: () => void
  onStartOver: () => void
}

/** The formats Quick offers: Reels, portrait and square posts, and landscape video. */
const QUICK_FORMATS = ['story', 'portrait', 'square', 'wide']
/** How far apart the three cards on each pace tile sit, tighter as it gets faster. */
const SPREAD = [10, 14, 22, 32]

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

/** Native disclosure keeps the settings discoverable with mouse, keyboard and touch. */
function QuickSettings({ title, summary, guide, children }: { title: string; summary: string; guide?: string; children: ReactNode }) {
  return (
    <details className="quick-panel pip-quick-settings" data-guide={guide}>
      <summary onKeyDown={(e) => { if (e.key === ' ') e.stopPropagation() }}>
        <strong>{title}</strong>
        <span>{summary}</span>
        <span className="pip-disclosure-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div className="pip-settings-body">{children}</div>
    </details>
  )
}

/** Quick: the video playing, its photos, a direction, pace and window size, and the selected photo's actions. */
export function PipQuick({
  doc,
  player,
  photos,
  selected,
  timeMs,
  durationMs,
  playing,
  onTogglePlay,
  onScrub,
  onAddFiles,
  onPatch,
  onResize,
  onInsetToAll,
  onPatchItem,
  onMove,
  onRemove,
  onStudio,
  onStartOver,
}: Props) {
  const addRef = useRef<HTMLInputElement>(null)
  const count = doc.items.length
  const pace = pipPaceFor(doc)
  const index = selected ? doc.items.indexOf(selected) : -1
  const current = aspectPresetFor(doc.width, doc.height)
  const formats = FORMAT_PRESETS.filter((p) => QUICK_FORMATS.includes(p.id) || p.id === current?.id)
  const long = Math.max(doc.width, doc.height)
  /** The window size every photo shares, if they all share one of the presets. */
  const windowPreset = INSET_PRESETS.find((p) =>
    doc.items.every((i) => {
      const s = clampInset(i.inset)
      return s.scale === p.inset.scale && s.x === p.inset.x && s.y === p.inset.y
    }),
  )
  const owner = index >= 0 ? windowOwner(doc, index) : null
  const ownerItem = owner === null ? null : doc.items[owner]!
  const inset = ownerItem ? clampInset(ownerItem.inset) : null
  const motionSummary = doc.stutter === false ? 'Smooth zoom' : isFrameStutter(doc)
    ? `Stop motion · ${stutterStepCount(doc)} poses · ${Number((msToFrames(doc.transitionMs, doc.fps) / stutterStepCount(doc)).toFixed(1))} frames/pose`
    : 'Classic stutter'
  const widths = doc.items.map((item) => Math.round(clampInset(item.inset).scale * 100))
  const widthSummary = widths.every((w) => w === widths[0]) ? `${widths[0] ?? 0}%` : `${Math.min(...widths)}–${Math.max(...widths)}%`
  const patchInset = (patch: Partial<PipInset>) => {
    if (ownerItem && inset) onPatchItem(ownerItem.id, { inset: clampInset({ ...inset, ...patch }) })
  }

  return (
    <div className="quick">
      <input
        ref={addRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="visually-hidden"
        tabIndex={-1}
        onChange={(e) => {
          const files = listFiles(e.target.files)
          if (files.length) onAddFiles(files)
          e.target.value = ''
        }}
      />
      <div className="quick-chips">
        <button type="button" className="quick-chip" data-guide="add" onClick={() => addRef.current?.click()}>
          <Icon name="plus" size={16} />
          Add photos
          {count ? <span className="quick-chip-count">{count}</span> : null}
        </button>
        <div className="quick-seg" role="group" aria-label="Format">
          {formats.map((p) => {
            const on = p.id === current?.id
            const size = sizeFor(p, long)
            return (
              <button
                key={p.id}
                type="button"
                title={`${p.hint} (${size.width} × ${size.height})`}
                aria-pressed={on}
                className={on ? 'on' : ''}
                onClick={() => onResize(size.width, size.height)}
              >
                <span
                  className="format-shape"
                  aria-hidden="true"
                  style={{ width: (14 * p.width) / Math.max(p.width, p.height), height: (14 * p.height) / Math.max(p.width, p.height) }}
                />
                <strong>{p.label}</strong>
                <span>{p.name}</span>
              </button>
            )
          })}
        </div>
        <div className="quick-seg" role="group" aria-label="Direction" data-guide="direction">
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
              aria-pressed={doc.direction === id}
              className={doc.direction === id ? 'on' : ''}
              onClick={() => onPatch({ direction: id })}
            >
              <Icon name={id === 'in' ? 'zoom-in' : 'zoom-out'} size={15} />
              <strong>{label}</strong>
            </button>
          ))}
        </div>
        <details className="pip-background-menu">
          <summary className="quick-chip" onKeyDown={(e) => { if (e.key === ' ') e.stopPropagation() }}>
            <span className="pip-background-dot" style={{ background: doc.background }} aria-hidden="true" />
            Background
          </summary>
          <div className="pip-background-popover">
            <PipBackgroundFields doc={doc} selected={selected} onPatch={onPatch} showFit />
          </div>
        </details>
        <button
          type="button"
          className="quick-chip"
          role="switch"
          aria-checked={doc.loop}
          title="The last photo leads back to the first, so the video loops seamlessly"
          onClick={() => onPatch({ loop: !doc.loop })}
        >
          <Icon name="restart" size={16} />
          Loop {doc.loop ? 'on' : 'off'}
        </button>
        <button
          type="button"
          className="quick-chip"
          role="switch"
          aria-checked={doc.stutter !== false}
          title="Toggle stop motion or eased bursts. Off, the zoom glides in one move"
          onClick={() => onPatch({ stutter: doc.stutter === false })}
        >
          <Icon name="bolt" size={16} />
          Stutter {doc.stutter !== false ? 'on' : 'off'}
        </button>
        {count ? (
          <button type="button" className="btn btn-quiet quick-start-over" onClick={onStartOver}>
            <Icon name="restart" size={16} />
            Start over
          </button>
        ) : null}
      </div>

      {count ? (
        <>
          <div className="collage-quick pip-quick-layout">
            <div className="collage-quick-player">
              <div className="collage-stage pip-stage" data-guide="player" style={{ '--ratio': doc.width / doc.height } as CSSProperties}>
                {player}
              </div>
              <div className="frame-pill collage-transport" role="toolbar" aria-label="Playback">
                <button
                  type="button"
                  className="frame-pill-play"
                  aria-label={playing ? 'Pause' : 'Play'}
                  title={playing ? 'Pause (space)' : 'Play (space)'}
                  onClick={onTogglePlay}
                >
                  <Icon name={playing ? 'pause' : 'play'} />
                </button>
                <input
                  type="range"
                  className="collage-scrub"
                  aria-label="Position"
                  min={0}
                  max={durationMs}
                  step={10}
                  value={timeMs}
                  onChange={(e) => onScrub(Number(e.target.value))}
                />
                <span className="playback-count">
                  {seconds(timeMs)} / {seconds(durationMs)}
                </span>
              </div>
            </div>

            <div className="collage-quick-side pip-quick-side">
              <section className="quick-card pip-photos-card" aria-labelledby="photos-heading" data-guide="photos">
                <div className="quick-card-head">
                  <h2 id="photos-heading">Your photos</h2>
                  <span>
                    {doc.direction === 'in' ? 'Each one hides the next.' : 'Each one hides inside the next.'} Drag to reorder.
                  </span>
                </div>
                {photos}
              </section>

              <QuickSettings title="Pace" guide="pace" summary={`${PIP_PACES.find((p) => p.id === pace)?.label ?? 'Custom'} · ${seconds(doc.holdMs)} hold · ${seconds(doc.transitionMs)} move`}>
                <div className="quick-tiles">
                  {PIP_PACES.map((p, i) => (
                    <button key={p.id} type="button" className="quick-tile" aria-pressed={pace === p.id} onClick={() => onPatch(p.pace)}>
                      <span className="quick-tile-art pace-cards" aria-hidden="true" style={{ '--spread': `${SPREAD[i]}px` } as CSSProperties}>
                        <span />
                        <span />
                        <span />
                      </span>
                      <strong>{p.label}</strong>
                      <span>{p.hint}</span>
                    </button>
                  ))}
                </div>
              </QuickSettings>

              <QuickSettings title="Motion" summary={motionSummary}>
                <PipFrameMotionFields doc={doc} onPatch={onPatch} />
              </QuickSettings>

              <QuickSettings title="Windows" guide="window" summary={`${widthSummary} wide · ${windowPreset?.label ?? 'Custom placement'} · Shadow ${doc.insetShadow ? 'on' : 'off'}`}>
                <div className="quick-tiles">
                  {INSET_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="quick-tile"
                      aria-pressed={windowPreset?.id === p.id}
                      onClick={() => onInsetToAll(p.inset)}
                    >
                      <span className="quick-tile-art pip-window-art" aria-hidden="true">
                        <span style={{ '--size': p.inset.scale } as CSSProperties} />
                      </span>
                      <strong>{p.label}</strong>
                      <span>{Math.round(p.inset.scale * 100)}% wide</span>
                    </button>
                  ))}
                </div>
                <div className="inspector-fields">
                  <label className="pip-override-toggle">
                    <input type="checkbox" checked={doc.insetShadow === true} onChange={(e) => onPatch({ insetShadow: e.target.checked })} />
                    Photo shadow
                  </label>
                  {inset ? (
                    <>
                      <p className="inspector-note">Selected photo’s window · adjust without leaving Quick.</p>
                      <label className="range-field">
                        <span>Across</span>
                        <input aria-label="Window across" type="range" min={inset.scale / 2} max={1 - inset.scale / 2} step={0.005} value={inset.x} onChange={(e) => patchInset({ x: Number(e.target.value) })} />
                        <output>{Math.round(inset.x * 100)}%</output>
                      </label>
                      <label className="range-field">
                        <span>Down</span>
                        <input aria-label="Window down" type="range" min={inset.scale / 2} max={1 - inset.scale / 2} step={0.005} value={inset.y} onChange={(e) => patchInset({ y: Number(e.target.value) })} />
                        <output>{Math.round(inset.y * 100)}%</output>
                      </label>
                      <label className="range-field">
                        <span>Size</span>
                        <input aria-label="Window size" type="range" min={0.1} max={0.8} step={0.005} value={inset.scale} onChange={(e) => patchInset({ scale: Number(e.target.value) })} />
                        <output>{Math.round(inset.scale * 100)}%</output>
                      </label>
                    </>
                  ) : <p className="inspector-note">Select a photo containing an inset to position it.</p>}
                </div>
              </QuickSettings>
            </div>
          </div>

          {selected ? (
            <div className="quick-toolbar" role="toolbar" aria-label={`Edit ${selected.name}`}>
              <span className="quick-toolbar-name">
                <PhotoThumb item={selected} background={doc.background} />
                {selected.name}
              </span>
              <span className="quick-toolbar-sep" aria-hidden="true" />
              <button type="button" className="tool-btn" disabled={index <= 0} onClick={() => onMove(-1)}>
                <Icon name="chevron-left" size={16} />
                Earlier
              </button>
              <button type="button" className="tool-btn" disabled={index >= count - 1} onClick={() => onMove(1)}>
                Later
                <Icon name="chevron-right" size={16} />
              </button>
              <span className="quick-toolbar-sep" aria-hidden="true" />
              <button
                type="button"
                className="tool-btn"
                disabled={owner === null}
                onClick={() => {
                  const item = owner !== null ? doc.items[owner] : null
                  if (item) onPatchItem(item.id, { inset: clampInset({ ...item.inset, x: 0.5, y: 0.5 }) })
                }}
              >
                <Icon name="target" size={16} />
                Center its window
              </button>
              <button
                type="button"
                className="tool-btn danger"
                aria-label="Remove photo"
                title="Remove photo"
                onClick={() => onRemove(selected.id)}
              >
                <Icon name="trash" size={16} />
              </button>
              <span className="quick-toolbar-sep" aria-hidden="true" />
              <button type="button" className="tool-btn" onClick={onStudio}>
                Fine-tune in Studio
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
