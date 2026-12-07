/** Original, synthesized preview beat: no copied audio, no network, no export track. */
export const PREVIEW_BPM = 120

export function previewBeatIndex(timeMs: number): number {
  return Math.max(0, Math.floor(timeMs * PREVIEW_BPM / 60000))
}

export function playPreviewBeat(ctx: AudioContext, beat: number): void {
  const now = ctx.currentTime
  const kick = beat % 2 === 0
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = kick ? 'sine' : 'triangle'
  osc.frequency.setValueAtTime(kick ? 130 : 420, now)
  osc.frequency.exponentialRampToValueAtTime(kick ? 48 : 180, now + 0.08)
  gain.gain.setValueAtTime(kick ? 0.19 : 0.075, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
  osc.connect(gain).connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.13)
  osc.onended = () => { osc.disconnect(); gain.disconnect() }
}
