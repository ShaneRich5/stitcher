import { parseTemplate, type Template } from './templates'
import type { Layer, LayerLook } from '../types'

/**
 * The layouts Stitcher comes with. They're plain data, read the same way as a saved template, and
 * each is meant to look unlike the others: how many photos, whether they cross the seams, how
 * much space they leave. All are 4:5 to start with; changing the format carries the slots along.
 */

const W = 1080
const H = 1350

type Slot = Pick<Layer, 'x' | 'y' | 'width' | 'height'> & Partial<Pick<Layer, 'rotation' | 'outline' | 'shadow' | 'blur' | 'look'>>

const at = (x: number, y: number, width: number, height: number, style: Partial<Slot> = {}): Slot => ({ x, y, width, height, ...style })

/** A printed photo lying on the page: a white border and a soft shadow. */
const print = (rotation = 0): Partial<Slot> => ({
  rotation,
  outline: { color: '#ffffff', width: 22 },
  shadow: { color: '#000000', blur: 34, offsetX: 0, offsetY: 14, opacity: 0.28 },
})

/** A thin dark frame hung on a wall. */
const HUNG: Partial<Slot> = {
  outline: { color: '#26231f', width: 14 },
  shadow: { color: '#000000', blur: 40, offsetX: 0, offsetY: 22, opacity: 0.3 },
}

const BLACK_AND_WHITE: LayerLook = {
  film: 'mono',
  strength: 1,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  grain: 0.35,
  vignette: 0.2,
}

const STARTERS: { id: string; name: string; count: number; background: string; slots: Slot[] }[] = [
  {
    id: 'border',
    name: 'White border',
    count: 4,
    background: '#ffffff',
    slots: [0, 1, 2, 3].map((i) => at(i * W + 90, 90, W - 180, H - 180)),
  },
  {
    id: 'wide-and-pair',
    name: 'Wide opener',
    count: 3,
    background: '#f7efe3',
    slots: [at(0, 0, 2 * W, H), at(2 * W + 60, 60, W - 120, 595), at(2 * W + 60, 695, W - 120, 595)],
  },
  {
    id: 'scrapbook',
    name: 'Scrapbook',
    count: 4,
    background: '#eadfcb',
    slots: [
      at(110, 130, 640, 800, print(-5)),
      at(720, 640, 720, 540, print(4)),
      at(1470, 120, 560, 700, print(3)),
      at(1830, 700, 720, 540, print(-4)),
      at(2640, 150, 640, 800, print(5)),
      at(3440, 420, 640, 800, print(-3)),
    ],
  },
  {
    id: 'mosaic',
    name: 'Mosaic',
    count: 3,
    background: '#ffffff',
    slots: [
      at(0, 0, 1400, 800),
      at(1424, 0, 712, 800),
      at(2160, 0, 1080, 800),
      at(0, 824, 760, 526),
      at(784, 824, 1152, 526),
      at(1960, 824, 1280, 526),
    ],
  },
  {
    id: 'film-strip',
    name: 'Film strip',
    count: 5,
    background: '#121110',
    slots: [0, 1, 2, 3, 4, 5].map((i) => at(15 + i * 900, 385, 870, 580, { look: BLACK_AND_WHITE })),
  },
  {
    id: 'gallery',
    name: 'Gallery wall',
    count: 4,
    background: '#ece8e1',
    slots: [
      at(130, 260, 620, 830, HUNG),
      at(880, 330, 480, 330, HUNG),
      at(880, 750, 480, 340, HUNG),
      at(1500, 180, 740, 990, HUNG),
      at(2390, 400, 760, 550, HUNG),
      at(3300, 220, 420, 420, HUNG),
      at(3300, 740, 420, 420, HUNG),
      at(3850, 460, 350, 460, HUNG),
    ],
  },
  {
    id: 'backdrop',
    name: 'Backdrop',
    count: 3,
    background: '#1d1b18',
    slots: [at(0, 0, 3 * W, H, { blur: 30 }), ...[0, 1, 2].map((i) => at(i * W + 170, 190, W - 340, H - 380, print()))],
  },
  {
    id: 'photo-essay',
    name: 'Photo essay',
    count: 5,
    background: '#f7f5f1',
    slots: [
      at(0, 0, W, H),
      at(W + 80, 80, W - 160, 585),
      at(W + 80, 685, W - 160, 585),
      at(2 * W + 200, 250, 2 * W - 400, 850),
      at(4 * W + 80, 80, 450, 585),
      at(4 * W + 550, 80, 450, 585),
      at(4 * W + 80, 685, W - 160, 585),
    ],
  },
]

let starters: Template[] | null = null

/** Built when first asked for, and kept: the ids they're keyed by must not change between renders. */
export function starterTemplates(): Template[] {
  starters ??= STARTERS.map(({ id, name, count, background, slots }) => {
    const template = parseTemplate({ id, name, doc: { slideW: W, slideH: H, count, background, layers: slots } })
    if (!template) throw new Error(`Starter template ${id} is broken`)
    return template
  })
  return starters
}
