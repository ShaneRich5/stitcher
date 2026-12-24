import { describe, expect, it } from 'vitest'
import { createDoc, frameLayer, isEmptySlot, makeLayer, relayout, type LoadedImage } from './carousel'
import { emptySlots, fillSlots, readingOrder } from './slots'
import { applyTemplate, canMakeTemplate, makeTemplate, parseTemplate, TEMPLATE_NAME_MAX } from './templates'
import type { CarouselDoc, Layer } from '../types'

const doc = createDoc()
const image = (id: string, naturalWidth = 1000, naturalHeight = 1500): LoadedImage => ({ id, name: `${id}.jpg`, naturalWidth, naturalHeight })
const at = (id: string, x: number, y: number, width = 400, height = 500, patch: Partial<Layer> = {}): Layer => ({
  ...makeLayer(doc, image(id), 'free'),
  id,
  x,
  y,
  width,
  height,
  ...patch,
})
const withLayers = (...layers: Layer[]): CarouselDoc => ({ ...doc, layers })
const box = ({ x, y, width, height }: Layer) => ({ x, y, width, height })

describe('readingOrder', () => {
  it('goes slide by slide, then down, then across, whatever the stacking', () => {
    const d = withLayers(at('third', 1200, 0), at('second', 600, 700), at('first', 50, 710), at('zeroth', 300, 20))
    expect(readingOrder(d).map((l) => l.id)).toEqual(['zeroth', 'first', 'second', 'third'])
  })

  it('puts a photo wider than a slide on the first slide it covers', () => {
    const d = withLayers(at('later', 700, 900), at('wide', -20, 0, 3280, 1350))
    expect(readingOrder(d).map((l) => l.id)).toEqual(['wide', 'later'])
  })
})

describe('makeTemplate', () => {
  it('keeps each place and style but no photo', () => {
    const outline = { color: '#ffffff', width: 12 }
    const look = { film: 'golden' as const, strength: 1, brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0, vignette: 0 }
    const source = { ...withLayers(at('a', 100, 200, 400, 500, { rotation: 8, outline, look, dateStamp: { date: '2026-12-24', format: 'ymd' } })), background: '#1d1b18' }
    const { doc: t, name } = makeTemplate(source, '  Beach   trip ')
    expect(name).toBe('Beach trip')
    expect(t.background).toBe('#1d1b18')
    expect(t.layers).toHaveLength(1)
    expect(t.layers[0]).toMatchObject({ x: 100, y: 200, width: 400, height: 500, rotation: 8, outline, look, name: 'Slot 1' })
    expect(isEmptySlot(t.layers[0]!)).toBe(true)
    expect(t.layers[0]!.dateStamp).toBeUndefined()
    expect(JSON.stringify(t)).not.toContain('a.jpg')
  })

  it('makes a photo that fills the slides a slot of exactly the slides', () => {
    const source = withLayers(makeLayer(doc, image('pano', 2000, 1500), 'fill'))
    expect(source.layers[0]!.y).toBeLessThan(0)
    expect(box(makeTemplate(source, 'x').doc.layers[0]!)).toEqual({ x: 0, y: 0, width: 3240, height: 1350 })
  })

  it('leaves out hidden photos and ones off the slides', () => {
    const source = withLayers(at('shown', 0, 0), at('hidden', 0, 0, 10, 10, { hidden: true }), at('off', 5000, 0))
    expect(makeTemplate(source, 'x').doc.layers).toHaveLength(1)
    expect(canMakeTemplate(source)).toBe(true)
    expect(canMakeTemplate(withLayers(source.layers[1]!, source.layers[2]!))).toBe(false)
  })
})

describe('fillSlots', () => {
  const blank = makeTemplate(withLayers(at('c', 1200, 0), at('a', 0, 0), at('b', 0, 700)), 'x').doc
  const filled = (d: CarouselDoc) => readingOrder(d).map((l) => l.imageId)

  it('fills in reading order, and says which photos were left over', () => {
    const { doc: two, rest } = fillSlots(blank, [image('p1'), image('p2')])
    expect(filled(two)).toEqual(['p1', 'p2', ''])
    expect(rest).toEqual([])
    const more = fillSlots(two, [image('p3'), image('p4')])
    expect(filled(more.doc)).toEqual(['p1', 'p2', 'p3'])
    expect(more.rest.map((i) => i.id)).toEqual(['p4'])
  })

  it('can start from one slot, then carry on with the others', () => {
    const third = emptySlots(blank)[2]!
    expect(filled(fillSlots(blank, [image('p1'), image('p2')], third.id).doc)).toEqual(['p2', '', 'p1'])
  })

  it('holds every slot’s place and shape, whatever the photo’s', () => {
    const { doc: d } = fillSlots(blank, [image('wide', 4000, 500), image('tall', 200, 3000), image('square', 800, 800)])
    d.layers.forEach((l, i) => {
      expect(box(l)).toEqual(box(blank.layers[i]!))
      expect(l.frame).toEqual({ zoom: 1, focusX: 0.5, focusY: 0.5 })
    })
  })
})

describe('applyTemplate', () => {
  const template = makeTemplate(withLayers(at('a', 0, 0), at('b', 1100, 0)), 'Two')

  it('moves the photos already there into its slots, and counts the ones that don’t fit', () => {
    const current = withLayers(at('x', 2300, 0), at('y', 0, 0), at('z', 1100, 0))
    const { doc: d, left } = applyTemplate(current, template)
    expect(readingOrder(d).map((l) => l.imageId)).toEqual(['y', 'z'])
    expect(left).toBe(1)
  })

  it('leaves slots empty when there are too few photos, and never shares ids between uses', () => {
    const one = applyTemplate(withLayers(at('x', 0, 0)), template)
    expect(emptySlots(one.doc)).toHaveLength(1)
    expect(one.left).toBe(0)
    const two = applyTemplate(doc, template)
    expect(two.doc.layers.some((l) => one.doc.layers.some((o) => o.id === l.id))).toBe(false)
  })

  it('still changes format like any other carousel', () => {
    const { doc: d } = applyTemplate(doc, template)
    const square = relayout(d, { ...d, slideH: 1080 })
    // The slot takes the slide's new shape; the photo in it is only cropped differently.
    expect(box(square.layers[0]!)).toEqual({ x: 0, y: 0, width: 400, height: 400 })
  })
})

describe('parseTemplate', () => {
  const good = makeTemplate(
    { ...withLayers(at('a', 10, 20, 300, 400, { rotation: -5, blur: 8, shadow: { color: '#000000', blur: 20, offsetX: 0, offsetY: 10, opacity: 0.4 } })), lightLeaks: { amount: 0.5, color: '#ff6a1f', seed: 7 } },
    'Good',
  )
  const read = (v: unknown) => parseTemplate(JSON.parse(JSON.stringify(v)))
  const withDoc = (patch: object) => ({ ...good, doc: { ...good.doc, ...patch } })

  it('reads back what was saved', () => {
    const back = read(good)!
    expect(back).toMatchObject({ id: good.id, name: 'Good' })
    const plain = (d: CarouselDoc) => JSON.parse(JSON.stringify({ ...d, layers: d.layers.map((l) => ({ ...l, id: '' })) })) as unknown
    expect(plain(back.doc)).toEqual(plain(good.doc))
  })

  it('refuses what isn’t a template', () => {
    for (const v of [null, 3, 'x', [], {}, { doc: {} }, withDoc({ layers: [] }), withDoc({ count: 0 }), withDoc({ count: 500 }), withDoc({ slideW: '1080' }), withDoc({ slideH: 1e9 }), withDoc({ layers: [{ x: 'a' }] })]) {
      expect(read(v)).toBeNull()
    }
  })

  it('drops bad values and anything it doesn’t know, and never takes a photo', () => {
    const layer = { ...good.doc.layers[0]!, imageId: 'someone-elses', width: 1e12, rotation: 725, outline: { color: 'url(x)', width: 5 }, look: { film: 'nope', grain: 9 }, onload: 'x' }
    const t = read({ extra: 1, ...withDoc({ background: 'javascript:1', layers: [layer] }) })!
    const l = t.doc.layers[0]!
    expect(l.imageId).toBe('')
    expect(l.width).toBeLessThanOrEqual(6480)
    expect(Math.abs(l.rotation)).toBeLessThanOrEqual(180)
    expect(l.outline).toBeUndefined()
    expect(l.look).toMatchObject({ film: null, grain: 1 })
    expect(l).not.toHaveProperty('onload')
    expect(t.doc.background).toBeNull()
    expect(read({ ...good, name: 'n'.repeat(500) })!.name).toHaveLength(TEMPLATE_NAME_MAX)
  })
})

describe('a slot with a cropped photo', () => {
  it('starts centered in the next carousel', () => {
    const l = { ...frameLayer(at('a', 0, 0)), frame: { zoom: 2, focusX: 0, focusY: 1 } }
    expect(makeTemplate(withLayers(l), 'x').doc.layers[0]!.frame).toEqual({ zoom: 1, focusX: 0.5, focusY: 0.5 })
  })
})
