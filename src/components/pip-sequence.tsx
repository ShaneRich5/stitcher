import { pipTimeline, type PipDoc } from '../lib/pip'
import { PhotoThumb } from './collage-photos'
import { Icon } from './icons'

type Props = {
  doc: PipDoc
  timeMs: number
  durationMs: number
  playing: boolean
  selectedId: string | null
  onTogglePlay: () => void
  onStep: (dir: -1 | 1) => void
  onSelect: (index: number) => void
  onScrub: (ms: number) => void
  /** Phones show the transport only; the lanes need the width. */
  lanes?: boolean
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

/** Studio's sequence: a lane per photo with its hold and its zoom to the next, and a playhead. */
export function PipSequence({ doc, timeMs, durationMs, playing, selectedId, onTogglePlay, onStep, onSelect, onScrub, lanes = true }: Props) {
  const total = Math.max(1, durationMs)
  const pct = (ms: number) => `${(Math.max(0, Math.min(total, ms)) / total) * 100}%`
  const segments = pipTimeline(doc)
  const tickStep = total > 12000 ? 2000 : 1000
  const ticks = Array.from({ length: Math.floor(total / tickStep) + 1 }, (_, i) => i * tickStep)

  return (
    <section className="sequence" aria-label="Sequence">
      <div className="sequence-head">
        <div className="sequence-transport" role="toolbar" aria-label="Playback">
          <button type="button" className="icon-btn" aria-label="Previous photo" title="Previous photo (←)" onClick={() => onStep(-1)}>
            <Icon name="chevron-left" size={16} />
          </button>
          <button
            type="button"
            className="sequence-play"
            aria-label={playing ? 'Pause' : 'Play'}
            title={playing ? 'Pause (space)' : 'Play (space)'}
            onClick={onTogglePlay}
          >
            <Icon name={playing ? 'pause' : 'play'} size={16} />
          </button>
          <button type="button" className="icon-btn" aria-label="Next photo" title="Next photo (→)" onClick={() => onStep(1)}>
            <Icon name="chevron-right" size={16} />
          </button>
        </div>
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
        <span className="sequence-time">
          {seconds(timeMs)} <span>/ {seconds(durationMs)}</span>
        </span>
        {lanes ? (
          <span className="sequence-legend">
            <span>
              <span className="legend-swatch is-photo" aria-hidden="true" />
              Holds
            </span>
            <span>
              <span className="legend-swatch is-subject" aria-hidden="true" />
              {doc.direction === 'in' ? 'Zooms into the next' : 'Pulls back to the next'}
            </span>
          </span>
        ) : null}
      </div>

      {lanes ? (
        <div className="sequence-body">
          <div className="sequence-ruler" aria-hidden="true">
            {ticks.map((ms) => (
              <span key={ms} style={{ left: pct(ms) }}>
                {ms / 1000} s
              </span>
            ))}
          </div>
          <div className="sequence-lanes">
            {doc.items.map((item, i) => {
              const hold = segments.find((s) => s.kind === 'hold' && s.index === i)
              const zoom = segments.find((s) => s.kind === 'transition' && s.from === i)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sequence-lane ${item.id === selectedId ? 'on' : ''}`}
                  aria-current={item.id === selectedId ? 'true' : undefined}
                  aria-label={`${item.name}: holds from ${seconds(hold?.startMs ?? 0)}${zoom ? `, zooms on at ${seconds(zoom.startMs)}` : ''}`}
                  onClick={() => onSelect(i)}
                >
                  <span className="sequence-lane-name">
                    <PhotoThumb item={item} background={doc.background} />
                    <span>{item.name}</span>
                  </span>
                  <span className="sequence-lane-track">
                    {hold ? (
                      <span className="sequence-bar pip-hold" style={{ left: pct(hold.startMs), width: pct(hold.endMs - hold.startMs) }} />
                    ) : null}
                    {zoom ? (
                      <span className="sequence-bar pip-zoom" style={{ left: pct(zoom.startMs), width: pct(zoom.endMs - zoom.startMs) }} />
                    ) : null}
                  </span>
                </button>
              )
            })}
            <div className="sequence-overlay" aria-hidden="true">
              <span className="sequence-playhead" style={{ left: pct(timeMs) }} />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
