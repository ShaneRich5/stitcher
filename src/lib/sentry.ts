/**
 * Starts Sentry for crash reports, in a build that has a DSN (the deployed site) and only while
 * crash reports are on. Errors only: no tracing, logs, replay, sessions, breadcrumbs or user
 * feedback, and every event goes through toCrashReport, which keeps the fields the privacy page
 * lists and nothing else. See crash-reports.ts.
 */
import {
  browserApiErrorsIntegration,
  dedupeIntegration,
  eventFiltersIntegration,
  functionToStringIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from '@sentry/react'
import { crashReportsOn, subscribeCrashReports, toCrashReport } from './crash-reports'
import { currentIssueContext } from './report-issue'

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined

let started = false

function start() {
  if (started || !DSN || !crashReportsOn()) return
  started = true
  init({
    dsn: DSN,
    release: import.meta.env.VITE_SENTRY_RELEASE as string | undefined,
    environment: import.meta.env.MODE,
    // Only what catches errors. Left out on purpose: breadcrumbs and console (what the user did),
    // browser sessions (a ping on every visit), culture context (language and time zone), and
    // HTTP context (toCrashReport adds the page and user agent itself).
    defaultIntegrations: false,
    integrations: [
      eventFiltersIntegration(),
      functionToStringIntegration(),
      browserApiErrorsIntegration(),
      globalHandlersIntegration(),
      linkedErrorsIntegration(),
      dedupeIntegration(),
    ],
    // The SDK collects user info (so Sentry stores the IP), cookies, headers and query strings by
    // default. None of it: toCrashReport adds back the user agent and the page's path.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      urlQueryParams: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    sendClientReports: false,
    maxBreadcrumbs: 0,
    ignoreErrors: [
      // Browser noise that says nothing about Stitcher.
      'ResizeObserver loop',
      // A deploy replaced this page's build; the app already offers a reload.
      /Failed to fetch dynamically imported module/i,
      /error loading dynamically imported module/i,
      /Importing a module script failed/i,
    ],
    // Extensions' and other sites' scripts.
    allowUrls: [window.location.origin],
    beforeSend: (event) =>
      crashReportsOn()
        ? toCrashReport(event, currentIssueContext(window.location.pathname), window.location.origin)
        : null,
    beforeSendTransaction: () => null,
    beforeBreadcrumb: () => null,
  })
}

/**
 * Starts crash reports now if they're on, and later if someone turns them on. Turned off after
 * starting, beforeSend drops every event, so nothing more is sent.
 */
export function startCrashReports(): void {
  start()
  subscribeCrashReports(start)
}
