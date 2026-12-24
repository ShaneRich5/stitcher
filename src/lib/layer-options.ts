import type { IconName } from '../components/icons'
import type { FitMode } from '../types'

/** The widest outline, in world pixels. Outline canvases are padded by this much on every side. */
export const OUTLINE_MAX = 40

/** What "Cut out" does with the subject: replace the photo, add it above, or add it over a blur. */
export type CutoutMode = 'replace' | 'layer' | 'portrait'

export const FIT_OPTIONS: { value: FitMode; label: string; hint: string }[] = [
  { value: 'fill', label: 'Fill slides', hint: 'Cover every slide; pick it again to spread over slides you add' },
  { value: 'fit', label: 'Fit', hint: 'Show the whole photo across the slides' },
  { value: 'free', label: 'Free', hint: 'Fit inside one slide, then place it anywhere' },
]

/** Shapes a crop can take, as width over height. */
export const CROP_SHAPES: { id: string; label: string; ratio: number }[] = [
  { id: 'square', label: '1:1', ratio: 1 },
  { id: '4x5', label: '4:5', ratio: 4 / 5 },
  { id: '3x4', label: '3:4', ratio: 3 / 4 },
  { id: '2x3', label: '2:3', ratio: 2 / 3 },
  { id: '9x16', label: '9:16', ratio: 9 / 16 },
  { id: '4x3', label: '4:3', ratio: 4 / 3 },
  { id: '3x2', label: '3:2', ratio: 3 / 2 },
  { id: '16x9', label: '16:9', ratio: 16 / 9 },
]

export const CUTOUT_OPTIONS: { mode: CutoutMode; icon: IconName; label: string; hint: string }[] = [
  { mode: 'replace', icon: 'cutout', label: 'Remove background', hint: 'Swap the photo for its subject' },
  { mode: 'layer', icon: 'layers', label: 'Cut out to new layer', hint: 'Keep the photo, with the subject on top' },
  { mode: 'portrait', icon: 'aperture', label: 'Portrait', hint: 'Blur the photo behind a sharp subject' },
]
