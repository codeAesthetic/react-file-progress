import type { PhaseWeights, TransferPhase } from './types'

export const DEFAULT_PHASE_WEIGHTS: PhaseWeights = {
  reading: 0.15,
  uploading: 0.85
}

/**
 * XHR fires upload progress far more often than a UI can usefully repaint — a
 * fast connection produces hundreds of events a second, each one a React render
 * if left unthrottled. 100ms is frequent enough to look continuous.
 */
export const DEFAULT_THROTTLE_MS = 100

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

export function toPercent(loaded: number, total: number): number {
  if (!total || total <= 0) return 0
  return clampPercent((loaded / total) * 100)
}

/**
 * Folds a phase's own percentage into the combined 0–100 the UI shows.
 *
 * When no read phase will run, the upload owns the whole bar — otherwise a
 * plain upload would stall at 85% forever.
 */
export function computeOverall(
  phase: TransferPhase,
  percent: number,
  willRead: boolean,
  weights: PhaseWeights = DEFAULT_PHASE_WEIGHTS
): number {
  if (phase === 'success') return 100
  if (phase === 'idle') return 0

  if (!willRead) {
    return phase === 'uploading' ? clampPercent(percent) : 0
  }

  // Normalized so callers can pass ratios, percentages, or anything else with
  // the right proportions.
  const sum = weights.reading + weights.uploading
  const readShare =
    sum > 0 ? weights.reading / sum : DEFAULT_PHASE_WEIGHTS.reading
  const uploadShare = 1 - readShare

  if (phase === 'reading') return clampPercent(percent * readShare)
  if (phase === 'uploading') {
    return clampPercent(readShare * 100 + percent * uploadShare)
  }
  return 0
}

/**
 * Smoothed bytes-per-second readout.
 *
 * Raw deltas between two progress events are extremely noisy — network buffers
 * mean a burst of events can report the same instant rate of zero or a spike of
 * tens of MB/s. An exponential moving average keeps the number readable without
 * holding a history buffer.
 */
export function createSpeedMeter(smoothing = 0.3) {
  let lastTime = 0
  let lastLoaded = 0
  let speed = 0

  return {
    sample(loaded: number, now: number): number {
      if (lastTime === 0) {
        lastTime = now
        lastLoaded = loaded
        return 0
      }
      const elapsed = (now - lastTime) / 1000
      if (elapsed <= 0) return speed

      const instant = (loaded - lastLoaded) / elapsed
      speed = speed === 0 ? instant : speed + smoothing * (instant - speed)
      lastTime = now
      lastLoaded = loaded
      return Math.max(0, speed)
    },
    reset(): void {
      lastTime = 0
      lastLoaded = 0
      speed = 0
    }
  }
}

export function computeEta(
  loaded: number,
  total: number,
  bytesPerSecond: number
): number | null {
  if (!total || bytesPerSecond <= 0 || loaded >= total) return null
  return (total - loaded) / bytesPerSecond
}

export interface Throttled<A extends unknown[]> {
  (...args: A): void
  /** Run any queued call right now. Used at phase boundaries. */
  flush(): void
  /** Drop any queued call. Used once a transfer has failed. */
  cancel(): void
}

/**
 * Leading-edge throttle that also keeps a trailing call.
 *
 * The trailing half matters: without it the last progress event before a
 * transfer completes gets dropped, and bars visibly stop at 97%.
 */
export function throttle<A extends unknown[]>(
  fn: (...args: A) => void,
  ms: number
): Throttled<A> {
  let lastRun = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let queued: A | null = null

  const run = (args: A): void => {
    lastRun = Date.now()
    fn(...args)
  }

  const throttled = ((...args: A): void => {
    if (ms <= 0) {
      run(args)
      return
    }
    const wait = ms - (Date.now() - lastRun)
    if (wait <= 0) {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      queued = null
      run(args)
      return
    }
    queued = args
    if (!timer) {
      timer = setTimeout(() => {
        timer = null
        if (queued) {
          const next = queued
          queued = null
          run(next)
        }
      }, wait)
    }
  }) as Throttled<A>

  throttled.flush = (): void => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (queued) {
      const next = queued
      queued = null
      run(next)
    }
  }

  throttled.cancel = (): void => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    queued = null
  }

  return throttled
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** Used by the default UI, and exported because every consumer rebuilds it. */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const index = Math.min(
    UNITS.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  )
  const value = bytes / Math.pow(1024, index)
  // Whole bytes never need a decimal point.
  const places = index === 0 ? 0 : decimals
  return `${value.toFixed(places)} ${UNITS[index]}`
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '--'
  if (seconds < 60) return `${Math.ceil(seconds)}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${Math.round(seconds % 60)}s`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}
