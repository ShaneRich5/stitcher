import { useSyncExternalStore } from 'react'
import { parseTemplate, type Template } from './templates'

/** Saved templates, in this browser's localStorage. They hold no photos, so they're a few KB each. */
const KEY = 'stitcher.carousel.templates'

const listeners = new Set<() => void>()
let cached: { raw: string | null; templates: Template[] } = { raw: null, templates: [] }

function read(): Template[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // A browser that blocks storage has no saved templates.
  }
  if (raw === cached.raw) return cached.templates
  let list: unknown = null
  try {
    list = JSON.parse(raw ?? '[]')
  } catch {
    // Not JSON: nothing in it can be read.
  }
  const templates = Array.isArray(list) ? list.map(parseTemplate).filter((t): t is Template => t !== null) : []
  cached = { raw, templates }
  return templates
}

/** Change the saved templates, starting from what's stored now. False when the browser won't store them. */
export function updateTemplates(change: (templates: Template[]) => Template[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(change(read())))
  } catch (e) {
    console.error(e)
    return false
  }
  listeners.forEach((l) => l())
  return true
}

function subscribe(listener: () => void): () => void {
  // Another tab saving or deleting one shows here too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useTemplates(): Template[] {
  return useSyncExternalStore(subscribe, read)
}
