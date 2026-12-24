import { isEmptySlot, totalWidth } from './carousel'
import { drawEmptySlot, drawLayerContent } from './layer-effects'
import { drawLightLeaks } from './light-leaks'
import type { CarouselDoc, Layer } from '../types'

/** `pxPerWorld` is canvas pixels per world pixel, which effects like shadows need. */
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  pxPerWorld = 1,
  row?: { width: number; height: number },
  /** Whether empty slots are drawn, and with their names. Slides that get posted leave them out. */
  slots: 'none' | 'plain' | 'named' = 'none',
) {
  ctx.save()
  ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2)
  if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180)
  if (layer.flipX) ctx.scale(-1, 1)
  ctx.translate(-layer.width / 2, -layer.height / 2)
  if (!isEmptySlot(layer)) drawLayerContent(ctx, layer, pxPerWorld, { row })
  else if (slots !== 'none') drawEmptySlot(ctx, layer, pxPerWorld, { label: slots === 'named' })
  ctx.restore()
}

/**
 * Rasterize one slide. Layers are drawn straight from their source images, so output quality
 * doesn't depend on the editor's zoom. `fallbackBackground` fills transparent docs (JPEG export).
 * `showSlots` draws a template's empty slots, for the editor's thumbnails.
 */
export function renderSlide(
  doc: CarouselDoc,
  index: number,
  scale = 1,
  fallbackBackground?: string,
  showSlots = false,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(doc.slideW * scale))
  canvas.height = Math.max(1, Math.round(doc.slideH * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const fill = doc.background ?? fallbackBackground
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  ctx.imageSmoothingQuality = 'high'
  ctx.scale(canvas.width / doc.slideW, canvas.height / doc.slideH)
  ctx.translate(-index * doc.slideW, 0)
  const row = { width: totalWidth(doc), height: doc.slideH }
  for (const layer of doc.layers) {
    if (!layer.hidden) drawLayer(ctx, layer, canvas.width / doc.slideW, row, showSlots ? 'plain' : 'none')
  }
  drawLightLeaks(ctx, doc)
  return canvas
}

/** Draw the whole row of slides, with their seams, as a template's picture. */
export function drawRow(canvas: HTMLCanvasElement, doc: CarouselDoc, scale: number) {
  const row = { width: totalWidth(doc), height: doc.slideH }
  canvas.width = Math.round(row.width * scale)
  canvas.height = Math.round(row.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  ctx.fillStyle = doc.background ?? '#ffffff'
  ctx.fillRect(0, 0, row.width, row.height)
  for (const layer of doc.layers) if (!layer.hidden) drawLayer(ctx, layer, scale, row, 'plain')
  drawLightLeaks(ctx, doc)
  ctx.strokeStyle = 'rgba(91, 54, 214, 0.75)'
  ctx.lineWidth = 1.5 / scale
  ctx.setLineDash([6 / scale, 5 / scale])
  ctx.beginPath()
  for (let i = 1; i < doc.count; i++) {
    ctx.moveTo(i * doc.slideW, 0)
    ctx.lineTo(i * doc.slideW, doc.slideH)
  }
  ctx.stroke()
}
