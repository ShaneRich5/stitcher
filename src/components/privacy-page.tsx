import { useSyncExternalStore } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CRASH_REPORT_FIELDS,
  NEVER_SENT,
  crashReportsOn,
  setCrashReportsOn,
  subscribeCrashReports,
} from '../lib/crash-reports'
import { AppNav, FeatureRequestLink, ReportIssueLink } from './app-nav'

/**
 * What Stitcher keeps on the device, what it sends when something breaks, and the switch that
 * turns that off. The lists come from crash-reports.ts, which builds every report from the same
 * list, so this page says what's actually sent.
 */
export function PrivacyPage() {
  const on = useSyncExternalStore(subscribeCrashReports, crashReportsOn, () => true)
  return (
    <>
      <AppNav />
      <main className="landing privacy">
        <article className="privacy-body">
          <h1>Privacy</h1>
          <p className="privacy-lede">
            Stitcher runs in your browser. Your photos and videos never leave your device: cutouts, exports and
            saved projects are all made and kept on it. There’s no account and no analytics.
          </p>

          <section aria-labelledby="privacy-device">
            <h2 id="privacy-device">What stays on your device</h2>
            <p>
              The photos and videos you add, the cutouts made from them and everything you export. Projects you’re
              working on are saved in this browser’s own storage so they’re there when you come back. Clearing
              your browser’s site data for Stitcher removes them.
            </p>
          </section>

          <section aria-labelledby="privacy-crashes">
            <h2 id="privacy-crashes">Crash reports</h2>
            <p>
              When something breaks, Stitcher sends a crash report to{' '}
              <a href="https://sentry.io" target="_blank" rel="noopener noreferrer">
                Sentry
              </a>
              , an error tracking service, so the bug can be found and fixed. Only errors are reported. While
              things work, nothing is sent.
            </p>
            <div className="privacy-columns">
              <div>
                <h3>A crash report has</h3>
                <ul className="privacy-list">
                  {CRASH_REPORT_FIELDS.map((field) => (
                    <li key={field}>{field}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>It never has</h3>
                <ul className="privacy-list never">
                  {NEVER_SENT.map((field) => (
                    <li key={field}>{field}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p>
              These are the same details “Report an issue” fills in. Sentry keeps reports for a limited time and
              then deletes them; see{' '}
              <a href="https://sentry.io/privacy/" target="_blank" rel="noopener noreferrer">
                Sentry’s privacy policy
              </a>
              .
            </p>

            <label className="privacy-switch">
              <input type="checkbox" checked={on} onChange={(e) => setCrashReportsOn(e.currentTarget.checked)} />
              <span>
                <strong>Send crash reports</strong>
                <span className="privacy-switch-note">
                  {on
                    ? 'On. Turn it off and this browser sends nothing to Sentry.'
                    : 'Off in this browser. Stitcher doesn’t contact Sentry at all.'}
                </span>
              </span>
            </label>
          </section>

          <section aria-labelledby="privacy-downloads">
            <h2 id="privacy-downloads">What Stitcher downloads</h2>
            <p>
              Stitcher is hosted on GitHub Pages, which serves its files like any web host. The first time you cut
              out a subject or find faces, it downloads the model that does it, from Hugging Face or Google. Only
              the model comes down. Your photo stays on your device.
            </p>
          </section>

          <section aria-labelledby="privacy-feedback">
            <h2 id="privacy-feedback">Ideas and bug reports</h2>
            <p>
              Stitcher’s issues live on GitHub, where anyone can read them. <FeatureRequestLink variant="text" />{' '}
              with a short form to describe what you’d like, or <ReportIssueLink variant="text" /> if something
              broke. Either one opens GitHub in a new tab, and nothing is posted until you submit it there.
            </p>
          </section>

          <p className="privacy-back">
            <Link to="/">Back to Stitcher</Link>
          </p>
        </article>
      </main>
    </>
  )
}
