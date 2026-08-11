import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  blobText,
  FakeXHR,
  FakeXHRConstructor,
  streamableBlob
} from '../testUtils'
import {
  loadFileWithProgress,
  loadViaFileReader,
  loadViaStream
} from './loadFile'
import { clampPercent, formatBytes, throttle, toPercent } from './progress'
import { uploadWithProgress } from './upload'
import { validateFile } from './validate'

describe('loading a file into the browser', () => {
  it('reports incremental progress over the stream path', async () => {
    const chunks = [new Uint8Array(10), new Uint8Array(10), new Uint8Array(5)]
    const seen: number[] = []

    const result = await loadViaStream(streamableBlob(chunks), {
      onProgress: (loaded) => seen.push(loaded)
    })

    expect(seen).toEqual([10, 20, 25, 25])
    expect(result.size).toBe(25)
  })

  it('returns the same bytes over the FileReader fallback', async () => {
    const result = await loadViaFileReader(new Blob(['hello world']))
    await expect(blobText(result)).resolves.toBe('hello world')
  })

  it('short-circuits an empty file instead of opening a reader', async () => {
    const seen: Array<[number, number]> = []
    const result = await loadFileWithProgress(new Blob([]), {
      onProgress: (loaded, total) => seen.push([loaded, total])
    })
    expect(seen).toEqual([[0, 0]])
    expect(result.size).toBe(0)
  })

  it('rejects when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      loadViaFileReader(new Blob(['data']), { signal: controller.signal })
    ).rejects.toMatchObject({ code: 'aborted' })
  })
})

describe('uploading', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends multipart under the given field name', async () => {
    const pending = uploadWithProgress(new Blob(['x']), 'photo.png', {
      url: '/api/upload',
      fieldName: 'avatar'
    })

    const xhr = FakeXHR.last()
    expect(xhr.method).toBe('POST')
    expect(xhr.url).toBe('/api/upload')
    expect((xhr.body as FormData).get('avatar')).toBeInstanceOf(File)

    xhr.respond(200, '{"ok":true}')
    await expect(pending).resolves.toMatchObject({
      status: 200,
      data: { ok: true }
    })
  })

  it('keeps custom headers but drops Content-Type', async () => {
    const pending = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      headers: { Authorization: 'Bearer t', 'Content-Type': 'text/plain' }
    })
    // Overriding Content-Type would strip the multipart boundary the browser
    // generates, and the server could no longer parse the body.
    expect(FakeXHR.last().headers).toEqual({ Authorization: 'Bearer t' })
    FakeXHR.last().respond(200)
    await pending
  })

  it('reports byte progress and settles on the total', async () => {
    const seen: number[] = []
    const pending = uploadWithProgress(new Blob(['0123456789']), 'a.txt', {
      url: '/api/upload',
      onProgress: (loaded) => seen.push(loaded)
    })

    const xhr = FakeXHR.last()
    xhr.progress(3, 10)
    xhr.progress(7, 10)
    xhr.respond(200)
    await pending

    expect(seen).toEqual([3, 7, 10])
  })

  it('rejects with the status on a failed response', async () => {
    const pending = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload'
    })
    FakeXHR.last().respond(413)
    await expect(pending).rejects.toMatchObject({ code: 'http', status: 413 })
  })

  it('aborts the request when the signal fires', async () => {
    const controller = new AbortController()
    const pending = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      signal: controller.signal
    })

    controller.abort()
    expect(FakeXHR.last().aborted).toBe(true)
    await expect(pending).rejects.toMatchObject({ code: 'aborted' })
  })
})

describe('validation', () => {
  const file = (name: string, size: number, type: string): File =>
    new File([new Uint8Array(size)], name, { type })

  it('accepts by extension, wildcard and exact mime', () => {
    const png = file('a.png', 10, 'image/png')
    expect(validateFile(png, { accept: '.png' })).toBeNull()
    expect(validateFile(png, { accept: 'image/*' })).toBeNull()
    expect(validateFile(png, { accept: 'image/png' })).toBeNull()
    expect(validateFile(png, { accept: '.pdf,text/plain' })).toMatch(
      /not an accepted file type/
    )
  })

  it('rejects files over maxSize with a readable reason', () => {
    const big = file('big.bin', 5000, 'application/octet-stream')
    expect(validateFile(big, { maxSize: 1024 })).toBe(
      'big.bin is 4.9 KB, over the 1.0 KB limit'
    )
  })
})

describe('helpers', () => {
  it('clamps and converts percentages', () => {
    expect(clampPercent(-10)).toBe(0)
    expect(clampPercent(140)).toBe(100)
    expect(clampPercent(Number.NaN)).toBe(0)
    expect(toPercent(50, 0)).toBe(0)
    expect(toPercent(50, 200)).toBe(25)
  })

  it('scales byte counts and drops the decimal for whole bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('throttles, keeping a trailing call so bars reach the end', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const throttled = throttle(spy, 100)

    throttled(1)
    throttled(2)
    throttled(3)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(1)

    vi.advanceTimersByTime(100)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith(3)

    vi.useRealTimers()
  })

  it('drops the pending call once canceled', () => {
    vi.useFakeTimers()
    const spy = vi.fn()
    const throttled = throttle(spy, 100)

    throttled('first')
    throttled('second')
    throttled.cancel()
    vi.advanceTimersByTime(500)

    expect(spy).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
