# Stitcher

Stitcher is a free, browser-only image studio for social media creators. Its main tool builds
seamless, swipeable carousels: you lay images across a continuous row of slides and export each
slide as its own image. A second tool turns a sequence of images into a GIF or video, a third
stacks cut-out subjects into a short video collage, and a fourth hides each photo inside the next
and pulls back through them in one video.

Everything runs on your device. There's no account, no upload, no watermark and no paywall. When
something breaks, the live site sends an anonymous crash report, which anyone can turn off; the
[privacy page](https://shanerich5.github.io/stitcher/privacy) lists exactly what's in one.

**Live:** https://shanerich5.github.io/stitcher/

---

## Tools

The landing page at `/` links to each tool.

### Carousel (`/carousel`)

- One row of equal-size **slides**. Images live in a shared space, so a single photo can span
  several slides.
- **Split a photo**: pick a slide count (2 to 20) and a format (4:5, 1:1, 3:4, 2:3, 9:16, 16:9,
  1.91:1); the photo is spread evenly across every slide. Changing either afterwards re-fits it.
- **Add images**: drop, paste or pick several. Each lands on its own slide and can be moved anywhere.
  HEIC photos from an iPhone are converted on your device, and any file that can't be opened says
  why.
- Per-image controls in a bar under the canvas, compact (one row) or detailed (**More**, adds the
  zoom and rotate sliders): Fill / Fit / Free, zoom, rotate (slider or 90 degrees), flip, aspect
  lock, layer order, duplicate (Ctrl/Cmd+D), replace, delete. The image's name opens a list of
  every layer, so a photo hidden under others can still be selected. Drag, resize and rotate on the canvas;
  arrow keys nudge.
- **Crop**: double-click a photo (or **Crop**) to choose the part that shows: drag the photo inside
  its frame, zoom it, pick a shape or pull the handles. The frame keeps its shape when the photo is
  replaced, and the crop can always be changed or taken off.
- **Templates**: save a layout you like and use it again. A template keeps the slides, photo
  positions, effects and background, with an empty slot in place of each photo; the photos
  themselves aren't saved in it. Using one moves the photos you already have into its slots, and
  **Add images** fills the rest in order, or double-click a slot to choose its photo. Empty slots
  are left out of the export. Templates stay in this browser; **Export** and **Import** them as a file
  to back them up, share one or move them to another device. Eight **starters** are built in: White
  border, Wide opener, Scrapbook, Mosaic, Film strip, Gallery wall, Backdrop and Photo essay.
- **Cut out** a photo's subject on your device: remove the background, cut it out to a new layer
  over the untouched photo, or **Portrait** to blur the photo behind a sharp subject. Cutouts are
  trimmed to the subject without moving it. When a photo has several subjects, **Choose subject**
  lets you tap the one to keep (Shift-click or long-press takes a part away) before cutting it out.
- **Effects** per image: an outline and a drop shadow that follow a cutout's edge (the sticker
  look), blur, and a **date stamp**: the orange point-and-shoot date, read from the photo itself.
- **Look** per image: eight film looks with a strength, grain and a vignette, plus brightness,
  contrast, saturation and warmth. **Apply to all photos** gives the whole carousel one look, so
  photos from different phones and days read as one set.
- A **low resolution** warning in the toolbar and on the affected slides when a photo is stretched
  more than 1.5× and would export soft.
- **Faces on a slide edge** are marked on the canvas, since a face cut in half looks broken when the
  post is seen one slide at a time. **Nudge** moves the photo just enough to clear them.
- **Snapping** to slide edges, centers and grid-cut lines.
- **Background** swatches or a custom color, or transparent.
- **Light leaks** under "Style": warm light bleeding across the seams between slides, so it carries
  on as the post is swiped. Shuffle moves them.
- **Zoom and pan**: Ctrl/Cmd + scroll or pinch to zoom (up to 400%), hold Space and drag to pan,
  and **Fit** to go back. Tab through the layers from the keyboard; Enter opens the selected one's
  toolbar.
- **Profile grid** shading shows what Instagram's grid will crop from your first slide.
- **Grid cut**: slice each slide into up to 4 x 4 cells (for profile-grid posts).
- **Swipe preview** shows the slides the way a feed pages through them.
- Undo/redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y).
- **Autosaves** to your browser, so a reload or a closed tab doesn't lose your work. Nothing
  leaves your device.
- **Export** PNG or JPEG (with a quality slider) as one ZIP, or a single file for one slide. On
  phones the Save button opens the share sheet (Save to Photos). **Make a GIF or video** opens the
  slides in the GIF tool as frames.
- Phone layout uses a bottom dock with Carousel and Image tabs.

### GIF (`/gif`)

- **Add frames**: drop, paste or pick several. They play in the order shown in the strip.
- **Frame strip** with thumbnails: drag to reorder, duplicate or remove a frame, click one to
  jump to it.
- **Live preview** with play/pause and frame stepping. Space plays and pauses, arrow keys step,
  Delete removes the frame on screen.
- **Speed** as frame-rate presets (1 to 24 fps) with a precise frame-delay slider under "Style",
  plus an extra hold on the last frame.
- **Timeline view** (the Strip / Timeline switch above the frames): each frame is drawn as wide as
  it is long, with a ruler and a playhead, so you can see the timing rather than read it. Give a
  single frame its own hold, apply that hold to every frame, or reset it to follow the shared
  speed. A frame with its own timing shows its duration in the accent color. The strip stays the
  default; your choice is remembered.
- **Export** as **MP4** (H.264) or **GIF**; WebM, PNG-frame ZIP and JPEG-frame ZIP are under
  "Style → More formats". Output size presets of 1080/720/480, or any size up to 1920.
- Background color, reversed playback and play-once (GIF only).
- Phone layout uses the same bottom dock, with Loop and Export tabs.

### Collage (`/collage`)

- **Add photos**: drop, paste or pick several. Each photo's subject is cut out on your device (the
  background remover downloads once, the first time), with progress in the strip.
- **The video**: each subject appears in turn and stacks on top of the ones before it; a beat later
  that photo fades in behind the stack as the new background.
- **Timing** under "Style": time per photo, how long until the background comes in, fade length
  and a hold at the end.
- **Parallax** under "Style": each subject pushes in ahead of its background, so the stills move
  with a sense of depth. Turn it down, or off, from the same slider.
- **Overlay** color: shown before the first photo, and dims the backgrounds so the subjects stand
  out.
- **Photo strip**: drag to reorder the stack, remove a photo, retry a cutout that failed, or click a
  photo to jump to it.
- **Live preview** with play/pause, a scrubber and photo stepping. Space plays and pauses, arrow
  keys step between photos, Delete removes the selected photo.
- **Export** as **MP4** (H.264) or WebM at 30 fps, in any of the carousel's formats (9:16 by
  default).
- Phone layout uses the bottom dock, with Timing and Export tabs.

### Photo in Photo (`/pip`)

The nested-photo Reel: each photo hides in a window of the next one, and the camera pulls back
from each photo to reveal the one around it, and on through them all (or zooms in the other way).

- **Add photos**: drop, paste or pick several (HEIC included). They play in the order shown; drag
  to reorder. Each photo keeps its own window and timing when it moves.
- **Windows**: pause on a photo and drag its window on the preview, or drag a corner to resize it
  (the window keeps the video's shape). Arrow keys move it, `+` and `-` resize it. Studio adds
  Across / Down / Size sliders, Center, Reset and Apply to all; Quick has three sizes for every
  window at once. New photos get windows spread around the edge, and **Shuffle positions** deals
  every window a new random spot, apart from the ones before and after it.
- **Bulk edit**: tick photos to place or shuffle their windows, set their holds, or delete them
  together (the button or the Delete key, after a confirmation).
- **Direction**: **Zoom out** (the default) pulls back from each photo to reveal it was inside the
  next one; **Zoom in** goes through each window until the next photo fills the frame. Either way
  the photos play in the order shown.
- **Timing**: a hold on each photo and a zoom between photos, as Snappy / Steady / Slow presets or
  set by hand, with Smooth, Fast start or Even easing. Any photo can have its own hold or zoom.
- **Stutter**: on by default, each zoom moves in three quick bursts with a still beat between them;
  the easing shapes every burst. Off, the zoom glides in one move.
- **Loop**: off by default, so the video opens on a clean first photo and ends on the last. On, the
  last photo zooms back to the first and the end meets the start; zooming out, that means photo 1
  opens with the last photo already nested in its window.
- **Shape and size** are set apart: any of the seven shared shapes (9:16 by default) at 1920, 1440,
  1080, 720 or 480 pixels on the long side, so 1080 × 1920, 1920 × 1080 and 1080 × 1080 are all a
  pick away, or a custom size in even pixels. Changing either keeps every window where it was.
  Photos fill the frame (with a crop you can move) or show whole on a background color.
- **Live preview** with play/pause, a scrubber and photo stepping; Studio adds a lane per photo
  showing its hold and its zoom. Space plays and pauses, arrow keys step between photos, Delete
  removes the selected photo.
- **Export** as **MP4** (H.264) or WebM at 30 fps, at exactly the size chosen. On phones the
  share sheet opens where the browser allows (Save to Photos), otherwise it downloads.
- No music yet: export is silent, ready for a sound added on Instagram or TikTok.

---

## Getting started

Requires Node 24 (the version CI uses).

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check + production build to dist/
npm run preview   # serve the production build
npm run lint
npm test          # Vitest unit tests (src/lib/*.test.ts)
npm run test:e2e  # Playwright end-to-end tests (e2e/) against the production build
npm run demo      # record the walkthroughs in e2e/demos/ to demo-videos/*.webm
```

The first time, install the browser the end-to-end tests drive with `npx playwright install chromium`.
Pull requests run both test suites through `.github/workflows/test.yml`; the demos never run there.

To watch the tests or a demo instead of reading results, add `--headed --workers=1` (a browser
window) or `--ui` (Playwright's step-by-step viewer), e.g. `npm run demo -- --ui`. Each run builds
the app and serves it on port 4173, so a run fails if something else is already using that port.
The demo videos are `.webm`; `ffmpeg -i in.webm out.mp4` converts one for sharing.

Every push to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.

### Deploying

The deploy needs a one-time setup, all in the repository's and Sentry's settings:

- **Pages:** Settings → Pages → Source is **GitHub Actions**. The site is served under
  `/stitcher/` (`base` in `vite.config.ts`), and `404.html` is a copy of `index.html` so deep links
  like `/stitcher/carousel` open the app.
- **Crash reports:** the Sentry DSN is in `deploy.yml` (it's public by design). The
  `SENTRY_AUTH_TOKEN` repository secret lets the build upload source maps to Sentry and delete them
  from `dist/`; without it the build simply makes none. Keep it a scoped token, and never commit it.
- **Sentry project settings:** the owner should verify that "Prevent storing of IP addresses" is on
  and a data scrubbing rule removes `$user.geo.**`. The [privacy page](https://shanerich5.github.io/stitcher/privacy)
  relies on both settings (see `src/lib/crash-reports.ts`).

To roll back, revert the bad merge on `main` (a pull request, like any change); the revert deploys
like any push. Re-running an older "Deploy to GitHub Pages" run also works for an emergency, but the
next push to `main` replaces it.

See [production readiness](docs/production-readiness.md) for the latest audit.

---

## Tech stack

| Concern | Library |
| --- | --- |
| App | Vite 8, React 19 (with React Compiler), TypeScript 6 |
| Routing | TanStack Router (file-based, `src/routes/`) |
| Canvas editing | Konva / react-konva |
| Slice export | Native Canvas API + JSZip |
| GIF encoding | gifenc |
| MP4/WebM encoding | Mediabunny (WebCodecs) |
| Styling | Plain CSS in `src/index.css` |

## Docs

- [Architecture](docs/architecture.md): how the code is organized, the coordinate model and the export pipeline.
- [Roadmap](docs/roadmap.md): the feature gap with SCRL and the planned order of work.
- [Production readiness](docs/production-readiness.md): the latest audit, what's fixed and what's left.
- [`.cursorrules`](.cursorrules): project conventions (client-only, kebab-case filenames, etc.).
