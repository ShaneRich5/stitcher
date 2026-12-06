import { useState } from 'react'
import { itemStartMs, windowOwner, type PipDoc } from '../lib/pip'
import { PhotoThumb } from './collage-photos'
import { Icon } from './icons'

type Props = {
  doc: PipDoc
  selectedId: string | null
  onSelect: (index: number) => void
  onReorder: (from: number, to: number) => void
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
export function PipPhotos({ doc, selectedId, onSelect, onReorder }: Props) {
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const finish = () => {
    setDragFrom(null)
    setDropAt(null)
  }

  if (!doc.items.length) return <p className="studio-empty">Add photos and they line up here, first to last.</p>

  return (
    <ol className="photo-rows">
      {doc.items.map((item, i) => {
        const on = item.id === selectedId
        const note = windowNote(doc, i)
        const custom = (item.holdMs ?? null) !== null || (item.transitionMs ?? null) !== null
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
                  {custom ? ' · own timing' : ''}
                </span>
              </span>
            </button>
            <span className="photo-at" title="When it fills the frame">
              {(itemStartMs(doc, i) / 1000).toFixed(1)} s
            </span>
          </li>
        )
      })}
    </ol>
  )
}
