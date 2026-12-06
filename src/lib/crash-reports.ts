/**
 * Crash reports: when something breaks, Stitcher sends Sentry the error and the same few details
 * "Report an issue" fills in, and nothing else. No photos, videos, file names, text, clicks,
 * sessions, timings or replays. The privacy page lists CRASH_REPORT_FIELDS, and toCrashReport
 * builds every event from that list alone, so the page and what's sent can't drift apart.
 *
 * Anyone can turn crash reports off on the privacy page. Off is remembered in this browser, and
 * with it off Sentry is never started, so Stitcher makes no call to it at all.
 *
 * Two settings on the Sentry project (devcore-studios/stitcher) back the page's promise and must
 * stay on: "Prevent storing of IP addresses", and an advanced data scrubbing rule that removes
 * $user.geo.** (Sentry works out a location from the connection even without the IP).
 */
import type { ErrorEvent, Exception, StackFrame } from '@sentry/react'
import type { IssueContext } from './report-issue'

/** What a crash report holds, in the privacy page's words. */
export const CRASH_REPORT_FIELDS = [
  'The error’s message and stack trace: which lines of Stitcher’s own code it went through',
  'The tool you were in, and whether it was in Quick or Studio mode',
  'The page’s address, which is only the tool’s path, like /stitcher/collage',
  'Which build of Stitcher was running',
  'Your browser and its version, from its user agent',
  'The window’s size and pixel ratio',
] as const

/** What a crash report never holds, in the privacy page's words. */
export const NEVER_SENT = [
  'Your photos, videos, cutouts or anything you export',
  'File names, and any text you type',
  'What you click or do in the app, or a recording of your screen',
  'Your IP address or location, an account, or any ID that follows you between visits',
] as const

const STORAGE_KEY = 'stitcher.crashReports'
const listeners = new Set<() => void>()

/** Whether crash reports are on in this browser. They are unless someone turned them off. */
export function crashReportsOn(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setCrashReportsOn(on: boolean): void {
  try {
    if (on) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, 'off')
  } catch {
    // Storage is blocked: the choice lasts until the page closes, through the listeners below.
  }
  for (const listener of listeners) listener()
}

export function subscribeCrashReports(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

const FILE_TYPES = 'jpe?g|png|gif|webp|avif|heic|heif|bmp|tiff?|svg|mp4|mov|m4v|webm|mkv|zip|pdf'
/** A quoted media or document file name, which may have spaces: "My trip 2.jpg". */
const QUOTED_FILE_NAME = new RegExp(`(["'\`])[^"'\`\\n]*\\.(?:${FILE_TYPES})\\1`, 'gi')
/** An unquoted one: IMG_2041.HEIC. */
const FILE_NAME = new RegExp(`[^\\s/\\\\'"\`()<>[\\]]+\\.(?:${FILE_TYPES})\\b`, 'gi')
/** Addresses that point at the user's own data in the page: blob:, data: and file: URLs. */
const LOCAL_URL = /\b(?:blob|data|file):[^\s'"`)>\]]*/gi

/** An error's message with file names and local URLs taken out. */
export function scrub(text: string | undefined): string | undefined {
  return text
    ?.replace(LOCAL_URL, '[local url]')
    .replace(QUOTED_FILE_NAME, '[file name]')
    .replace(FILE_NAME, '[file name]')
}

function frame(f: StackFrame): StackFrame {
  return {
    filename: scrub(f.filename),
    abs_path: scrub(f.abs_path),
    function: f.function,
    module: f.module,
    lineno: f.lineno,
    colno: f.colno,
    in_app: f.in_app,
  }
}

function exception(e: Exception): Exception {
  return {
    type: e.type,
    value: scrub(e.value),
    mechanism: e.mechanism && { type: e.mechanism.type, handled: e.mechanism.handled },
    stacktrace: e.stacktrace && { frames: e.stacktrace.frames?.map(frame) },
  }
}

/**
 * The event Sentry receives: rebuilt from CRASH_REPORT_FIELDS, never the SDK's event with things
 * removed, so anything a future SDK adds stays out until it's on the list.
 */
export function toCrashReport(event: ErrorEvent, ctx: IssueContext, origin: string): ErrorEvent {
  return {
    type: undefined,
    // Sentry's own bookkeeping: which event this is, when, and which SDK and build sent it.
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    release: event.release,
    environment: event.environment,
    // infer_ip: never tells Sentry not to store the address the report came from.
    sdk: event.sdk && { name: event.sdk.name, version: event.sdk.version, settings: { infer_ip: 'never' } },
    // Lets Sentry match the stack trace to the build's source maps.
    debug_meta: event.debug_meta,
    // The error's message and stack trace.
    message: scrub(event.message),
    exception: event.exception && { values: event.exception.values?.map(exception) },
    // The tool's path, and the browser from its user agent.
    request: { url: `${origin}${ctx.page}`, headers: { 'User-Agent': ctx.browser } },
    // The tool, its mode and the build.
    tags: { tool: ctx.tool ?? 'Home page', mode: ctx.mode ?? 'none', build: ctx.build },
    // The window's size and pixel ratio.
    contexts: { screen: { size: ctx.screen } },
  }
}
