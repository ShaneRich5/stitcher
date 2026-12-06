import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { clampInset, PIP_MAX_SCALE, PIP_MIN_SCALE, type PipInset } from '../lib/pip'

type Corner = 'nw' | 'ne' | 'sw' | 'se'
const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se']

type Drag = {
  pointerId: number
  /** null moves the window; a corner resizes it, the opposite corner staying put. */
  corner: Corner | null
  frame: DOMRect
  startX: number
  startY: number
  start: PipInset
}

type Props = {
  inset: PipInset
  /** Which photo shows through the window, e.g. "Photo 2". */
  label: string
  onChange: (inset: PipInset) => void
}

/**
 * The window over the paused preview, to drag into place and resize from a corner. It sits in the
 * preview's frame, so its percentages are the doc's own fractions; it never reaches the export.
 */
export function PipInsetEditor({ inset, label, onChange }: Props) {
  const drag = useRef<Drag | null>(null)
  const s = clampInset(inset)

  const begin = (e: PointerEvent<HTMLElement>, corner: Corner | null) => {
    if (e.button !== 0) return
    const frame = e.currentTarget.closest('.pip-frame')?.getBoundingClientRect()
    if (!frame || !frame.width || !frame.height) return
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that's already gone; the drag just ends on the next move.
    }
    drag.current = { pointerId: e.pointerId, corner, frame, startX: e.clientX, startY: e.clientY, start: s }
  }

  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    const px = (e.clientX - d.frame.left) / d.frame.width
    const py = (e.clientY - d.frame.top) / d.frame.height
    if (!d.corner) {
      onChange(
        clampInset({
          ...d.start,
          x: d.start.x + (e.clientX - d.startX) / d.frame.width,
          y: d.start.y + (e.clientY - d.startY) / d.frame.height,
        }),
      )
      return
    }
    const sx = d.corner.includes('e') ? 1 : -1
    const sy = d.corner.includes('s') ? 1 : -1
    // The opposite corner, which stays put.
    const ox = d.start.x - (sx * d.start.scale) / 2
    const oy = d.start.y - (sy * d.start.scale) / 2
    const room = Math.min(PIP_MAX_SCALE, sx > 0 ? 1 - ox : ox, sy > 0 ? 1 - oy : oy)
    const scale = Math.max(PIP_MIN_SCALE, Math.min(room, Math.max(sx * (px - ox), sy * (py - oy))))
    onChange(clampInset({ x: ox + (sx * scale) / 2, y: oy + (sy * scale) / 2, scale }))
  }

  const end = (e: PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01
    const moves: Record<string, Partial<PipInset>> = {
      ArrowLeft: { x: s.x - step },
      ArrowRight: { x: s.x + step },
      ArrowUp: { y: s.y - step },
      ArrowDown: { y: s.y + step },
      '+': { scale: s.scale + 0.02 },
      '=': { scale: s.scale + 0.02 },
      '-': { scale: s.scale - 0.02 },
    }
    const patch = moves[e.key]
    if (!patch) return
    e.preventDefault()
    // Keeps the editor's own arrow keys (photo stepping) from also firing.
    e.stopPropagation()
    onChange(clampInset({ ...s, ...patch }))
  }

  const pct = (n: number) => `${n * 100}%`

  return (
    <div
      className="pip-inset"
      role="group"
      tabIndex={0}
      aria-label={`Window showing ${label}. Drag to move, drag a corner to resize; arrow keys move it, plus and minus resize it`}
      style={{ left: pct(s.x - s.scale / 2), top: pct(s.y - s.scale / 2), width: pct(s.scale), height: pct(s.scale) }}
      onPointerDown={(e) => begin(e, null)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={onKeyDown}
    >
      <span className="pip-inset-tag" aria-hidden="true">
        {label}
      </span>
      {CORNERS.map((c) => (
        <span
          key={c}
          className={`pip-inset-handle is-${c}`}
          aria-hidden="true"
          onPointerDown={(e) => begin(e, c)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      ))}
    </div>
  )
}
