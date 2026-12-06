import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { reactErrorHandler } from '@sentry/react'
import { startCrashReports } from './lib/sentry'
import { routeTree } from './routeTree.gen'
import './index.css'
import './editor.css'
import './landing.css'

// As early as the app's own code starts, so an error while it starts is caught too.
startCrashReports()

const router = createRouter({
  routeTree,
  // Match Vite `base` (e.g. `/stitcher` on GitHub Pages)
  basepath: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
  defaultPreload: 'intent',
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// React hands these errors to Sentry (when crash reports are on) and still logs them as before.
const logged = (error: unknown, info: { componentStack?: string | null }) => console.error(error, info.componentStack)
const uncaught = reactErrorHandler()

createRoot(document.getElementById('root')!, {
  onUncaughtError: (error, info) => {
    uncaught(error, info)
    logged(error, info)
  },
  onCaughtError: reactErrorHandler(logged),
  onRecoverableError: reactErrorHandler(logged),
}).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
