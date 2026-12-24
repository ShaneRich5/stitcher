import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { failureMessage } from '../lib/app-update'
import { saveFile } from '../lib/download'
import { hasSeenExample, markExampleSeen } from '../lib/first-use'
import { hasImage } from '../lib/image-registry'
import { listFiles, loadImageFiles } from '../lib/load-image'
import {
  appendItems,
  applyInsetToAll,
  applyPhotoHolds,
  createPipDoc,
  clampInset,
  initialInset,
  placeWindows,
  windowHost,
  type InsetPlacement,
  drawPipFrame,
  exportBlocker,
  itemIndexAt,
  itemStartMs,
  moveItem,
  patchItem,
  pipDurationMs,
  pipViewAt,
  removeItem,
  removeItems,
  resizeDoc,
  shuffleWindows,
  windowContent,
  windowOwner,
  type PipDoc,
  type PipInset,
  type PipItem,
} from '../lib/pip'
import { makePipSample } from '../lib/samples'
import { playPreviewBeat, previewBeatIndex } from '../lib/pip-preview-beat'
import { useMediaQuery } from '../lib/use-media-query'
import { useStoredMode } from '../lib/use-stored-mode'
import { AppNav } from './app-nav'
import { Icon } from './icons'
import { ModeSwitch } from './mode-switch'
import { PipInsetEditor } from './pip-inset-editor'
import { PipInspector, PipVideoFields } from './pip-inspector'
import { PipPhotos } from './pip-photos'
import { PipQuick } from './pip-quick'
import { PipSequence } from './pip-sequence'
import { QuickGuide, type GuideStep } from './quick-guide'
import { StartOverDialog } from './start-over-dialog'
import { StudioRail } from './studio-rail'
import { PipWelcomePreview, ToolWelcome } from './tool-welcome'

/** The preview canvas renders at most this many pixels on its long edge; export is full size. */
const PREVIEW_MAX = 1280
const MODE_KEY = 'stitcher.pip.mode'

const GUIDE: GuideStep[] = [
  {
    target: 'player',
    title: 'This is an example',
    body: 'Four photos, each hidden in a window of the next. The camera pulls back from each one to reveal the photo around it.',
  },
  {
    target: 'photos',
    title: 'Your photos, in order',
    body: 'Each one sits in a window of the one after it. Drag one to move it; its window and timing go with it.',
  },
  {
    target: 'direction',
    title: 'Zoom out, or in',
    body: 'Zoom in plays it the other way: the camera goes through each window until the next photo fills the frame.',
  },
  {
    target: 'window',
    title: 'Place the windows',
    body: 'Pause, then drag a window or its corner on the preview. Open Windows to set every window at once.',
  },
  {
    target: 'add',
    title: 'Now use your own photos',
    body: 'Add a few photos and they replace the example.',
  },
  {
    target: 'export',
    title: 'Export when it looks right',
    body: 'A video in the shape you picked, made on your device.',
  },
]

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable
}

/** A friendlier message when the browser can't encode the chosen size. */
function exportMessage(e: unknown, doc: PipDoc): string {
  const message = e instanceof Error ? e.message : 'Export failed'
  if (/cannot encode/i.test(message)) {
    return `${message} It may not handle ${doc.width} × ${doc.height}: try a smaller size in Studio.`
  }
  return message
}

export function PipMaker() {
  const [doc, setDoc] = useState<PipDoc>(createPipDoc)
  const [timeMs, setTimeMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [beatEnabled, setBeatEnabled] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const lastBeat = useRef<number | null>(null)
  /** Export progress 0–1 while encoding; null when idle. */
  const [exportProgress, setExportProgress] = useState<number | null>(null)
  const [mode, setMode] = useStoredMode(MODE_KEY)
  /** The photo the toolbar and inspector act on; the one on screen until one is picked. */
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** The photos ticked in Bulk edit; null while it's closed. */
  const [checkedIds, setCheckedIds] = useState<string[] | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [startOverOpen, setStartOverOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  /** True while the photos are the sample a first visit opens with; adding photos replaces them. */
  const [sample, setSample] = useState(false)
  /** Bumped by anything that changes the photos wholesale, so a sample still loading doesn't land on top. */
  const sampleRequest = useRef(0)
  const [sampleLoading, setSampleLoading] = useState(() => !hasSeenExample('pip'))
  const [guide, setGuide] = useState(false)
  const noticeTimer = useRef<number | undefined>(undefined)
  /** State rather than a ref, so the canvas is drawn again when switching modes mounts a new one. */
  const [canvasEl, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const isPhone = useMediaQuery('(max-width: 820px)')
  const studio = mode === 'studio'

  const count = doc.items.length
  const hasItems = count > 0
  const durationMs = pipDurationMs(doc)
  const time = Math.min(timeMs, durationMs)
  /** A sequence that doesn't loop stops on its last photo. */
  const atEnd = !doc.loop && time >= durationMs
  const running = playing && durationMs > 0 && !atEnd
  const activeIndex = itemIndexAt(doc, time)
  const exporting = exportProgress !== null
  const previewScale = Math.min(1, PREVIEW_MAX / Math.max(doc.width, doc.height))
  const selected = doc.items.find((i) => i.id === selectedId) ?? doc.items[activeIndex] ?? null
  const blocker = exportBlocker(doc, hasImage)
  /** The ticked photos still here, in play order. */
  const checked = checkedIds && doc.items.map((i) => i.id).filter((id) => checkedIds.includes(id))

  // Paused on a photo in full, its window can be moved: the one showing in that photo's frame.
  const view = pipViewAt(doc, time)
  const editScene = !running && view && view.m === 1 ? view.scene : null
  const owner = editScene !== null ? windowOwner(doc, editScene) : null
  const content = editScene !== null ? windowContent(doc, editScene) : null

  const say = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5000)
  }

  const patch = (next: Partial<PipDoc>) => setDoc((d) => ({ ...d, ...next }))
  const patchOne = (id: string, next: Partial<PipItem>) => setDoc((d) => patchItem(d, id, next))
  const resize = (width: number, height: number) => setDoc((d) => resizeDoc(d, width, height))
  const insetToAll = (inset: PipInset) => setDoc((d) => applyInsetToAll(d, inset))

  const loadSample = (width: number, height: number) => {
    const request = ++sampleRequest.current
    makePipSample(width, height).then(
      (items) => {
        if (request !== sampleRequest.current) return
        setDoc((d) => (d.items.length ? d : { ...d, items }))
        setSample(true)
        setGuide(true)
        setTimeMs(0)
        setPlaying(true)
        setSampleLoading(false)
      },
      (e) => {
        console.error(e)
        setSampleLoading(false)
      },
    )
  }

  /** The landing page's way back to the example. The guide walks Quick's layout, so it switches there. */
  const showExample = () => {
    setMode('quick')
    setSampleLoading(true)
    loadSample(doc.width, doc.height)
  }

  const closeGuide = () => {
    setGuide(false)
    markExampleSeen('pip')
  }

  // The first visit opens on the example, playing. After that, an empty tool is the landing page.
  useEffect(() => {
    if (sampleLoading) loadSample(doc.width, doc.height)
    // Only on arrival: later, an empty doc means the photos were removed on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Play the preview in real time: a loop wraps, a sequence that doesn't loop stops at its end.
  useEffect(() => {
    if (!running) return
    let frame = 0
    let last = performance.now()
    const loop = doc.loop
    const tick = (now: number) => {
      const elapsed = now - last
      last = now
      setTimeMs((t) => {
        const next = Math.min(t, durationMs) + elapsed
        if (next < durationMs) return next
        return loop ? next % durationMs : durationMs
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, durationMs, doc.loop])

  // Original preview-only rhythm. Browser audio starts only after an explicit user gesture.
  useEffect(() => {
    if (!running || !beatEnabled) {
      lastBeat.current = null
      return
    }
    const beat = previewBeatIndex(time)
    if (beat !== lastBeat.current && audio.current?.state === 'running') {
      lastBeat.current = beat
      playPreviewBeat(audio.current, beat)
    }
  }, [running, beatEnabled, time])

  useEffect(() => () => { void audio.current?.close().catch(() => {}) }, [])

  const toggleBeat = async () => {
    if (beatEnabled) { setBeatEnabled(false); return }
    try {
      const ctx = audio.current ?? new AudioContext()
      audio.current = ctx
      await ctx.resume()
      setBeatEnabled(true)
    } catch {
      say('Preview audio is unavailable in this browser.')
    }
  }

  // Redraw on every time step and every edit.
  useEffect(() => {
    const ctx = canvasEl?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(previewScale, 0, 0, previewScale, 0, 0)
    drawPipFrame(ctx, doc, time)
  }, [canvasEl, doc, time, previewScale])

  const togglePlay = () => {
    if (running) {
      setPlaying(false)
      return
    }
    if (atEnd) setTimeMs(0)
    setPlaying(true)
  }

  const addFiles = async (files: File[]) => {
    const { images: loaded, message } = await loadImageFiles(files)
    if (message) say(message)
    if (!loaded.length) return
    const items: PipItem[] = loaded.map((img) => {
      const id = crypto.randomUUID()
      return {
        id,
        name: img.name,
        imageId: img.id,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        inset: initialInset(id),
      }
    })
    // Your first photos replace the sample rather than joining it.
    const replace = sample
    sampleRequest.current++
    setSample(false)
    setGuide(false)
    setSampleLoading(false)
    if (replace) markExampleSeen('pip')
    setDoc((d) => appendItems(replace ? { ...d, items: [] } : d, items))
    if (replace) setSelectedId(null)
    setTimeMs(0)
    setPlaying(false)
  }

  const remove = (id: string) => {
    setDoc((d) => removeItem(d, id))
    if (id === selectedId) setSelectedId(null)
  }

  const removeChecked = () => {
    setDeleteOpen(false)
    if (!checked?.length) return
    const next = removeItems(doc, checked)
    // Stay on the photo that was showing if it's still here, or go back to the first.
    const index = next.items.findIndex((item) => item.id === selected?.id)
    setDoc(next)
    setCheckedIds(next.items.length ? [] : null)
    if (index < 0) setSelectedId(null)
    setPlaying(false)
    setTimeMs(itemStartMs(next, Math.max(0, index)))
  }

  const startOver = () => {
    setStartOverOpen(false)
    setCheckedIds(null)
    setDoc((d) => ({ ...createPipDoc(), width: d.width, height: d.height }))
    setSelectedId(null)
    setTimeMs(0)
    setPlaying(false)
    setSample(false)
    setGuide(false)
    sampleRequest.current++
  }

  /** Show photo `index` in full, paused, with its window ready to move. */
  const seekTo = (index: number) => {
    setPlaying(false)
    setTimeMs(itemStartMs(doc, index))
  }

  const step = (dir: -1 | 1) => {
    if (!hasItems) return
    const next = Math.max(0, Math.min(count - 1, activeIndex + dir))
    setSelectedId(doc.items[next]!.id)
    seekTo(next)
  }

  const select = (index: number) => {
    const item = doc.items[index]
    if (!item) return
    setSelectedId(item.id)
    seekTo(index)
  }

  const move = (dir: -1 | 1) => {
    if (!selected) return
    const from = doc.items.indexOf(selected)
    setDoc((d) => moveItem(d, from, from + dir))
  }

  const runExport = async () => {
    if (exporting) return
    if (blocker) {
      say(blocker)
      return
    }
    setPlaying(false)
    setExportProgress(0)
    const snapshot = doc
    try {
      const { encodeTimelineVideo } = await import('../lib/encode-video')
      const blob = await encodeTimelineVideo(snapshot.format, {
        width: snapshot.width,
        height: snapshot.height,
        durationMs: pipDurationMs(snapshot),
        fps: snapshot.fps,
        draw: (ctx, t) => drawPipFrame(ctx, snapshot, t),
        onProgress: setExportProgress,
      })
      await saveFile(blob, `stitcher-photo-in-photo.${snapshot.format}`, { share: isPhone })
    } catch (e) {
      console.error(e)
      say(failureMessage(e, exportMessage(e, snapshot)))
    } finally {
      setExportProgress(null)
    }
  }

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    // A confirmation has the keyboard to itself.
    if (startOverOpen || deleteOpen) return
    // With photos ticked, Delete means those, even with the focus still on a checkbox.
    const onCheckbox = e.target instanceof HTMLInputElement && e.target.type === 'checkbox'
    if (
      (e.key === 'Delete' || e.key === 'Backspace') && checked?.length && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey &&
      (onCheckbox || !isTypingTarget(e.target)) && !guide
    ) {
      e.preventDefault()
      setDeleteOpen(true)
      return
    }
    if (e.defaultPrevented || isTypingTarget(e.target) || !hasItems || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key.startsWith('Arrow') && selectedId && selected && !guide && !exporting) {
      const index = doc.items.indexOf(selected)
      // Normally edit the inset visible in this photo. For a clean opening photo,
      // move that photo in the next scene instead and show the result.
      const host = windowOwner(doc, index) !== null ? index : windowHost(doc, index)
      const target = host !== null ? windowOwner(doc, host) : null
      if (target !== null && host !== null) {
        const delta = e.shiftKey ? 0.05 : 0.01
        const moves: Record<string, { x: number; y: number }> = {
          ArrowLeft: { x: -delta, y: 0 }, ArrowRight: { x: delta, y: 0 },
          ArrowUp: { x: 0, y: -delta }, ArrowDown: { x: 0, y: delta },
        }
        const move = moves[e.key]
        if (move) {
          e.preventDefault()
          const item = doc.items[target]!
          setDoc((d) => {
            const current = d.items.find((i) => i.id === item.id)
            return current ? patchItem(d, item.id, { inset: clampInset({ ...current.inset, x: current.inset.x + move.x, y: current.inset.y + move.y }) }) : d
          })
          select(host)
          return
        }
      }
    }
    if (e.key === ' ') {
      e.preventDefault()
      togglePlay()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      step(-1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      step(1)
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !guide) {
      e.preventDefault()
      remove(selected.id)
    }
  })

  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    if (isTypingTarget(e.target)) return
    const files = listFiles(e.clipboardData?.files)
    if (files.length) {
      e.preventDefault()
      void addFiles(files)
    }
  })

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e)
    const paste = (e: ClipboardEvent) => onPaste(e)
    window.addEventListener('keydown', down)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('paste', paste)
    }
  }, [])

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const files = listFiles(e.dataTransfer.files)
    if (files.length) void addFiles(files)
  }

  const exportLabel = exporting ? `Encoding ${Math.round((exportProgress ?? 0) * 100)}%` : `Export ${doc.format === 'mp4' ? 'MP4' : 'WebM'}`

  const navActions = (
    <>
      <span className="nav-readout">
        {hasItems ? `${count} photo${count > 1 ? 's' : ''} · ${(durationMs / 1000).toFixed(1)}s` : 'No photos'}
      </span>
      {hasItems ? (
        <button type="button" className="btn btn-outline" aria-pressed={beatEnabled} title="Original 120 BPM preview beat; never included in the export" onClick={() => void toggleBeat()}>
          Preview beat {beatEnabled ? 'on' : 'off'}
        </button>
      ) : null}
    </>
  )

  const navPrimary = (
    <button
        type="button"
        className="btn btn-primary"
        disabled={!!blocker || exporting}
        title={blocker ?? undefined}
        data-guide="export"
        onClick={() => void runExport()}
      >
        <Icon name="download" />
        {exportLabel}
      </button>
  )

  const ownerItem = owner !== null ? doc.items[owner] : undefined
  const player = (
    <div
      className="pip-frame"
      style={{ aspectRatio: `${doc.width} / ${doc.height}`, '--ratio': doc.width / doc.height } as CSSProperties}
    >
      <canvas
        ref={setCanvas}
        className="pip-canvas"
        width={Math.round(doc.width * previewScale)}
        height={Math.round(doc.height * previewScale)}
        aria-label="Photo in Photo preview"
      />
      {ownerItem && content !== null && !exporting ? (
        <PipInsetEditor
          inset={ownerItem.inset}
          label={`Photo ${content + 1}`}
          onChange={(inset) => patchOne(ownerItem.id, { inset })}
        />
      ) : null}
    </div>
  )

  const place = (hostIds: string[], placement: InsetPlacement) => {
    setDoc((d) => placeWindows(d, hostIds, placement))
    const index = doc.items.findIndex((item) => item.id === hostIds[0])
    if (index >= 0) select(index)
  }
  /** Shuffle the windows in these photos. The preview keeps playing, or stays on a photo that changed. */
  const shuffle = (hostIds: string[]) => {
    setDoc(shuffleWindows(doc, hostIds))
    if (!running && !(selected && hostIds.includes(selected.id))) select(doc.items.findIndex((item) => item.id === hostIds[0]))
  }
  const setPhotoHolds = (ids: string[], ms: number | null) => {
    const next = applyPhotoHolds(doc, ids, ms)
    const index = doc.items.findIndex((item) => item.id === selected?.id)
    setDoc(next)
    if (index >= 0) {
      setPlaying(false)
      setTimeMs(itemStartMs(next, index))
    }
  }
  const photos = <PipPhotos doc={doc} selectedId={selected?.id ?? null} onSelect={select} onPlace={place} onHold={setPhotoHolds} onReorder={(from, to) => setDoc((d) => moveItem(d, from, to))}
    checked={checked} onChecked={setCheckedIds} onShuffle={shuffle} onDeleteChecked={() => setDeleteOpen(true)} />

  const inspector = (
    <PipInspector
      variant={isPhone ? 'sheet' : 'panel'}
      doc={doc}
      selected={selected}
      onPatch={patch}
      onResize={resize}
      onPatchItem={patchOne}
      onInsetToAll={insetToAll}
      onMove={move}
      onRemove={remove}
      photos={isPhone ? photos : undefined}
    />
  )

  const scrub = (ms: number) => {
    setPlaying(false)
    setTimeMs(ms)
  }

  const sequence = (
    <PipSequence
      doc={doc}
      timeMs={time}
      durationMs={durationMs}
      playing={running}
      selectedId={selected?.id ?? null}
      onTogglePlay={togglePlay}
      onStep={step}
      onSelect={select}
      onScrub={scrub}
      lanes={!isPhone}
    />
  )

  const chip =
    editScene !== null
      ? content !== null
        ? `Photo ${editScene + 1} · drag or use arrows`
        : `Photo ${editScene + 1}`
      : running
        ? `Photo ${activeIndex + 1}`
        : `Photo ${activeIndex + 1} arriving`

  const stage = (
    <div className="workspace studio-preview">
      {hasItems ? (
        <>
          <span className="stage-chip">
            <strong>{chip}</strong>
            <span>
              {doc.width} × {doc.height}
            </span>
          </span>
          <div className="collage-stage pip-stage">{player}</div>
        </>
      ) : null}
    </div>
  )

  const studioStatus =
    studio && !isPhone && hasItems ? (
      <button type="button" className="btn btn-quiet" onClick={() => setStartOverOpen(true)}>
        <Icon name="restart" size={16} />
        Start over
      </button>
    ) : null

  return (
    <>
      <AppNav actions={navActions} primaryAction={navPrimary} mobileEmpty={!hasItems} status={studioStatus} center={<ModeSwitch mode={mode} onMode={setMode} />} />
      <div
        className={`editor ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDragging(true)
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragging(false)
        }}
        onDrop={onDrop}
      >
        {!hasItems ? (
          sampleLoading ? null : (
            <ToolWelcome
              title="Every photo hidden inside the next."
              lede="Pick a few photos. Each one hides in a window of the next, and the camera pulls back through them all in one video, for Reels and anywhere else. Or zoom in instead."
              chooseLabel="Choose photos"
              onFiles={(files) => void addFiles(files)}
              onExample={showExample}
              preview={<PipWelcomePreview />}
              others={[
                { to: '/carousel', label: 'Carousel' },
                { to: '/gif', label: 'GIF' },
                { to: '/collage', label: 'Collage' },
              ]}
            />
          )
        ) : !studio ? (
          <PipQuick
            doc={doc}
            player={player}
            photos={photos}
            selected={selected}
            timeMs={time}
            durationMs={durationMs}
            playing={running}
            onTogglePlay={togglePlay}
            onScrub={scrub}
            onAddFiles={(files) => void addFiles(files)}
            onPatch={patch}
            onResize={resize}
            onInsetToAll={insetToAll}
            onPatchItem={patchOne}
            onMove={move}
            onRemove={remove}
            onStudio={() => setMode('studio')}
            onStartOver={() => setStartOverOpen(true)}
          />
        ) : isPhone ? (
          <div className="studio is-phone">
            <div className="studio-canvas">{stage}</div>
            {sequence}
            <div className="studio-sheet">{inspector}</div>
          </div>
        ) : (
          <div className="studio">
            <StudioRail addLabel="Add photos" soon={[{ icon: 'text', label: 'Text' }]} onAddFiles={(files) => void addFiles(files)} />
            <aside className="studio-side" aria-label="Photos and video">
              <section className="studio-panel layers-panel" aria-labelledby="photos-heading">
                <h2 id="photos-heading" className="studio-heading">
                  Photos
                </h2>
                <p className="studio-hint">
                  {doc.direction === 'in' ? 'First to last: each hides the next.' : 'First to last: each hides inside the next.'}
                </p>
                {photos}
              </section>
              <section className="studio-panel post-panel" aria-labelledby="video-heading">
                <h2 id="video-heading" className="studio-heading">
                  Video
                </h2>
                <PipVideoFields doc={doc} onPatch={patch} onResize={resize} />
              </section>
            </aside>
            <div className="studio-center">
              {stage}
              {sequence}
            </div>
            <aside className="studio-inspector" aria-label="Inspector">
              {inspector}
            </aside>
          </div>
        )}

        {guide && hasItems ? <QuickGuide label="Photo in Photo quick guide" steps={GUIDE} onClose={closeGuide} /> : null}
        {dragging ? <div className="drop-overlay">Drop to add photos</div> : null}
        {notice ? (
          <div className="toast" role="status">
            {notice}
          </div>
        ) : null}
      </div>
      {startOverOpen ? (
        <StartOverDialog
          description={`This removes all ${count} ${count === 1 ? 'photo' : 'photos'}, their windows and timing. Stitcher only keeps your work in this browser, so it can't be brought back. Export first if you want to keep it.`}
          onConfirm={startOver}
          onCancel={() => setStartOverOpen(false)}
        />
      ) : null}
      {deleteOpen && checked?.length ? (
        <StartOverDialog
          title={`Delete ${checked.length} ${checked.length === 1 ? 'photo' : 'photos'}?`}
          confirmLabel="Delete"
          description={`This removes ${checked.length === count ? 'every photo' : checked.length === 1 ? 'the selected photo' : 'the selected photos'} from the video, with their windows and timing. It can't be undone, but the files on your device stay where they are.`}
          onConfirm={removeChecked}
          onCancel={() => setDeleteOpen(false)}
        />
      ) : null}
    </>
  )
}
