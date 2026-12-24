import { describe, expect, it } from 'vitest'
import { layerSlides, relayout, totalWidth } from './carousel'
import { FORMAT_PRESETS } from './platform-presets'
import { starterTemplates } from './starter-templates'

describe('starter templates', () => {
  const starters = starterTemplates()

  it('are the same objects each time, with their own ids and names', () => {
    expect(starterTemplates()).toBe(starters)
    expect(new Set(starters.map((t) => t.id)).size).toBe(starters.length)
    expect(new Set(starters.map((t) => t.name)).size).toBe(starters.length)
  })

  it.each(starters.map((t) => [t.name, t.doc] as const))('%s has a photo on every slide, in any format', (_, doc) => {
    for (const { width: slideW, height: slideH } of FORMAT_PRESETS) {
      const d = relayout(doc, { ...doc, slideW, slideH })
      expect(d.layers).toHaveLength(doc.layers.length)
      expect(new Set(d.layers.flatMap((l) => layerSlides(d, l))).size).toBe(d.count)
      for (const l of d.layers) {
        const cx = l.x + l.width / 2
        const cy = l.y + l.height / 2
        expect(cx > 0 && cx < totalWidth(d) && cy > 0 && cy < d.slideH).toBe(true)
      }
    }
  })
})
