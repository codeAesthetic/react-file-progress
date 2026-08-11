/**
 * Progress is reported at most this often, in ms.
 *
 * XHR and the stream reader both fire far more frequently than a UI can
 * usefully repaint — a fast connection produces hundreds of events a second,
 * each one a React render if left unthrottled. 100ms still looks continuous.
 */
export const THROTTLE_MS = 100

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

export function toPercent(loaded: number, total: number): number {
  if (!total || total <= 0) return 0
  return clampPercent((loaded / total) * 100)
}

export interface Throttled<A extends unknown[]> {
  (...args: A): void
  /** Drop any queued call — used once a stage has settled. */
  cancel(): void
}

/**
 * Leading-edge throttle that also keeps a trailing call.
 *
 * The trailing half matters: without it the last progress event before a stage
 * completes gets dropped, and bars visibly stop at 97%.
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
