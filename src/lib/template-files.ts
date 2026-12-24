import { parseTemplate, type Template } from './templates'

/**
 * Templates as a file, to back up, share or move to another device. It's JSON with a name and a
 * version, so a later format can tell the two apart, and holds no photos.
 */

const KIND = 'stitcher-carousel-templates'
const VERSION = 1
export const TEMPLATE_FILE_MAX_BYTES = 2_000_000
const MAX_TEMPLATES = 200

export function writeTemplateFile(templates: Template[]): string {
  return JSON.stringify({ kind: KIND, version: VERSION, templates: templates.map(({ name, doc }) => ({ name, doc })) }, null, 2)
}

export function templateFileName(templates: Template[]): string {
  if (templates.length !== 1) return 'stitcher-templates.json'
  const slug = templates[0]!.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  return `stitcher-template${slug && `-${slug}`}.json`
}

/** Why a file can't be used, in words to show as they are. */
export class TemplateFileError extends Error {}

/** The templates in a file, each with a new id. `skipped` is how many entries couldn't be read. */
export function readTemplateFile(text: string): { templates: Template[]; skipped: number } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  const file = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  if (file.kind !== KIND || !Array.isArray(file.templates)) throw new TemplateFileError('That isn’t a Stitcher template file')
  if (typeof file.version !== 'number' || file.version > VERSION) {
    throw new TemplateFileError('That file is from a newer Stitcher. Reload the page and try again')
  }
  const entries = file.templates.slice(0, MAX_TEMPLATES)
  const templates = entries
    .map(parseTemplate)
    .filter((t): t is Template => t !== null)
    .map((t) => ({ ...t, id: crypto.randomUUID() }))
  if (!templates.length) throw new TemplateFileError('There are no templates in that file')
  return { templates, skipped: file.templates.length - templates.length }
}

/** What makes two templates the same: everything but the ids. */
function fingerprint({ name, doc }: Template): string {
  return JSON.stringify([name, { ...doc, layers: doc.layers.map((l) => ({ ...l, id: '' })) }])
}

/** The templates in `incoming` that aren't in `saved` yet, so importing a file twice adds nothing. */
export function newTemplates(saved: Template[], incoming: Template[]): Template[] {
  const seen = new Set(saved.map(fingerprint))
  return incoming.filter((t) => {
    const key = fingerprint(t)
    return seen.has(key) ? false : seen.add(key)
  })
}
