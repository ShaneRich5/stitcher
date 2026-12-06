export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Save a file. With `share`, phones get the share sheet (with Save to Photos / Files) where the
 * browser can share files; a long encode may have used up the tap that allows it, so anything
 * other than the person cancelling falls back to a plain download.
 */
export async function saveFile(blob: Blob, filename: string, { share = false }: { share?: boolean } = {}): Promise<void> {
  if (share && typeof navigator.canShare === 'function') {
    const file = new File([blob], filename, { type: blob.type })
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] })
        return
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  downloadBlob(blob, filename)
}
