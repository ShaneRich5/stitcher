import { useState } from 'react'
import { INSET_PLACEMENTS, PIP_HOLD_PRESETS, itemHoldMs, itemStartMs, windowOwner, type InsetPlacement, type PipDoc } from '../lib/pip'
import { PhotoThumb } from './collage-photos'
import { Icon } from './icons'

type Props = {
  doc: PipDoc
  selectedId: string | null
  onSelect: (index: number) => void
  onReorder: (from: number, to: number) => void
  onPlace: (hostIds: string[], placement: InsetPlacement) => void
  onHold: (ids: string[], ms: number | null) => void
  /** The photos ticked in Bulk edit, in play order; null while it's closed. */
  checked: string[] | null
  onChecked: (ids: string[] | null) => void
  onShuffle: (hostIds: string[]) => void
  onDeleteChecked: () => void
}

/** What a row says about its photo's window: which photo shows inside it, if any. */
function windowNote(doc: PipDoc, index: number): string {
  const n = doc.items.length
  if (n < 2) return 'Add another photo to hide inside it'
  const owner = windowOwner(doc, index)
  if (owner === null) return doc.direction === 'in' ? 'Last photo: nothing inside' : 'First photo: nothing inside'
  const inner = doc.direction === 'in' ? (owner + 1) % n : owner
  return `Photo ${inner + 1} inside`
}

/** The photos in play order. Drag a row to reorder; each keeps its own window and timing. */
export function PipPhotos({ doc, selectedId, onSelect, onReorder, onPlace, onHold, checked, onChecked, onShuffle, onDeleteChecked }: Props) {
  const bulk = checked !== null
  const chosen = checked ?? []
  const [openId, setOpenId] = useState<string | null>(null)
  const valid = doc.items.filter((_, i) => windowOwner(doc, i) !== null).map((i) => i.id)
  const chosenWindows = chosen.filter((id) => valid.includes(id))
  const holdOptions = (
    <>
      <option value="">Set photo hold…</option>
      <option value="default">Use default</option>
      {PIP_HOLD_PRESETS.map((p) => <option key={p.ms} value={p.ms}>{p.label}</option>)}
    </>
  )
  const changeHold = (ids: string[], value: string) => {
    if (value) onHold(ids, value === 'default' ? null : Number(value))
  }
  const options = (
    <>
      <option value="">Move inset…</option>
      <option value="varied">Varied sides</option>
      {INSET_PLACEMENTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
    </>
  )
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const finish = () => {
    setDragFrom(null)
    setDropAt(null)
  }

  if (!doc.items.length) return <p className="studio-empty">Add photos and they line up here, first to last.</p>

  return (
    <div className="pip-photo-list">
      <div className="pip-bulk-controls">
        <button type="button" className="btn btn-outline" aria-expanded={bulk} onClick={() => { onChecked(bulk ? null : []); setOpenId(null) }}>Bulk edit</button>
        {bulk ? (
          <>
            <button type="button" className="btn btn-outline" onClick={() => onChecked(chosen.length === doc.items.length ? [] : doc.items.map((item) => item.id))}>{chosen.length === doc.items.length ? 'Clear all' : 'Select all'}</button>
            <span className="studio-hint">{chosen.length} selected</span>
            <div className="pip-bulk-fields">
              <label>Placement
                <select aria-label="Move selected insets" value="" disabled={!chosenWindows.length} onChange={(e) => { if (e.target.value) onPlace(chosenWindows, e.target.value as InsetPlacement) }}>
                  {options}
                </select>
              </label>
              <label>Hold duration
                <select aria-label="Set selected photo holds" value="" disabled={!chosen.length} onChange={(e) => changeHold(chosen, e.target.value)}>
                  {holdOptions}
                </select>
              </label>
            </div>
            <div className="pip-bulk-actions">
              <button type="button" className="btn btn-outline" disabled={!chosenWindows.length} title="Move the selected photos’ windows to new random spots" onClick={() => onShuffle(chosenWindows)}>
                <Icon name="shuffle" size={16} />
                Shuffle selected
              </button>
              <button type="button" className="btn btn-outline pip-bulk-delete" disabled={!chosen.length} onClick={onDeleteChecked}>
                <Icon name="trash" size={16} />
                Delete selected
              </button>
            </div>
          </>
        ) : valid.length ? (
          <button type="button" className="btn btn-outline" title="Move every window to a new random spot, apart from the ones before and after it" onClick={() => onShuffle(valid)}>
            <Icon name="shuffle" size={16} />
            Shuffle positions
          </button>
        ) : null}
      </div>
    <ol className="photo-rows">
      {doc.items.map((item, i) => {
        const on = item.id === selectedId
        const note = windowNote(doc, i)
        const hold = itemHoldMs(doc, i)
        const expanded = !bulk && openId === item.id
        return (
          <li
            key={item.id}
            className={`layer-row photo-row ${on ? 'on' : ''} ${dropAt === i && dragFrom !== i ? 'drop-target' : ''}`}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              // Marks this as a reorder so the editor's file-drop overlay ignores it.
              e.dataTransfer.setData('text/x-stitcher-frame', String(i))
              setDragFrom(i)
            }}
            onDragOver={(e) => {
              if (dragFrom === null) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              setDropAt(i)
            }}
            onDrop={(e) => {
              if (dragFrom === null) return
              e.preventDefault()
              e.stopPropagation()
              onReorder(dragFrom, i)
              finish()
            }}
            onDragEnd={finish}
          >
            <div className="pip-photo-row-head">
            {bulk ? <input type="checkbox" aria-label={`Select photo ${i + 1}`} checked={chosen.includes(item.id)} onChange={(e) => onChecked(e.target.checked ? [...chosen, item.id] : chosen.filter((id) => id !== item.id))} /> : null}
            <span className="layer-grip" aria-hidden="true">
              <Icon name="grip" size={14} />
            </span>
            <button
              type="button"
              className="layer-row-main"
              aria-current={on ? 'true' : undefined}
              aria-label={`Photo ${i + 1}: ${item.name}, ${note.toLowerCase()}`}
              title="Show this photo. Drag to reorder"
              onClick={() => onSelect(i)}
            >
              <PhotoThumb item={item} background={doc.background} />
              <span className="layer-row-text">
                <span className="layer-row-name">
                  {i + 1}. {item.name}
                </span>
                <span className="layer-row-note">
                  {note}
                  {' · '}{Number((hold / 1000).toFixed(2))}s hold{item.holdMs != null ? ' (custom)' : ''}
                </span>
              </span>
            </button>
            {!bulk ? <button type="button" className="pip-photo-menu-btn" aria-label={`Photo ${i + 1} options`} aria-expanded={expanded} onClick={() => { setOpenId(expanded ? null : item.id); if (!expanded) onSelect(i) }}>
              <span aria-hidden="true">⋯</span>
            </button> : null}
            </div>
            {expanded ? (
              <div className="pip-photo-actions">
                <span className="pip-photo-start">Starts at {(itemStartMs(doc, i) / 1000).toFixed(2)}s</span>
                <label>Hold this photo
                  <select aria-label={`Hold photo ${i + 1}`} value={item.holdMs == null ? 'default' : PIP_HOLD_PRESETS.some((p) => p.ms === item.holdMs) ? String(item.holdMs) : ''} onChange={(e) => changeHold([item.id], e.target.value)}>
                    {holdOptions}
                  </select>
                </label>
                <div className="pip-hold-adjust">
                  <button type="button" className="btn btn-outline" disabled={hold <= 0} onClick={() => onHold([item.id], Math.max(0, hold - 250))} aria-label={`Shorten hold for photo ${i + 1}`}>−0.25s</button>
                  <output>{Number((hold / 1000).toFixed(2))}s</output>
                  <button type="button" className="btn btn-outline" disabled={hold >= 10000} onClick={() => onHold([item.id], Math.min(10000, hold + 250))} aria-label={`Extend hold for photo ${i + 1}`}>+0.25s</button>
                </div>
                {valid.includes(item.id) ? <label>Inset placement
                  <select aria-label={`Move inset in photo ${i + 1}`} value="" onChange={(e) => { if (e.target.value) onPlace([item.id], e.target.value as InsetPlacement) }}>
                    {options}
                  </select>
                </label> : null}
              </div>
            ) : null}
          </li>
        )
      })}
    </ol>
    </div>
  )
}
