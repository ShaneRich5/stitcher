import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ErrorEvent } from '@sentry/react'
import { crashReportsOn, scrub, setCrashReportsOn, toCrashReport } from './crash-reports'
import type { IssueContext } from './report-issue'

const ctx: IssueContext = {
  tool: 'Collage',
  mode: 'Studio',
  page: '/stitcher/collage',
  build: 'index-B5uVGA1I.js',
  browser: 'Mozilla/5.0 (Windows NT 10.0) Chrome/141.0',
  screen: '1440 × 900 at 2×',
}

/** An event as the SDK might hand it over, with everything the report must leave out. */
function sdkEvent(): ErrorEvent {
  return {
    type: undefined,
    event_id: 'abc123',
    timestamp: 1_700_000_000,
    platform: 'javascript',
    level: 'error',
    release: 'deadbeef',
    environment: 'production',
    sdk: { name: 'sentry.javascript.react', version: '11.23.0', integrations: ['GlobalHandlers'] },
    exception: {
      values: [
        {
          type: 'Error',
          value: 'Could not decode IMG_2041.HEIC from blob:https://shanerich5.github.io/1f2e-33',
          mechanism: { type: 'onerror', handled: false, data: { function: 'onload' } },
          stacktrace: {
            frames: [
              {
                filename: 'https://shanerich5.github.io/stitcher/assets/index-B5uVGA1I.js',
                function: 'decode',
                lineno: 1,
                colno: 2048,
                in_app: true,
                vars: { file: 'IMG_2041.HEIC' },
                context_line: 'decode(file)',
              },
            ],
          },
        },
      ],
    },
    breadcrumbs: [{ category: 'ui.click', message: 'button "Export"' }],
    user: { id: 'u1', ip_address: '203.0.113.9', email: 'someone@example.com' },
    extra: { projectName: 'Beach trip' },
    tags: { custom: 'x' },
    contexts: { culture: { locale: 'en-US', timezone: 'America/New_York' } },
    request: { url: 'https://shanerich5.github.io/stitcher/collage?photo=IMG_1.jpg', cookies: { a: 'b' } },
    debug_meta: { images: [{ type: 'sourcemap', code_file: 'index.js', debug_id: 'd1' }] },
  }
}

describe('toCrashReport', () => {
  const report = toCrashReport(sdkEvent(), ctx, 'https://shanerich5.github.io')

  it('holds only the fields the privacy page lists, plus Sentry’s bookkeeping', () => {
    expect(Object.keys(report).filter((k) => report[k as keyof ErrorEvent] !== undefined).sort()).toEqual(
      [
        'contexts',
        'debug_meta',
        'environment',
        'event_id',
        'exception',
        'level',
        'platform',
        'release',
        'request',
        'sdk',
        'tags',
        'timestamp',
      ].sort(),
    )
  })

  it('leaves out breadcrumbs, the user, extras and anything the SDK adds', () => {
    expect(report.breadcrumbs).toBeUndefined()
    expect(report.user).toBeUndefined()
    expect(report.extra).toBeUndefined()
    expect(JSON.stringify(report)).not.toMatch(/Beach trip|someone@|203\.0\.113|en-US|America\/New_York|IMG_/)
  })

  it('keeps the error’s message and stack trace, without file names or local URLs', () => {
    const [e] = report.exception!.values!
    expect(e.type).toBe('Error')
    expect(e.value).toBe('Could not decode [file name] from [local url]')
    expect(e.mechanism).toEqual({ type: 'onerror', handled: false })
    expect(e.stacktrace!.frames).toEqual([
      {
        filename: 'https://shanerich5.github.io/stitcher/assets/index-B5uVGA1I.js',
        function: 'decode',
        lineno: 1,
        colno: 2048,
        in_app: true,
      },
    ])
  })

  it('says where it happened, the build, the browser and the screen, as Report an issue does', () => {
    expect(report.tags).toEqual({ tool: 'Collage', mode: 'Studio', build: 'index-B5uVGA1I.js' })
    expect(report.request).toEqual({
      url: 'https://shanerich5.github.io/stitcher/collage',
      headers: { 'User-Agent': ctx.browser },
    })
    expect(report.contexts).toEqual({ screen: { size: '1440 × 900 at 2×' } })
  })

  it('tells Sentry never to store the address it came from', () => {
    expect(report.sdk).toEqual({
      name: 'sentry.javascript.react',
      version: '11.23.0',
      settings: { infer_ip: 'never' },
    })
  })

  it('names the home page when there’s no tool', () => {
    const home = toCrashReport(sdkEvent(), { ...ctx, tool: null, mode: null, page: '/stitcher/' }, 'https://x.io')
    expect(home.tags).toEqual({ tool: 'Home page', mode: 'none', build: 'index-B5uVGA1I.js' })
  })
})

describe('scrub', () => {
  it('takes out photo, video and archive names, and blob, data and file URLs', () => {
    expect(scrub('Failed on "My Trip 2.jpeg" and clip.MOV')).toBe('Failed on [file name] and [file name]')
    expect(scrub('Bad image data:image/png;base64,iVBOR')).toBe('Bad image [local url]')
    expect(scrub('Not found: file:///C:/Users/x/a.png')).toBe('Not found: [local url]')
    expect(scrub('export.zip is too big')).toBe('[file name] is too big')
  })

  it('leaves code and ordinary messages alone', () => {
    expect(scrub("Cannot read properties of undefined (reading 'width')")).toBe(
      "Cannot read properties of undefined (reading 'width')",
    )
    expect(scrub('index-B5uVGA1I.js failed')).toBe('index-B5uVGA1I.js failed')
    expect(scrub(undefined)).toBeUndefined()
  })
})

describe('the crash reports switch', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is on until someone turns it off, and remembers either way', () => {
    expect(crashReportsOn()).toBe(true)
    setCrashReportsOn(false)
    expect(crashReportsOn()).toBe(false)
    expect(localStorage.getItem('stitcher.crashReports')).toBe('off')
    setCrashReportsOn(true)
    expect(crashReportsOn()).toBe(true)
  })
})
