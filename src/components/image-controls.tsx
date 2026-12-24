import { useRef } from 'react'
import { FRAME_MAX_ZOOM, isEmptySlot, isLowRes, layerUpscale, photoBox } from '../lib/carousel'
import { DATE_STAMP_FORMATS } from '../lib/date-stamp'
import { FILM_LOOKS, isNeutralLook, NEUTRAL_LOOK, withFilm } from '../lib/film-looks'
import { getImage } from '../lib/image-registry'
import { lookSwatch } from '../lib/layer-effects'
import { CROP_SHAPES, CUTOUT_OPTIONS, FIT_OPTIONS, OUTLINE_MAX, type CutoutMode } from '../lib/layer-options'
import { IMAGE_ACCEPT, listFiles } from '../lib/load-image'
import type { DateStampFormat, FilmLookId, FitMode, Layer, LayerLook, LayerOutline, LayerShadow } from '../types'
import { Icon, type IconName } from './icons'

export type { CutoutMode }

export type EffectsPatch = Partial<Pick<Layer, 'outline' | 'shadow' | 'blur' | 'look' | 'dateStamp'>>

/** The desktop bar: `compact` is one row of quick actions, `detailed` adds the sliders and full notes. */
export type ControlsDetail = 'compact' | 'detailed'

export type ImageControlsProps = {
  layer: Layer
  zoom: number
  /** `toolbar` is the bar under the canvas on desktop; `sheet` sits in the phone dock. */
  variant: 'toolbar' | 'sheet'
  /** Toolbar only: how much it shows, and switching that. The sheet always shows everything. */
  detail?: ControlsDetail
  onDetail?: (detail: ControlsDetail) => void
  /** Every layer, so one can be picked when they're stacked too closely to click. */
  layers: Layer[]
  onSelectLayer: (id: string) => void
  onFit: (fit: FitMode) => void
  onZoom: (zoom: number) => void
  onRotate: (degrees: number) => void
  onRotate90: () => void
  onFlip: () => void
  onToggleLock: () => void
  /** Turn snapping to the slide sides and guides off for this image, or back on. */
  onToggleSnap: () => void
  /** Cover the current slide edge to edge, cropping what would spill onto the others. */
  onFillSlide: () => void
  /** Choose which part of the photo shows, and in what shape. */
  onCrop: () => void
  onReplace: (file: File) => void
  onDuplicate: () => void
  onCutout: (mode: CutoutMode) => void
  /** Start tapping the subject to cut out, for a photo with more than one. */
  onChooseSubject: () => void
  /** True while a cutout is being made, which disables the cutout actions. */
  removingBackground: boolean
  /** How many of this image's faces a slide edge runs through. */
  facesOnEdge: number
  /** Move the image just enough to take its faces off the slide edges. */
  onNudge: () => void
  /** `coalesce` names a slider or picker, so dragging it is one undo step. */
  onEffects: (patch: EffectsPatch, coalesce?: string) => void
  /** Give every photo this one's look. Left out when there's only one photo. */
  onLookToAll?: () => void
  /** Turn the date stamp on, with the photo's own date. */
  onDateStampOn: () => void
  onForward: () => void
  onBackward: () => void
  onDelete: () => void
  /** Studio can hide or lock a layer; Quick only says so, with a way to undo it. */
  onToggleHidden?: () => void
  onToggleLocked?: () => void
}

const DEFAULT_OUTLINE: LayerOutline = { color: '#ffffff', width: 12 }
const DEFAULT_SHADOW: LayerShadow = { color: '#000000', blur: 24, offsetX: 0, offsetY: 12, opacity: 0.35 }
const MAX_BLUR = 60

const LOOK_CHOICES: { id: FilmLookId | null; name: string }[] = [{ id: null, name: 'None' }, ...FILM_LOOKS]

type LookSlider = Exclude<keyof LayerLook, 'film'>

/** Sliders from 0 are percentages; sliders from -1 are signed, with 0 in the middle. */
const FILM_SLIDERS: { key: LookSlider; label: string; min: number }[] = [
  { key: 'grain', label: 'Grain', min: 0 },
  { key: 'vignette', label: 'Vignette', min: 0 },
]
const ADJUST_SLIDERS: { key: LookSlider; label: string; min: number }[] = [
  { key: 'brightness', label: 'Brightness', min: -1 },
  { key: 'contrast', label: 'Contrast', min: -1 },
  { key: 'saturation', label: 'Saturation', min: -1 },
  { key: 'warmth', label: 'Warmth', min: -1 },
]

function ToolButton({
  icon,
  label,
  onClick,
  danger,
  pressed,
  disabled,
}: {
  icon: IconName
  label: string
  onClick: () => void
  danger?: boolean
  pressed?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={`tool-btn ${danger ? 'danger' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
      <span className="tool-btn-label">{label}</span>
    </button>
  )
}

function px(n: number): string {
  return Math.round(n).toLocaleString()
}

/** Controls for the selected image only. */
export function ImageControls({
  layer,
  zoom,
  variant,
  detail = 'detailed',
  onDetail,
  layers,
  onSelectLayer,
  onFit,
  onZoom,
  onRotate,
  onRotate90,
  onFlip,
  onToggleLock,
  onToggleSnap,
  onFillSlide,
  onCrop,
  onReplace,
  onDuplicate,
  onCutout,
  onChooseSubject,
  removingBackground,
  facesOnEdge,
  onNudge,
  onEffects,
  onLookToAll,
  onDateStampOn,
  onForward,
  onBackward,
  onDelete,
  onToggleHidden,
  onToggleLocked,
}: ImageControlsProps) {
  const replaceRef = useRef<HTMLInputElement>(null)
  const cutoutMenuRef = useRef<HTMLDetailsElement>(null)
  const isSheet = variant === 'sheet'
  const compact = !isSheet && detail === 'compact'

  // An empty slot can be placed and styled; the rest needs a photo.
  const empty = isEmptySlot(layer)
  const lowRes = isLowRes(layer)
  const drawn = photoBox(layer)
  const lowResDetail =
    `This photo is ${px(layer.naturalWidth)} × ${px(layer.naturalHeight)} px but is stretched to ` +
    `${px(drawn.width)} × ${px(drawn.height)} px, so it will look soft when exported. ` +
    'Zoom it out or use a larger photo.'

  const faceDetail =
    'A slide edge runs through this face, so it will look cut in half when the post is seen one slide ' +
    'at a time. Nudge moves the photo just enough to clear it.'

  const cutoutLabel = removingBackground ? 'Removing background…' : 'Cut out'
  const menuItem = (key: string, icon: IconName, label: string, hint: string, onClick: () => void) => (
    <button
      key={key}
      type="button"
      className="tool-btn tool-menu-item"
      title={hint}
      disabled={removingBackground}
      onClick={() => {
        if (cutoutMenuRef.current) cutoutMenuRef.current.open = false
        onClick()
      }}
    >
      <Icon name={icon} />
      <span className="tool-menu-text">
        <span>{label}</span>
        {isSheet ? null : <small>{hint}</small>}
      </span>
    </button>
  )
  const cutoutActions = [
    ...CUTOUT_OPTIONS.map((o) => menuItem(o.mode, o.icon, o.label, o.hint, () => onCutout(o.mode))),
    menuItem('choose', 'target', 'Choose subject…', 'Tap the one to cut out, when there are several', onChooseSubject),
  ]

  const effects = <EffectsFields layer={layer} onEffects={onEffects} onDateStampOn={onDateStampOn} />
  const looks = <LookFields layer={layer} onEffects={onEffects} onLookToAll={onLookToAll} />

  return (
    <div
      className={`image-controls is-${variant} ${compact ? 'is-compact' : 'is-detailed'}`}
      role="toolbar"
      aria-label={`Edit ${layer.name}`}
    >
      {/* Lines: what the layer is and how it sits, the sliders (detailed only), then the tools. */}
      <div className="controls-line">
        <LayerPicker layers={layers} selectedId={layer.id} onSelect={onSelectLayer} />

        {lowRes ? (
          <span className="low-res-note" title={lowResDetail}>
            <Icon name="alert" size={14} />
            <span>
              {compact ? 'Low res ' : 'Low resolution · '}
              {layerUpscale(layer).toFixed(1)}×{isSheet ? <small>{lowResDetail}</small> : null}
            </span>
          </span>
        ) : null}

        {layer.hidden && onToggleHidden ? (
          <span className="low-res-note" title="Hidden in Studio, so it isn't drawn or exported">
            <Icon name="eye-off" size={14} />
            <span>Hidden</span>
            <button type="button" className="note-btn" onClick={onToggleHidden}>
              Show
            </button>
          </span>
        ) : null}

        {layer.locked && onToggleLocked ? (
          <span className="low-res-note" title="Locked in Studio, so it can't be moved on the canvas">
            <Icon name="lock" size={14} />
            <span>Locked</span>
            <button type="button" className="note-btn" onClick={onToggleLocked}>
              Unlock
            </button>
          </span>
        ) : null}

        {facesOnEdge ? (
          <span className="low-res-note" title={faceDetail}>
            <Icon name="alert" size={14} />
            <span>
              {compact
                ? facesOnEdge === 1
                  ? 'Face on edge'
                  : `${facesOnEdge} faces on edges`
                : facesOnEdge === 1
                  ? 'Face on a slide edge'
                  : `${facesOnEdge} faces on slide edges`}
              {isSheet ? <small>{faceDetail}</small> : null}
            </span>
            <button type="button" className="note-btn" onClick={onNudge}>
              Nudge
            </button>
          </span>
        ) : null}

        <div className="segmented" role="group" aria-label="Fit">
          {FIT_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              title={o.hint}
              className={`seg-btn ${layer.fit === o.value ? 'on' : ''}`}
              aria-pressed={layer.fit === o.value}
              onClick={() => onFit(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="controls-line">
        {compact ? null : (
          <>
            <label className="range-field">
              <span>Zoom</span>
              <input
                type="range"
                min={0.2}
                max={4}
                step={0.01}
                value={Math.min(4, Math.max(0.2, zoom))}
                onChange={(e) => onZoom(Number(e.target.value))}
              />
              <output>{Math.round(zoom * 100)}%</output>
            </label>

            <label className="range-field">
              <span>Rotate</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={Math.round(layer.rotation)}
                onChange={(e) => onRotate(Number(e.target.value))}
              />
              <output>{Math.round(layer.rotation)}°</output>
            </label>
          </>
        )}
      </div>

      <div className="controls-line">
        <div className="tool-row">
          <ToolButton icon="rotate" label="Rotate 90°" onClick={onRotate90} />
          {empty ? null : <ToolButton icon="flip" label="Flip" onClick={onFlip} pressed={layer.flipX} />}
          <ToolButton
            icon={layer.lockAspect ? 'lock' : 'unlock'}
            label={layer.lockAspect ? 'Aspect locked' : 'Aspect unlocked'}
            onClick={onToggleLock}
            pressed={layer.lockAspect}
          />
          <ToolButton
            icon="magnet"
            label={layer.snapOff ? 'Snapping off' : 'Snapping on'}
            onClick={onToggleSnap}
            pressed={!layer.snapOff}
          />
          <ToolButton icon="fill-slide" label="Fill this slide" onClick={onFillSlide} />
          {empty ? null : <ToolButton icon="crop" label="Crop" onClick={onCrop} pressed={!!layer.frame} />}
          <ToolButton icon="forward" label="Bring forward" onClick={onForward} />
          <ToolButton icon="backward" label="Send backward" onClick={onBackward} />
          <ToolButton icon="copy" label="Duplicate" onClick={onDuplicate} />
          {isSheet ? (
            empty ? null : cutoutActions
          ) : (
            <>
              {empty ? null : (
                <>
                  <details ref={cutoutMenuRef} className="popover tool-popover">
                    <summary className="tool-btn" title={cutoutLabel} aria-label={cutoutLabel}>
                      <Icon name="cutout" />
                    </summary>
                    <div className="popover-panel tool-menu">{cutoutActions}</div>
                  </details>
                  <details className="popover tool-popover">
                    <summary className="tool-btn" title="Look" aria-label="Look">
                      <Icon name="look" />
                    </summary>
                    <div className="popover-panel effects-panel look-panel">{looks}</div>
                  </details>
                </>
              )}
              <details className="popover tool-popover">
                <summary className="tool-btn" title="Effects" aria-label="Effects">
                  <Icon name="sparkle" />
                </summary>
                <div className="popover-panel effects-panel">{effects}</div>
              </details>
            </>
          )}
          <input
            ref={replaceRef}
            type="file"
            accept={IMAGE_ACCEPT}
            className="visually-hidden"
            tabIndex={-1}
            onChange={(e) => {
              const [file] = listFiles(e.target.files)
              if (file) onReplace(file)
              e.target.value = ''
            }}
          />
          {empty ? (
            <button type="button" className="picker-action is-done" onClick={() => replaceRef.current?.click()}>
              <Icon name="image" size={16} />
              Add a photo
            </button>
          ) : (
            <ToolButton icon="replace" label="Replace" onClick={() => replaceRef.current?.click()} />
          )}
          <ToolButton icon="trash" label="Delete" onClick={onDelete} danger />
          {onDetail ? (
            <button
              type="button"
              className="detail-btn"
              aria-pressed={!compact}
              title={compact ? 'Show zoom, rotate and the full notes' : 'Back to one row'}
              onClick={() => onDetail(compact ? 'detailed' : 'compact')}
            >
              {compact ? 'More' : 'Less'}
            </button>
          ) : null}
        </div>
      </div>

      {isSheet ? (
        <>
          {empty ? null : (
            <div className="control-fields effects-fields">
              <span className="control-label">Look</span>
              {looks}
            </div>
          )}
          <div className="control-fields effects-fields">
            <span className="control-label">Effects</span>
            {effects}
          </div>
        </>
      ) : null}
    </div>
  )
}

/** Outline, shadow, blur and the date stamp. The toolbar's popover, the phone sheet and Studio share them. */
export function EffectsFields({
  layer,
  onEffects,
  onDateStampOn,
}: Pick<ImageControlsProps, 'layer' | 'onEffects' | 'onDateStampOn'>) {
  const { outline, shadow, dateStamp } = layer
  const blur = layer.blur ?? 0
  return (
    <>
      <div className="effect-group">
        <label className="check-line">
          <input
            type="checkbox"
            checked={!!outline}
            onChange={(e) => onEffects({ outline: e.target.checked ? DEFAULT_OUTLINE : undefined })}
          />
          Outline
        </label>
        {outline ? (
          <>
            <label className="range-field">
              <span>Width</span>
              <input
                type="range"
                min={1}
                max={OUTLINE_MAX}
                step={1}
                value={Math.min(OUTLINE_MAX, outline.width)}
                onChange={(e) => onEffects({ outline: { ...outline, width: Number(e.target.value) } }, 'outline-width')}
              />
              <output>{Math.round(outline.width)} px</output>
            </label>
            <label className="range-field color-field">
              <span>Color</span>
              <input
                type="color"
                value={outline.color}
                onChange={(e) => onEffects({ outline: { ...outline, color: e.target.value } }, 'outline-color')}
              />
            </label>
          </>
        ) : null}
      </div>

      <div className="effect-group">
        <label className="check-line">
          <input
            type="checkbox"
            checked={!!shadow}
            onChange={(e) => onEffects({ shadow: e.target.checked ? DEFAULT_SHADOW : undefined })}
          />
          Shadow
        </label>
        {shadow ? (
          <>
            <label className="range-field">
              <span>Softness</span>
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={shadow.blur}
                onChange={(e) => onEffects({ shadow: { ...shadow, blur: Number(e.target.value) } }, 'shadow-blur')}
              />
              <output>{Math.round(shadow.blur)} px</output>
            </label>
            <label className="range-field">
              <span>Offset</span>
              <input
                type="range"
                min={0}
                max={60}
                step={1}
                value={shadow.offsetY}
                onChange={(e) => onEffects({ shadow: { ...shadow, offsetY: Number(e.target.value) } }, 'shadow-offset')}
              />
              <output>{Math.round(shadow.offsetY)} px</output>
            </label>
            <label className="range-field">
              <span>Strength</span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={shadow.opacity}
                onChange={(e) =>
                  onEffects({ shadow: { ...shadow, opacity: Number(e.target.value) } }, 'shadow-opacity')
                }
              />
              <output>{Math.round(shadow.opacity * 100)}%</output>
            </label>
          </>
        ) : null}
      </div>

      <label className="range-field">
        <span>Blur</span>
        <input
          type="range"
          min={0}
          max={MAX_BLUR}
          step={1}
          value={Math.min(MAX_BLUR, blur)}
          onChange={(e) => onEffects({ blur: Number(e.target.value) || undefined }, 'blur')}
        />
        <output>{Math.round(blur)} px</output>
      </label>

      {isEmptySlot(layer) ? null : <div className="effect-group">
        <label className="check-line" title="The date in the corner, from when the photo was taken">
          <input
            type="checkbox"
            checked={!!dateStamp}
            onChange={(e) => (e.target.checked ? onDateStampOn() : onEffects({ dateStamp: undefined }))}
          />
          Date stamp
        </label>
        {dateStamp ? (
          <>
            <label className="range-field">
              <span>Date</span>
              <input
                type="date"
                value={dateStamp.date}
                required
                onChange={(e) => {
                  if (e.target.value) onEffects({ dateStamp: { ...dateStamp, date: e.target.value } }, 'stamp-date')
                }}
              />
            </label>
            <label className="range-field">
              <span>Style</span>
              <select
                value={dateStamp.format}
                onChange={(e) =>
                  onEffects({ dateStamp: { ...dateStamp, format: e.target.value as DateStampFormat } })
                }
              >
                {DATE_STAMP_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}
      </div>}
    </>
  )
}

/** Film looks and the adjustment sliders. */
export function LookFields({ layer, onEffects, onLookToAll }: Pick<ImageControlsProps, 'layer' | 'onEffects' | 'onLookToAll'>) {
  const look = layer.look ?? NEUTRAL_LOOK
  const setLook = (next: LayerLook, coalesce?: string) =>
    onEffects({ look: isNeutralLook(next) ? undefined : next }, coalesce)
  const lookSlider = ({ key, label, min }: { key: LookSlider; label: string; min: number }) => {
    const value = Math.round(look[key] * 100)
    return (
      <label key={key} className="range-field">
        <span>{label}</span>
        <input
          type="range"
          min={min}
          max={1}
          step={0.01}
          value={look[key]}
          onChange={(e) => setLook({ ...look, [key]: Number(e.target.value) }, `look-${key}`)}
        />
        <output>{min < 0 ? `${value > 0 ? '+' : ''}${value}` : `${value}%`}</output>
      </label>
    )
  }
  return (
    <>
      <div className="look-swatches" role="radiogroup" aria-label="Film look">
        {LOOK_CHOICES.map((c) => (
          <button
            key={c.id ?? 'none'}
            type="button"
            role="radio"
            aria-checked={look.film === c.id}
            className={`look-swatch ${look.film === c.id ? 'on' : ''}`}
            onClick={() => {
              if (look.film !== c.id) setLook(withFilm(look, c.id))
            }}
          >
            <img src={lookSwatch(layer, c.id)} alt="" width={60} height={60} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      {look.film ? lookSlider({ key: 'strength', label: 'Strength', min: 0 }) : null}
      {FILM_SLIDERS.map(lookSlider)}
      <span className="look-heading">Adjust</span>
      {ADJUST_SLIDERS.map(lookSlider)}
      <div className="look-actions">
        {onLookToAll ? (
          <button
            type="button"
            className="look-btn"
            title="Give every photo in the carousel this look"
            disabled={!layer.look}
            onClick={onLookToAll}
          >
            Apply to all photos
          </button>
        ) : null}
        <button type="button" className="look-btn" disabled={!layer.look} onClick={() => onEffects({ look: undefined })}>
          Reset
        </button>
      </div>
    </>
  )
}

/**
 * The selected layer's name, which opens a list of every layer (top of the stack first) to pick
 * from: the way to reach a photo that others cover on the canvas.
 */
export function LayerPicker({
  layers,
  selectedId,
  onSelect,
}: {
  layers: Layer[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  const selected = layers.find((l) => l.id === selectedId)
  const label = selected?.name ?? `${layers.length} ${layers.length === 1 ? 'layer' : 'layers'}`
  return (
    <details ref={ref} className="popover tool-popover layer-picker">
      <summary className="layer-picker-summary" title="Pick a layer, even one hidden under others">
        <Icon name="layers" size={14} />
        <span className="layer-picker-name">{label}</span>
      </summary>
      <div className="popover-panel layer-list" role="group" aria-label="Layers, top first">
        {[...layers].reverse().map((l, i) => (
          <button
            key={l.id}
            type="button"
            className={`layer-item ${l.id === selectedId ? 'on' : ''}`}
            aria-current={l.id === selectedId ? 'true' : undefined}
            onClick={() => {
              if (ref.current) ref.current.open = false
              onSelect(l.id)
            }}
          >
            <span className="layer-item-thumb is-transparent">
              {getImage(l.imageId) ? <img src={getImage(l.imageId)!.url} alt="" /> : null}
            </span>
            <span className="layer-item-name">{l.name}</span>
            <span className="layer-item-num">{layers.length - i}</span>
          </button>
        ))}
      </div>
    </details>
  )
}

type CropProps = {
  variant: 'toolbar' | 'sheet'
  layer: Layer
  /** Width over height for the frame. */
  onShape: (ratio: number) => void
  onZoom: (zoom: number) => void
  onCenter: () => void
  /** Show the whole photo again. */
  onRemove: () => void
  onDone: () => void
}

/** Shown in place of the image controls while a photo is being cropped. */
export function CropPanel({ variant, layer, onShape, onZoom, onCenter, onRemove, onDone }: CropProps) {
  const ratio = layer.width / layer.height
  const original = layer.naturalWidth / Math.max(1, layer.naturalHeight)
  const near = (r: number) => Math.abs(r - ratio) / ratio < 0.005
  const shape = CROP_SHAPES.find((s) => near(s.ratio))
  const zoom = layer.frame?.zoom ?? 1
  return (
    <div className={`image-controls subject-picker crop-panel is-${variant}`} role="toolbar" aria-label={`Crop ${layer.name}`}>
      <span className="picker-hint">Drag the photo to choose what shows. Drag the frame’s handles to reshape it.</span>
      <label className="range-field">
        <span>Shape</span>
        <select
          value={shape?.id ?? (near(original) ? 'original' : '')}
          onChange={(e) => onShape(CROP_SHAPES.find((s) => s.id === e.target.value)?.ratio ?? original)}
        >
          <option value="" disabled>
            Custom
          </option>
          <option value="original">Original</option>
          {CROP_SHAPES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="range-field">
        <span>Zoom</span>
        <input
          type="range"
          aria-label="Photo zoom"
          min={1}
          max={FRAME_MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => onZoom(Number(e.target.value))}
        />
        <output>{Math.round(zoom * 100)}%</output>
      </label>
      <div className="tool-row">
        <ToolButton icon="target" label="Center the photo" onClick={onCenter} />
        <button type="button" className="picker-action" onClick={onRemove}>
          Remove crop
        </button>
        <button type="button" className="picker-action is-done" onClick={onDone}>
          <Icon name="check" size={16} />
          Done
        </button>
      </div>
    </div>
  )
}

type PickerProps = {
  variant: 'toolbar' | 'sheet'
  /** Loading or working text; null while it waits for taps. */
  status: string | null
  /** Taps so far. */
  points: number
  /** True once there's a subject to cut out. */
  canConfirm: boolean
  onUndo: () => void
  onCancel: () => void
  onConfirm: (mode: CutoutMode) => void
}

/** Shown in place of the image controls while the subject to cut out is being tapped. */
export function SubjectPicker({ variant, status, points, canConfirm, onUndo, onCancel, onConfirm }: PickerProps) {
  const hint = points
    ? 'Tap to add more. Shift-click or long-press takes a part away.'
    : 'Tap the subject you want to keep.'
  return (
    <div className={`image-controls subject-picker is-${variant}`} role="toolbar" aria-label="Choose subject">
      <span className="picker-hint" aria-live="polite">
        {status ?? hint}
      </span>
      <div className="tool-row">
        <ToolButton icon="undo" label="Undo tap" onClick={onUndo} disabled={!points} />
        <ToolButton icon="close" label="Cancel" onClick={onCancel} />
      </div>
      <div className="tool-row">
        {CUTOUT_OPTIONS.map((o) => (
          <button
            key={o.mode}
            type="button"
            className="picker-action"
            title={o.hint}
            disabled={!canConfirm}
            onClick={() => onConfirm(o.mode)}
          >
            <Icon name={o.icon} />
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
