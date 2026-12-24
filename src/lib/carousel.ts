import type { CarouselDoc, FitMode, Layer, LayerFrame } from '../types'

export const MAX_SLIDES = 20
export const QUICK_COUNTS = [2, 3, 4, 5, 6, 8, 10]

export type Box = { x: number; y: number; width: number; height: number }

export type LoadedImage = { id: string; name: string; naturalWidth: number; naturalHeight: number }

export function createDoc(): CarouselDoc {
  return {
    slideW: 1080,
    slideH: 1350,
    count: 3,
    gridCols: 1,
    gridRows: 1,
    background: '#ffffff',
    layers: [],
  }
}

export function totalWidth(doc: CarouselDoc): number {
  return doc.slideW * doc.count
}

export function slideIndexAt(doc: CarouselDoc, x: number): number {
  return Math.max(0, Math.min(doc.count - 1, Math.floor(x / doc.slideW)))
}

export function normalizeDegrees(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180
}

function naturalSize(layer: Pick<Layer, 'naturalWidth' | 'naturalHeight'>): { w: number; h: number } {
  return { w: Math.max(1, layer.naturalWidth || 1), h: Math.max(1, layer.naturalHeight || 1) }
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

/** The shape a layer keeps as it's fitted and zoomed: its box when it's cropped, otherwise the photo's. */
function shapeSize(
  layer: Pick<Layer, 'naturalWidth' | 'naturalHeight' | 'width'> & Partial<Pick<Layer, 'height' | 'frame'>>,
): { w: number; h: number } {
  return layer.frame && layer.height ? { w: Math.max(1, layer.width), h: Math.max(1, layer.height) } : naturalSize(layer)
}

function scaledBox(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
  mode: 'cover' | 'contain',
): Box {
  const s =
    mode === 'cover' ? Math.max(boxW / srcW, boxH / srcH) : Math.min(boxW / srcW, boxH / srcH)
  const width = srcW * s
  const height = srcH * s
  return { x: (boxW - width) / 2, y: (boxH - height) / 2, width, height }
}

function center(b: Box): { cx: number; cy: number } {
  return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }
}

/**
 * Where a layer sits at 100% zoom: covering the whole row (fill), contained in it (fit), or
 * contained in the slide under its center with a small inset (free).
 */
export function baseBox(
  doc: CarouselDoc,
  layer: Pick<Layer, 'naturalWidth' | 'naturalHeight' | 'fit' | 'x' | 'width'> & Partial<Pick<Layer, 'height' | 'frame'>>,
): Box {
  const { w, h } = shapeSize(layer)
  if (layer.fit === 'fill') return scaledBox(w, h, totalWidth(doc), doc.slideH, 'cover')
  if (layer.fit === 'fit') return scaledBox(w, h, totalWidth(doc), doc.slideH, 'contain')
  const i = slideIndexAt(doc, layer.x + layer.width / 2)
  const inset = 0.04
  const b = scaledBox(w, h, doc.slideW * (1 - 2 * inset), doc.slideH * (1 - 2 * inset), 'contain')
  return { ...b, x: b.x + i * doc.slideW + doc.slideW * inset, y: b.y + doc.slideH * inset }
}

export function layerZoom(doc: CarouselDoc, layer: Layer): number {
  return layer.width / Math.max(1e-6, baseBox(doc, layer).width)
}

/** Scale around the layer's center so its width is `zoom` × its base width. */
export function zoomLayer(doc: CarouselDoc, layer: Layer, zoom: number): Layer {
  const base = baseBox(doc, layer)
  const ratio = layer.height / Math.max(1e-6, layer.width)
  const width = base.width * zoom
  const height = width * ratio
  const { cx, cy } = center(layer)
  return { ...layer, width, height, x: cx - width / 2, y: cy - height / 2 }
}

export function resetToFit(doc: CarouselDoc, layer: Layer, fit: FitMode): Layer {
  const next = { ...layer, fit }
  return { ...next, ...baseBox(doc, next) }
}

export function makeLayer(
  doc: CarouselDoc,
  img: LoadedImage,
  fit: FitMode,
  slideIndex = 0,
): Layer {
  const draft: Layer = {
    id: crypto.randomUUID(),
    name: img.name,
    imageId: img.id,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    x: slideIndex * doc.slideW,
    y: 0,
    width: doc.slideW,
    height: doc.slideH,
    rotation: 0,
    flipX: false,
    fit,
    lockAspect: true,
  }
  return resetToFit(doc, draft, fit)
}

// ---------- cropping ----------

export const FRAME_MAX_ZOOM = 4

export function wholeFrame(): LayerFrame {
  return { zoom: 1, focusX: 0.5, focusY: 0.5 }
}

/**
 * Where the whole photo sits in the layer's own unrotated box, in world pixels from the box's
 * top-left. It's the box itself, or bigger than it when the layer is cropped.
 */
export function photoBox(layer: Pick<Layer, 'width' | 'height' | 'naturalWidth' | 'naturalHeight' | 'frame'>): Box {
  const { width: bw, height: bh, frame } = layer
  if (!frame) return { x: 0, y: 0, width: bw, height: bh }
  const { w, h } = naturalSize(layer)
  const s = Math.max(bw / w, bh / h) * clamp(frame.zoom, 1, FRAME_MAX_ZOOM)
  const width = w * s
  const height = h * s
  return { x: (bw - width) * clamp(frame.focusX, 0, 1), y: (bh - height) * clamp(frame.focusY, 0, 1), width, height }
}

/** The part of the photo that shows, as fractions of it, or null when that's all of it. */
export function visiblePart(layer: Parameters<typeof photoBox>[0]): Box | null {
  if (!layer.frame) return null
  const p = photoBox(layer)
  const width = Math.min(1, layer.width / p.width)
  const height = Math.min(1, layer.height / p.height)
  return { x: clamp(-p.x / p.width, 0, 1 - width), y: clamp(-p.y / p.height, 0, 1 - height), width, height }
}

/** Crop a layer to its box. Nothing moves yet; resizing it from here crops instead of stretching. */
export function frameLayer(layer: Layer): Layer {
  return layer.frame ? layer : { ...layer, fit: 'free', lockAspect: false, frame: wholeFrame() }
}

/** Show the whole photo again, with the part that was showing left where it is. */
export function unframeLayer(layer: Layer): Layer {
  if (!layer.frame) return layer
  const p = photoBox(layer)
  const at = localToWorld(layer, p.x + p.width / 2, p.y + p.height / 2)
  return {
    ...layer,
    frame: undefined,
    lockAspect: true,
    width: p.width,
    height: p.height,
    x: at.x - p.width / 2,
    y: at.y - p.height / 2,
  }
}

/** True when a cropped layer shows its whole photo, so the crop does nothing. */
export function showsWholePhoto(layer: Layer): boolean {
  const part = visiblePart(layer)
  return !part || (part.width > 0.999 && part.height > 0.999)
}

/** The frame with the photo's top-left at (`x`, `y`) in the layer's box, kept covering it. */
export function placePhoto(layer: Layer, x: number, y: number): LayerFrame {
  const frame = layer.frame ?? wholeFrame()
  const p = photoBox({ ...layer, frame })
  const focus = (at: number, box: number, photo: number, was: number) =>
    photo - box < 0.01 ? was : clamp(at / (box - photo), 0, 1)
  return {
    ...frame,
    focusX: focus(x, layer.width, p.width, frame.focusX),
    focusY: focus(y, layer.height, p.height, frame.focusY),
  }
}

/** Slide the photo inside its frame by a distance on the canvas, whichever way the layer is turned. */
export function panPhoto(layer: Layer, dx: number, dy: number): Layer {
  if (!layer.frame) return layer
  const p = photoBox(layer)
  const t = (layer.rotation * Math.PI) / 180
  const lx = (dx * Math.cos(t) + dy * Math.sin(t)) * (layer.flipX ? -1 : 1)
  const ly = -dx * Math.sin(t) + dy * Math.cos(t)
  return { ...layer, frame: placePhoto(layer, p.x + lx, p.y + ly) }
}

/** Zoom the photo inside its frame, around the middle of the part that shows. */
export function zoomPhoto(layer: Layer, zoom: number): Layer {
  if (!layer.frame) return layer
  const before = photoBox(layer)
  const next = { ...layer, frame: { ...layer.frame, zoom: clamp(zoom, 1, FRAME_MAX_ZOOM) } }
  const after = photoBox(next)
  const k = after.width / before.width
  const cx = layer.width / 2
  const cy = layer.height / 2
  return { ...next, frame: placePhoto(next, cx - (cx - before.x) * k, cy - (cy - before.y) * k) }
}

/** Give a cropped layer another shape (width over height), keeping its center and its area. */
export function setFrameRatio(layer: Layer, ratio: number): Layer {
  const area = layer.width * layer.height
  const width = Math.sqrt(area * ratio)
  const height = width / ratio
  const { cx, cy } = center(layer)
  return { ...layer, width, height, x: cx - width / 2, y: cy - height / 2 }
}

/** The world point at (`x`, `y`) in a layer's own unrotated, unmirrored box. */
function localToWorld(layer: Layer, x: number, y: number): { x: number; y: number } {
  const dx = (x - layer.width / 2) * (layer.flipX ? -1 : 1)
  const dy = y - layer.height / 2
  const t = (layer.rotation * Math.PI) / 180
  const { cx, cy } = center(layer)
  return { x: cx + dx * Math.cos(t) - dy * Math.sin(t), y: cy + dx * Math.sin(t) + dy * Math.cos(t) }
}

/**
 * Swap a layer to an image cut from its own (`crop`, in the old image's pixels) without moving
 * anything on screen: the box shrinks to the crop and shifts by its offset, mirrored and turned
 * the way the layer is. Fill and fit layers become free, since their 100% size would otherwise
 * be recomputed from the smaller image. A cropped layer swapped to an image of the whole photo
 * keeps its frame; a smaller one stands on its own, without it.
 */
export function cropLayerImage(layer: Layer, img: LoadedImage, crop: Box): Layer {
  const swapped = {
    ...layer,
    name: img.name,
    imageId: img.id,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    fit: 'free' as const,
  }
  if (layer.frame && isWholeImage(layer, crop)) return swapped
  const { w, h } = naturalSize(layer)
  const p = photoBox(layer)
  const width = (crop.width * p.width) / w
  const height = (crop.height * p.height) / h
  const at = imageToWorld(layer, crop.x + crop.width / 2, crop.y + crop.height / 2)
  return { ...swapped, frame: undefined, width, height, x: at.x - width / 2, y: at.y - height / 2 }
}

/** A point in a layer's image pixels, in world pixels: scaled into its box, mirrored and turned. */
export function imageToWorld(layer: Layer, px: number, py: number): { x: number; y: number } {
  const { w, h } = naturalSize(layer)
  const p = photoBox(layer)
  return localToWorld(layer, p.x + (px / w) * p.width, p.y + (py / h) * p.height)
}

/** A world point in a layer's image pixels, or null when it falls outside the part that shows. */
export function worldToImage(layer: Layer, wx: number, wy: number): { x: number; y: number } | null {
  const { w, h } = naturalSize(layer)
  const t = (layer.rotation * Math.PI) / 180
  const { cx, cy } = center(layer)
  const rx = wx - cx
  const ry = wy - cy
  const dx = (rx * Math.cos(t) + ry * Math.sin(t)) * (layer.flipX ? -1 : 1)
  const dy = -rx * Math.sin(t) + ry * Math.cos(t)
  const u = dx / Math.max(1e-6, layer.width) + 0.5
  const v = dy / Math.max(1e-6, layer.height) + 0.5
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  const p = photoBox(layer)
  return { x: ((u * layer.width - p.x) / p.width) * w, y: ((v * layer.height - p.y) / p.height) * h }
}

/**
 * The part of a layer's image that covers slide `slide` edge to edge: the slide's shape, as big
 * as the image allows, centered where the slide's center is on the image now (kept inside it).
 */
export function slideCoverCrop(doc: CarouselDoc, layer: Layer, slide: number): Box {
  const { w, h } = naturalSize(layer)
  const s = Math.max(doc.slideW / w, doc.slideH / h)
  const width = Math.min(w, doc.slideW / s)
  const height = Math.min(h, doc.slideH / s)
  // The slide's center in the image's pixels, as worldToImage finds it but without giving up outside.
  const t = (layer.rotation * Math.PI) / 180
  const { cx, cy } = center(layer)
  const rx = (slide + 0.5) * doc.slideW - cx
  const ry = doc.slideH / 2 - cy
  const dx = (rx * Math.cos(t) + ry * Math.sin(t)) * (layer.flipX ? -1 : 1)
  const dy = -rx * Math.sin(t) + ry * Math.cos(t)
  const px = (dx / Math.max(1e-6, layer.width) + 0.5) * w
  const py = (dy / Math.max(1e-6, layer.height) + 0.5) * h
  return { x: clamp(px - width / 2, 0, w - width), y: clamp(py - height / 2, 0, h - height), width, height }
}

/** True when a crop keeps the whole image, so no new image is needed for it. */
export function isWholeImage(layer: Layer, crop: Box): boolean {
  const { w, h } = naturalSize(layer)
  return crop.width >= w - 0.5 && crop.height >= h - 0.5
}

/** A layer showing `img` (its `slideCoverCrop`, or the same image) over slide `slide` exactly, unturned. */
export function coverSlide(doc: CarouselDoc, layer: Layer, slide: number, img: LoadedImage): Layer {
  return {
    ...layer,
    name: img.name,
    imageId: img.id,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    fit: 'free',
    rotation: 0,
    x: slide * doc.slideW,
    y: 0,
    width: doc.slideW,
    height: doc.slideH,
  }
}

/** A cropped layer's frame, stretched over slide `slide` exactly. The photo still covers it. */
export function frameSlide(doc: CarouselDoc, layer: Layer, slide: number): Layer {
  return { ...layer, fit: 'free', rotation: 0, x: slide * doc.slideW, y: 0, width: doc.slideW, height: doc.slideH }
}

/** The slide "Fill this slide" covers: the one in view if the layer is on it, else the one under its center. */
export function slideToCover(doc: CarouselDoc, layer: Layer, activeSlide: number): number {
  return layerSlides(doc, layer).includes(activeSlide) ? activeSlide : slideIndexAt(doc, layer.x + layer.width / 2)
}

/** The world-space bounding box of a box in a layer's image pixels. */
export function imageBoxToWorld(layer: Layer, box: Box): Box {
  const corners = [
    imageToWorld(layer, box.x, box.y),
    imageToWorld(layer, box.x + box.width, box.y),
    imageToWorld(layer, box.x, box.y + box.height),
    imageToWorld(layer, box.x + box.width, box.y + box.height),
  ]
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** The world-space bounding box of a layer's (rotated) box. */
export function layerBounds(layer: Layer): Box {
  const t = (layer.rotation * Math.PI) / 180
  const width = Math.abs(layer.width * Math.cos(t)) + Math.abs(layer.height * Math.sin(t))
  const height = Math.abs(layer.width * Math.sin(t)) + Math.abs(layer.height * Math.cos(t))
  const { cx, cy } = center(layer)
  return { x: cx - width / 2, y: cy - height / 2, width, height }
}

/** Put `layer` directly above the layer with id `belowId` (or on top if that's gone). */
export function insertLayerAbove(doc: CarouselDoc, belowId: string, layer: Layer): CarouselDoc {
  const i = doc.layers.findIndex((l) => l.id === belowId)
  const layers = [...doc.layers]
  layers.splice(i < 0 ? layers.length : i + 1, 0, layer)
  return { ...doc, layers }
}

/** A copy of a layer, with id `copyId`, placed directly above it. */
export function duplicateLayer(doc: CarouselDoc, id: string, copyId: string): CarouselDoc {
  const layer = doc.layers.find((l) => l.id === id)
  return layer ? insertLayerAbove(doc, id, { ...layer, id: copyId }) : doc
}

/**
 * How far a layer stretches its image. Slides export at one world pixel per pixel, so above 1
 * the export invents pixels and looks soft.
 */
export function layerUpscale(layer: Layer): number {
  const { w, h } = naturalSize(layer)
  const p = photoBox(layer)
  return Math.max(p.width / w, p.height / h)
}

export const LOW_RES_UPSCALE = 1.5

/** A slot from a template that no photo has been put in yet. */
export function isEmptySlot(layer: Pick<Layer, 'imageId'>): boolean {
  return !layer.imageId
}

/** Upscaled enough to look soft. A blurred layer is soft on purpose, so it never counts. */
export function isLowRes(layer: Layer): boolean {
  return !layer.blur && !isEmptySlot(layer) && layerUpscale(layer) > LOW_RES_UPSCALE
}

/** Indexes of the slides a layer's (rotated) box overlaps. */
export function layerSlides(doc: CarouselDoc, layer: Layer): number[] {
  const b = layerBounds(layer)
  if (b.y + b.height <= 0 || b.y >= doc.slideH) return []
  const first = Math.max(0, Math.floor(b.x / doc.slideW))
  const last = Math.min(doc.count - 1, Math.ceil((b.x + b.width) / doc.slideW) - 1)
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, k) => first + k)
}

/** Swap a layer's image, keeping its center and zoom, or its frame if it has one. */
export function replaceLayerImage(doc: CarouselDoc, layer: Layer, img: LoadedImage): Layer {
  const zoom = layerZoom(doc, layer)
  const next = {
    ...layer,
    name: img.name,
    imageId: img.id,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
  }
  if (layer.frame) return { ...next, frame: wholeFrame() }
  const base = baseBox(doc, next)
  const width = base.width * zoom
  const height = base.height * zoom
  const { cx, cy } = center(layer)
  return { ...next, width, height, x: cx - width / 2, y: cy - height / 2 }
}

/** Outline, shadow and blur are world pixels, so they follow the slides when the format changes. */
function scaleEffects(l: Layer, s: number): Layer {
  if (!l.outline && !l.shadow && !l.blur) return l
  return {
    ...l,
    outline: l.outline && { ...l.outline, width: l.outline.width * s },
    shadow: l.shadow && {
      ...l.shadow,
      blur: l.shadow.blur * s,
      offsetX: l.shadow.offsetX * s,
      offsetY: l.shadow.offsetY * s,
    },
    blur: l.blur && l.blur * s,
  }
}

/**
 * Carry layers from `prev` into `next` after the slide count or size changes. Fill/fit layers
 * keep their zoom and offset relative to the row; free layers scale with the slide size, and
 * any that end up entirely past the last slide are dropped. A free layer keeps its shape, except
 * that an unturned crop takes the slide's change of shape, so photos laid edge to edge stay so.
 */
export function relayout(prev: CarouselDoc, next: CarouselDoc): CarouselDoc {
  const sx = next.slideW / prev.slideW
  const sy = next.slideH / prev.slideH
  const sizeChanged = sx !== 1 || sy !== 1
  const width = totalWidth(next)

  const layers = next.layers.flatMap((layer) => {
    const l = sizeChanged ? scaleEffects(layer, Math.min(sx, sy)) : layer
    if (l.fit !== 'free') {
      const oldBase = baseBox(prev, l)
      const newBase = baseBox(next, l)
      const k = newBase.width / Math.max(1e-6, oldBase.width)
      const o = center(l)
      const ob = center(oldBase)
      const nb = center(newBase)
      const w = l.width * k
      const h = l.height * k
      const cx = nb.cx + (o.cx - ob.cx) * k
      const cy = nb.cy + (o.cy - ob.cy) * k
      return [{ ...l, width: w, height: h, x: cx - w / 2, y: cy - h / 2 }]
    }
    let moved = l
    if (sizeChanged) {
      const s = Math.min(sx, sy)
      const reshape = l.frame && Math.abs(normalizeDegrees(l.rotation)) < 0.01
      const o = center(l)
      const w = l.width * (reshape ? sx : s)
      const h = l.height * (reshape ? sy : s)
      moved = { ...l, width: w, height: h, x: o.cx * sx - w / 2, y: o.cy * sy - h / 2 }
    }
    return moved.x >= width ? [] : [moved]
  })

  return { ...next, layers }
}

/** Within half a pixel, so rounding never counts against a layer. */
const EDGE = 0.5

/** An unturned layer that covers every slide of `doc`, as a Fill layer should. */
function coversRow(doc: CarouselDoc, l: Layer): boolean {
  return (
    Math.abs(normalizeDegrees(l.rotation)) < 0.01 &&
    l.x <= EDGE &&
    l.y <= EDGE &&
    l.x + l.width >= totalWidth(doc) - EDGE &&
    l.y + l.height >= doc.slideH - EDGE
  )
}

/** A layer that lies wholly inside the row of slides, as a Fit layer should. */
function fitsRow(doc: CarouselDoc, l: Layer): boolean {
  const b = layerBounds(l)
  return b.x >= -EDGE && b.y >= -EDGE && b.x + b.width <= totalWidth(doc) + EDGE && b.y + b.height <= doc.slideH + EDGE
}

/**
 * Add slides at the end, or take them off the end, without changing the slides that stay: every
 * layer keeps its place and size. Free layers left wholly past the last slide go. A Fill layer that
 * no longer covers every slide, or a Fit layer that no longer fits in the row, becomes free, since
 * it no longer does what its mode says; picking the mode again spreads it over the new row.
 */
export function setSlideCount(doc: CarouselDoc, count: number): CarouselDoc {
  const n = Math.max(1, Math.min(MAX_SLIDES, Math.round(count)))
  if (n === doc.count) return doc
  const next = { ...doc, count: n }
  const width = totalWidth(next)
  const layers = doc.layers.flatMap((l): Layer[] => {
    if (l.fit === 'free') return l.x >= width ? [] : [l]
    const keeps = l.fit === 'fill' ? coversRow(next, l) : fitsRow(next, l)
    return [keeps ? l : { ...l, fit: 'free' }]
  })
  return { ...next, layers }
}

/** Remove one slide; free layers on it go with it and layers to its right shift left. */
export function removeSlide(doc: CarouselDoc, index: number): CarouselDoc {
  if (doc.count <= 1) return doc
  const left = index * doc.slideW
  const right = left + doc.slideW
  const layers = doc.layers.flatMap((l) => {
    if (l.fit !== 'free') return [l]
    const cx = l.x + l.width / 2
    if (cx >= left && cx < right) return []
    return [cx >= right ? { ...l, x: l.x - doc.slideW } : l]
  })
  const prev = { ...doc, layers }
  return relayout(prev, { ...prev, count: doc.count - 1 })
}

export function moveLayer(doc: CarouselDoc, id: string, dir: -1 | 1): CarouselDoc {
  const i = doc.layers.findIndex((l) => l.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= doc.layers.length) return doc
  const layers = [...doc.layers]
  const [item] = layers.splice(i, 1)
  layers.splice(j, 0, item!)
  return { ...doc, layers }
}

/** Move a layer to `index` in the stack (0 is the bottom), as dragging it in a layer list does. */
export function moveLayerTo(doc: CarouselDoc, id: string, index: number): CarouselDoc {
  const i = doc.layers.findIndex((l) => l.id === id)
  const j = Math.max(0, Math.min(doc.layers.length - 1, index))
  if (i < 0 || i === j) return doc
  const layers = [...doc.layers]
  const [item] = layers.splice(i, 1)
  layers.splice(j, 0, item!)
  return { ...doc, layers }
}

/** Instagram's profile grid shows each post's first slide cropped to 3:4, centred. */
export const PROFILE_GRID_RATIO = 3 / 4

/** The part of a slide the profile grid shows, or null when the slide is already 3:4. */
export function profileGridCrop(doc: Pick<CarouselDoc, 'slideW' | 'slideH'>): Box | null {
  const ratio = doc.slideW / doc.slideH
  if (Math.abs(ratio - PROFILE_GRID_RATIO) < 0.005) return null
  if (ratio > PROFILE_GRID_RATIO) {
    const width = doc.slideH * PROFILE_GRID_RATIO
    return { x: (doc.slideW - width) / 2, y: 0, width, height: doc.slideH }
  }
  const height = doc.slideW / PROFILE_GRID_RATIO
  return { x: 0, y: (doc.slideH - height) / 2, width: doc.slideW, height }
}
