import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { sentryVitePlugin } from '@sentry/vite-plugin'

/** GitHub Pages serves a custom 404.html for unknown paths — use the SPA shell. */
function githubPagesSpaFallback(): Plugin {
  let outDir = 'dist'
  return {
    name: 'github-pages-spa-fallback',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const indexHtml = join(outDir, 'index.html')
      if (existsSync(indexHtml)) {
        copyFileSync(indexHtml, join(outDir, '404.html'))
      }
    },
  }
}

/**
 * With a Sentry auth token (the deploy has one), the build makes source maps, uploads them to
 * Sentry so crash reports show Stitcher's own code, and deletes them, so they're never served.
 * Without one (local builds, tests, pull requests) it makes none.
 */
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // Repo Pages URL: https://shanerich5.github.io/stitcher/
  base: command === 'build' ? '/stitcher/' : '/',
  build: { sourcemap: sentryAuthToken ? 'hidden' : false },
  plugins: [
    // Must come before @vitejs/plugin-react
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    githubPagesSpaFallback(),
    sentryAuthToken
      ? sentryVitePlugin({
          org: 'devcore-studios',
          project: 'stitcher',
          authToken: sentryAuthToken,
          release: { name: process.env.VITE_SENTRY_RELEASE },
          sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
          telemetry: false,
        })
      : null,
  ],
}))
