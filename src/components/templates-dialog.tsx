import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { totalWidth } from '../lib/carousel'
import { FORMAT_PRESETS } from '../lib/platform-presets'
import { drawRow } from '../lib/render-slide'
import { starterTemplates } from '../lib/starter-templates'
import { TEMPLATE_NAME_MAX, type Template } from '../lib/templates'
import type { CarouselDoc } from '../types'
import { Icon } from './icons'

type Props = {
  templates: Template[]
  /** False while there's nothing in the carousel to save. */
  canSave: boolean
  onSave: (name: string) => void
  onApply: (template: Template) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  /** Save templates as a file. */
  onExport: (templates: Template[]) => void
  onImport: (file: File) => void
  onClose: () => void
}

/** Previews are drawn this many pixels wide, for sharp cards on dense screens. */
const PREVIEW_W = 640

function plural(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`
}

function TemplatePreview({ doc }: { doc: CarouselDoc }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scale = PREVIEW_W / totalWidth(doc)
  useEffect(() => {
    if (ref.current) drawRow(ref.current, doc, scale)
  }, [doc, scale])
  return <canvas ref={ref} className="template-preview" aria-hidden="true" />
}

/** A template to use. Starters have no rename, export or delete. */
function TemplateCard({
  template,
  onApply,
  onRename,
  onDelete,
  onExport,
}: { template: Template } & Pick<Props, 'onApply'> & Partial<Pick<Props, 'onRename' | 'onDelete' | 'onExport'>>) {
  const [mode, setMode] = useState<'idle' | 'rename' | 'delete'>('idle')
  const { doc, name, id } = template
  const format = FORMAT_PRESETS.find((p) => p.width === doc.slideW && p.height === doc.slideH)?.label
  const rename = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onRename?.(id, String(new FormData(e.currentTarget).get('name') ?? ''))
    setMode('idle')
  }
  return (
    <li className="template-card">
      <button type="button" className="template-pick" aria-label={`Use ${name}`} onClick={() => onApply(template)}>
        <TemplatePreview doc={doc} />
      </button>
      {mode === 'rename' ? (
        <form className="template-row" onSubmit={rename}>
          <input name="name" aria-label="Template name" defaultValue={name} maxLength={TEMPLATE_NAME_MAX} required autoFocus />
          <button type="submit" className="btn btn-outline">
            Save
          </button>
        </form>
      ) : mode === 'delete' ? (
        <div className="template-row" role="group" aria-label={`Delete ${name}?`}>
          <span className="template-text">Delete it?</span>
          <button type="button" className="btn btn-outline" autoFocus onClick={() => setMode('idle')}>
            Keep
          </button>
          <button type="button" className="btn btn-danger" onClick={() => onDelete?.(id)}>
            Delete
          </button>
        </div>
      ) : (
        <div className="template-row">
          <span className="template-text">
            <strong>{name}</strong>
            <span>
              {plural(doc.count, 'slide')} · {plural(doc.layers.length, 'photo')}
              {format ? ` · ${format}` : ''}
            </span>
          </span>
          {onExport ? (
            <button type="button" className="icon-btn" aria-label={`Export ${name}`} title="Export as a file" onClick={() => onExport([template])}>
              <Icon name="download" size={16} />
            </button>
          ) : null}
          {onRename ? (
            <button type="button" className="icon-btn" aria-label={`Rename ${name}`} title="Rename" onClick={() => setMode('rename')}>
              <Icon name="text" size={16} />
            </button>
          ) : null}
          {onDelete ? (
            <button type="button" className="icon-btn" aria-label={`Delete ${name}`} title="Delete" onClick={() => setMode('delete')}>
              <Icon name="trash" size={16} />
            </button>
          ) : null}
        </div>
      )}
    </li>
  )
}

/** Layouts to start from, saved ones first, and saving the current one. */
export function TemplatesDialog({ templates, canSave, onSave, onApply, onRename, onDelete, onExport, onImport, onClose }: Props) {
  const importRef = useRef<HTMLInputElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  })

  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyDown(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onSave(String(new FormData(e.currentTarget).get('name') ?? ''))
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog templates-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="templates-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="templates-head">
          <h2 id="templates-title">Templates</h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Close" title="Close" onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </div>

        {canSave ? (
          <form className="template-save" onSubmit={save}>
            <label htmlFor="template-name">Save this layout</label>
            <div className="template-save-row">
              {/* The key gives the next save a fresh name. */}
              <input
                key={templates.length}
                id="template-name"
                name="name"
                defaultValue={`My template ${templates.length + 1}`}
                maxLength={TEMPLATE_NAME_MAX}
                required
              />
              <button type="submit" className="btn btn-primary">
                Save
              </button>
            </div>
            <p>Keeps the slides, photo positions, effects and background. Your photos aren’t saved in it.</p>
          </form>
        ) : null}

        <section aria-labelledby="my-templates">
          <div className="templates-section-head">
            <h3 id="my-templates">My templates</h3>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              tabIndex={-1}
              aria-label="Template file"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onImport(file)
                e.target.value = ''
              }}
            />
            <button type="button" className="btn btn-quiet" title="Add templates from a file" onClick={() => importRef.current?.click()}>
              <Icon name="upload" size={16} />
              Import
            </button>
            {templates.length > 1 ? (
              <button type="button" className="btn btn-quiet" title="Save all your templates as one file" onClick={() => onExport(templates)}>
                <Icon name="download" size={16} />
                Export all
              </button>
            ) : null}
          </div>
          {templates.length ? (
            <ul className="template-grid">
              {templates.map((t) => (
                <TemplateCard key={t.id} template={t} onApply={onApply} onRename={onRename} onDelete={onDelete} onExport={onExport} />
              ))}
            </ul>
          ) : (
            <p className="template-none">Nothing saved yet. Lay out a carousel you like, then save it here to use again.</p>
          )}
        </section>

        <section aria-labelledby="starter-templates">
          <h3 id="starter-templates">Starters</h3>
          <ul className="template-grid">
            {starterTemplates().map((t) => (
              <TemplateCard key={t.id} template={t} onApply={onApply} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
