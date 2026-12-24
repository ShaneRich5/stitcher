import { isEmptySlot, layerSlides, MAX_SLIDES, normalizeDegrees, totalWidth, wholeFrame, type LoadedImage } from './carousel'
import { FILM_LOOKS } from './film-looks'
import { OUTLINE_MAX } from './layer-options'
import { fillSlots, readingOrder } from './slots'
import type { CarouselDoc, Layer, LayerLook, LayerOutline, LayerShadow, LightLeaks } from '../types'

/**
 * Carousel templates: a layout to reuse, with an empty slot wherever a photo was. They hold no
 * photos, so they're small, and `parseTemplate` checks every field, since a saved one may come
 * from an older version or from someone else.
 */
export type Template = { id: string; name: string; doc: CarouselDoc }

export const TEMPLATE_NAME_MAX = 60
const MAX_LAYERS = 200

/** A photo that fills the row is a slot the size of the row, not of what hangs over its edges. */
function slotBox(doc: CarouselDoc, l: Layer) {
  const { x, y, width, height } = l
  return l.fit === 'fill' && Math.abs(normalizeDegrees(l.rotation)) < 0.01
    ? { x: 0, y: 0, width: totalWidth(doc), height: doc.slideH }
    : { x, y, width, height }
}

/** What a layer passes on to a template: where it sits and how it's styled, not its photo. */
function toSlot(doc: CarouselDoc, l: Layer): Layer {
  const box = slotBox(doc, l)
  return {
    id: crypto.randomUUID(),
    name: '',
    imageId: '',
    naturalWidth: Math.max(1, Math.round(box.width)),
    naturalHeight: Math.max(1, Math.round(box.height)),
    ...box,
    rotation: l.rotation,
    flipX: false,
    fit: 'free',
    lockAspect: false,
    frame: wholeFrame(),
    // The date stamp belongs to its photo, so it stays behind.
    outline: l.outline,
    shadow: l.shadow,
    blur: l.blur,
    look: l.look,
    locked: l.locked,
    snapOff: l.snapOff,
  }
}

/** Number the slots in the order photos will fill them. */
function nameSlots(doc: CarouselDoc): CarouselDoc {
  const names = new Map(readingOrder(doc).map((l, i) => [l.id, `Slot ${i + 1}`]))
  return { ...doc, layers: doc.layers.map((l) => ({ ...l, name: names.get(l.id)! })) }
}

/** The layers a template would keep: what's shown and on the slides. */
function kept(doc: CarouselDoc): Layer[] {
  return doc.layers.filter((l) => !l.hidden && layerSlides(doc, l).length)
}

export function canMakeTemplate(doc: CarouselDoc): boolean {
  return kept(doc).length > 0
}

export function makeTemplate(doc: CarouselDoc, name: string): Template {
  return {
    id: crypto.randomUUID(),
    name: cleanName(name) || 'My template',
    doc: nameSlots({ ...doc, layers: kept(doc).map((l) => toSlot(doc, l)) }),
  }
}

/**
 * The template as a carousel to work on, with the photos already in `current` put into its slots
 * in order. `left` is how many didn't fit.
 */
export function applyTemplate(current: CarouselDoc, template: Template): { doc: CarouselDoc; left: number } {
  const blank = nameSlots({
    ...template.doc,
    layers: template.doc.layers.map((l) => ({ ...l, id: crypto.randomUUID() })),
  })
  const photos = new Map<string, LoadedImage>()
  for (const l of readingOrder(current)) {
    if (isEmptySlot(l) || l.hidden) continue
    photos.set(l.imageId, { id: l.imageId, name: l.name, naturalWidth: l.naturalWidth, naturalHeight: l.naturalHeight })
  }
  const { doc, rest } = fillSlots(blank, [...photos.values()])
  return { doc, left: rest.length }
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, TEMPLATE_NAME_MAX)
}

// ---------- reading a stored template ----------

type Fields = Record<string, unknown>

const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(v)

/** A finite number kept between two limits, or null when it isn't a number at all. */
function num(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : null
}

function whole(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null
}

function parseOutline(v: unknown): LayerOutline | undefined {
  if (!isFields(v) || !isColor(v.color)) return undefined
  const width = num(v.width, 0, OUTLINE_MAX)
  return width ? { color: v.color, width } : undefined
}

function parseShadow(v: unknown): LayerShadow | undefined {
  if (!isFields(v) || !isColor(v.color)) return undefined
  const blur = num(v.blur, 0, 400)
  const offsetX = num(v.offsetX, -400, 400)
  const offsetY = num(v.offsetY, -400, 400)
  const opacity = num(v.opacity, 0, 1)
  if (blur === null || offsetX === null || offsetY === null || opacity === null) return undefined
  return { color: v.color, blur, offsetX, offsetY, opacity }
}

function parseLook(v: unknown): LayerLook | undefined {
  if (!isFields(v)) return undefined
  const film = FILM_LOOKS.find((f) => f.id === v.film)?.id ?? null
  const amount = (key: string, min: number) => num(v[key], min, 1) ?? 0
  return {
    film,
    strength: num(v.strength, 0, 1) ?? 1,
    brightness: amount('brightness', -1),
    contrast: amount('contrast', -1),
    saturation: amount('saturation', -1),
    warmth: amount('warmth', -1),
    grain: amount('grain', 0),
    vignette: amount('vignette', 0),
  }
}

function parseLeaks(v: unknown): LightLeaks | undefined {
  if (!isFields(v) || !isColor(v.color)) return undefined
  const amount = num(v.amount, 0, 1)
  const seed = num(v.seed, 0, 2 ** 32)
  return amount && seed !== null ? { amount, color: v.color, seed } : undefined
}

function parseSlot(v: unknown, reach: number): Layer | null {
  if (!isFields(v)) return null
  const x = num(v.x, -reach, reach)
  const y = num(v.y, -reach, reach)
  const width = num(v.width, 1, reach)
  const height = num(v.height, 1, reach)
  if (x === null || y === null || width === null || height === null) return null
  return {
    id: crypto.randomUUID(),
    name: '',
    imageId: '',
    naturalWidth: Math.max(1, Math.round(width)),
    naturalHeight: Math.max(1, Math.round(height)),
    x,
    y,
    width,
    height,
    rotation: normalizeDegrees(num(v.rotation, -360, 360) ?? 0),
    flipX: false,
    fit: 'free',
    lockAspect: false,
    frame: wholeFrame(),
    outline: parseOutline(v.outline),
    shadow: parseShadow(v.shadow),
    blur: num(v.blur, 0, 400) || undefined,
    look: parseLook(v.look),
    locked: v.locked === true || undefined,
    snapOff: v.snapOff === true || undefined,
  }
}

/** A template from stored JSON, holding only known fields with sane values, or null if it isn't one. */
export function parseTemplate(v: unknown): Template | null {
  if (!isFields(v) || !isFields(v.doc) || !Array.isArray(v.doc.layers)) return null
  const d = v.doc
  const slideW = whole(d.slideW, 16, 4096)
  const slideH = whole(d.slideH, 16, 4096)
  const count = whole(d.count, 1, MAX_SLIDES)
  if (slideW === null || slideH === null || count === null) return null
  const reach = 2 * Math.max(slideW * count, slideH)
  const slots = v.doc.layers.slice(0, MAX_LAYERS).map((l) => parseSlot(l, reach))
  const layers = slots.filter((l): l is Layer => l !== null)
  if (!layers.length) return null
  return {
    id: typeof v.id === 'string' && v.id ? v.id.slice(0, 64) : crypto.randomUUID(),
    name: (typeof v.name === 'string' && cleanName(v.name)) || 'Template',
    doc: nameSlots({
      slideW,
      slideH,
      count,
      gridCols: whole(d.gridCols, 1, 4) ?? 1,
      gridRows: whole(d.gridRows, 1, 4) ?? 1,
      background: isColor(d.background) ? d.background : null,
      layers,
      lightLeaks: parseLeaks(d.lightLeaks),
    }),
  }
}
