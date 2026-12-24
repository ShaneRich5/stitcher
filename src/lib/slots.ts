import { isEmptySlot, replaceLayerImage, slideIndexAt, type LoadedImage } from './carousel'
import type { CarouselDoc, Layer } from '../types'

/**
 * Empty slots: cropped layers with no photo yet, which templates are made of. Photos go into them
 * in reading order, and each slot keeps its place and shape.
 */

/** Tops closer than this fraction of a slide's height count as one row. */
const ROW = 0.1

/**
 * Layers in the order someone reads the post: slide by slide, then down, then across. A layer sits
 * on the slide under its center, or, when it's wider than a slide, the first one it covers.
 */
export function readingOrder(doc: CarouselDoc, layers: Layer[] = doc.layers): Layer[] {
  const place = (l: Layer) => ({
    slide: slideIndexAt(doc, l.width > doc.slideW * 1.01 ? Math.max(0, l.x) : l.x + l.width / 2),
    row: Math.round(Math.max(0, l.y) / (doc.slideH * ROW)),
    x: l.x,
  })
  return layers
    .map((layer) => ({ layer, at: place(layer) }))
    .sort((a, b) => a.at.slide - b.at.slide || a.at.row - b.at.row || a.at.x - b.at.x)
    .map(({ layer }) => layer)
}

/** Slots still waiting for a photo, in the order they'll be filled. */
export function emptySlots(doc: CarouselDoc): Layer[] {
  return readingOrder(doc, doc.layers.filter((l) => isEmptySlot(l) && !l.hidden))
}

/**
 * Put photos into the empty slots in order, starting with the slot `firstId` when it's given.
 * `rest` is the photos there was no slot for.
 */
export function fillSlots(
  doc: CarouselDoc,
  images: LoadedImage[],
  firstId?: string,
): { doc: CarouselDoc; rest: LoadedImage[] } {
  const slots = emptySlots(doc)
  const first = slots.find((l) => l.id === firstId)
  const order = first ? [first, ...slots.filter((l) => l !== first)] : slots
  const photos = new Map(order.slice(0, images.length).map((l, i) => [l.id, images[i]!]))
  if (!photos.size) return { doc, rest: images }
  const layers = doc.layers.map((l) => {
    const img = photos.get(l.id)
    return img ? replaceLayerImage(doc, l, img) : l
  })
  return { doc: { ...doc, layers }, rest: images.slice(photos.size) }
}
