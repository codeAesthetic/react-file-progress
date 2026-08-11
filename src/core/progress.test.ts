import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  clampPercent,
  computeEta,
  computeOverall,
  createSpeedMeter,
  formatBytes,
  formatDuration,
  throttle,
  toPercent
} from './progress'

describe('percentages', () => {
  it('clamps out-of-range and non-finite values', () => {
    expect(clampPercent(-10)).toBe(0)
    expect(clampPercent(140)).toBe(100)
    expect(clampPercent(Number.NaN)).toBe(0)
  })

  it('treats an unknown total as zero rather than dividing by it', () => {
    expect(toPercent(50, 0)).toBe(0)
    expect(toPercent(50, 200)).toBe(25)
  })
})

describe('computeOverall', () => {
  it('gives the upload the whole bar when nothing is read first', () => {
    expect(computeOverall('uploading', 50, false)).toBe(50)
    expect(computeOverall('uploading', 100, false)).toBe(100)
  })

  it('splits the bar by phase weight when a read runs first', () => {
    // Reading is worth 15% by default, so a finished read is 15 overall.
    expect(computeOverall('reading', 100, true)).toBeCloseTo(15)
    expect(computeOverall('reading', 50, true)).toBeCloseTo(7.5)
    // Uploading starts where reading left off.
    expect(computeOverall('uploading', 0, true)).toBeCloseTo(15)
    expect(computeOverall('uploading', 100, true)).toBeCloseTo(100)
  })

  it('normalizes weights, so ratios work as well as fractions', () => {
    const asRatio = computeOverall('uploading', 0, true, {
      reading: 1,
      uploading: 3
    })
    const asFraction = computeOverall('uploading', 0, true, {
      reading: 0.25,
      uploading: 0.75
    })
    expect(asRatio).toBeCloseTo(25)
    expect(asRatio).toBeCloseTo(asFraction)
  })

  it('pins terminal and initial states', () => {
    expect(computeOverall('success', 0, true)).toBe(100)
    expect(computeOverall('idle', 99, true)).toBe(0)
  })
})

describe('speed and eta', () => {
  it('reports zero on the first sample, since there is no interval yet', () => {
    const meter = createSpeedMeter()
    expect(meter.sample(0, 1000)).toBe(0)
  })

  it('measures bytes per second across samples', () => {
    const meter = createSpeedMeter()
    meter.sample(0, 1000)
    // 1000 bytes over one second.
    expect(meter.sample(1000, 2000)).toBeCloseTo(1000)
  })

  it('has no eta until a rate is known, or once complete', () => {
    expect(computeEta(0, 100, 0)).toBeNull()
    expect(computeEta(100, 100, 50)).toBeNull()
    expect(computeEta(50, 100, 25)).toBeCloseTo(2)
  })
})

describe('throttle', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs the first call immediately and coalesces the rest', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const throttled = throttle(spy, 100)

    throttled(1)
    throttled(2)
    throttled(3)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(1)

    // The trailing call carries the newest arguments, not the queued-first ones.
    vi.advanceTimersByTime(100)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith(3)
  })

  it('flush delivers the pending call right away', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const throttled = throttle(spy, 100)

    throttled('first')
    throttled('second')
    throttled.flush()

    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('second')
  })

  it('cancel drops the pending call, so no tick lands after a failure', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const throttled = throttle(spy, 100)

    throttled('first')
    throttled('second')
    throttled.cancel()
    vi.advanceTimersByTime(500)

    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('passes everything straight through when disabled', () => {
    const spy = vi.fn()
    const throttled = throttle(spy, 0)
    throttled(1)
    throttled(2)
    expect(spy).toHaveBeenCalledTimes(2)
  })
})

describe('formatting', () => {
  it('scales byte counts and drops the decimal for whole bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('renders durations, and a placeholder when there is no estimate', () => {
    expect(formatDuration(null)).toBe('--')
    expect(formatDuration(12.2)).toBe('13s')
    expect(formatDuration(90)).toBe('1m 30s')
    expect(formatDuration(3700)).toBe('1h 1m')
  })
})
