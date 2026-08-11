import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  blobText,
  FakeXHR,
  FakeXHRConstructor,
  makeFile,
  streamableBlob
} from '../testUtils'
import {
  readFileWithProgress,
  readViaFileReader,
  readViaStream
} from './readFile'
import { transferFile } from './transfer'
import type { TransferError, TransferProgress } from './types'
import { uploadWithProgress } from './upload'

describe('reading from disk', () => {
  it('reports incremental progress over the stream path', async () => {
    const chunks = [new Uint8Array(10), new Uint8Array(10), new Uint8Array(5)]
    const blob = streamableBlob(chunks)
    const seen: number[] = []

    const result = await readViaStream(blob, {
      onProgress: (loaded) => seen.push(loaded)
    })

    expect(seen).toEqual([10, 20, 25, 25])
    expect(result.size).toBe(25)
  })

  it('returns the same bytes over the FileReader fallback', async () => {
    const blob = new Blob(['hello world'])
    const result = await readViaFileReader(blob)
    await expect(blobText(result)).resolves.toBe('hello world')
  })

  it('short-circuits an empty file instead of opening a reader', async () => {
    const seen: Array<[number, number]> = []
    const empty = new Blob([])
    const result = await readFileWithProgress(empty, {
      onProgress: (loaded, total) => seen.push([loaded, total])
    })
    expect(seen).toEqual([[0, 0]])
    expect(result.size).toBe(0)
  })

  it('rejects with an abort code when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      readViaFileReader(new Blob(['data']), { signal: controller.signal })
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

  it('sends multipart by default, under the given field name', async () => {
    const pending = uploadWithProgress(new Blob(['x']), 'photo.png', {
      url: '/api/upload',
      fieldName: 'avatar',
      formData: { albumId: '7' }
    })

    const xhr = FakeXHR.last()
    expect(xhr.method).toBe('POST')
    expect(xhr.url).toBe('/api/upload')
    expect(xhr.body).toBeInstanceOf(FormData)

    const form = xhr.body as FormData
    expect(form.get('albumId')).toBe('7')
    expect(form.get('avatar')).toBeInstanceOf(File)
    expect((form.get('avatar') as File).name).toBe('photo.png')

    xhr.respond(200, '{"ok":true}')
    await expect(pending).resolves.toMatchObject({
      status: 200,
      data: { ok: true }
    })
  })

  it('sends the raw blob for binary mode, as pre-signed URLs expect', async () => {
    const blob = new Blob(['payload'])
    const pending = uploadWithProgress(blob, 'file.bin', {
      url: 'https://s3.example.com/object',
      method: 'PUT',
      body: 'binary'
    })

    const xhr = FakeXHR.last()
    expect(xhr.method).toBe('PUT')
    expect(xhr.body).toBe(blob)

    xhr.respond(200)
    await pending
  })

  it('drops a Content-Type header for multipart but keeps it for binary', async () => {
    const multipart = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      headers: { 'Content-Type': 'text/plain', 'X-Token': 'abc' }
    })
    // Overriding Content-Type would strip the multipart boundary the browser
    // generates, and the server could no longer parse the body.
    expect(FakeXHR.last().headers).toEqual({ 'X-Token': 'abc' })
    FakeXHR.last().respond(200)
    await multipart

    const binary = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      body: 'binary',
      headers: { 'Content-Type': 'application/octet-stream' }
    })
    expect(FakeXHR.last().headers).toEqual({
      'Content-Type': 'application/octet-stream'
    })
    FakeXHR.last().respond(200)
    await binary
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

  it('rejects with the status and body on a failed response', async () => {
    const pending = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload'
    })
    FakeXHR.last().respond(413, 'too large')

    await expect(pending).rejects.toMatchObject({
      code: 'http',
      status: 413,
      response: 'too large'
    })
  })

  it('distinguishes network failure from timeout', async () => {
    const failing = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload'
    })
    FakeXHR.last().networkError()
    await expect(failing).rejects.toMatchObject({ code: 'network' })

    const slow = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      timeout: 10
    })
    FakeXHR.last().timedOut()
    await expect(slow).rejects.toMatchObject({ code: 'timeout' })
  })

  it('aborts the request when the signal fires', async () => {
    const controller = new AbortController()
    const pending = uploadWithProgress(new Blob(['x']), 'a.txt', {
      url: '/api/upload',
      signal: controller.signal
    })

    controller.abort()
    expect(FakeXHR.last().aborted).toBe(true)

    const error = (await pending.catch(
      (e: TransferError) => e
    )) as TransferError
    expect(error.code).toBe('aborted')
    // Keeps the DOM's own name so existing `err.name === 'AbortError'` checks work.
    expect(error.name).toBe('AbortError')
  })
})

describe('transferFile', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('runs upload only by default — the file is never read into memory', async () => {
    const updates: TransferProgress[] = []
    const file = makeFile('a.txt', 100)

    const pending = transferFile(file, {
      url: '/api/upload',
      throttleMs: 0,
      onProgress: (progress) => updates.push(progress)
    })

    const xhr = FakeXHR.last()
    const sent = (xhr.body as FormData).get('file') as File
    expect(sent.name).toBe('a.txt')
    expect(sent.size).toBe(file.size)

    xhr.progress(50, 100)
    xhr.respond(200)
    await pending

    const phases = [...new Set(updates.map((u) => u.phase))]
    expect(phases).toEqual(['uploading', 'success'])
    // With no read phase the upload owns the whole bar.
    expect(updates.find((u) => u.loaded === 50)?.overall).toBeCloseTo(50)
    expect(updates[updates.length - 1].overall).toBe(100)
  })

  it('runs read then upload when asked, with monotonic overall progress', async () => {
    const updates: TransferProgress[] = []

    const pending = transferFile(makeFile('a.txt', 100), {
      url: '/api/upload',
      readBeforeUpload: true,
      throttleMs: 0,
      onProgress: (progress) => updates.push(progress)
    })

    // Let the read phase finish before the upload transport appears.
    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1))
    const xhr = FakeXHR.last()
    xhr.progress(50, 100)
    xhr.respond(200)
    await pending

    const phases = [...new Set(updates.map((u) => u.phase))]
    expect(phases).toEqual(['reading', 'uploading', 'success'])

    const overalls = updates.map((u) => u.overall)
    for (let i = 1; i < overalls.length; i += 1) {
      expect(overalls[i]).toBeGreaterThanOrEqual(overalls[i - 1])
    }
    expect(overalls[overalls.length - 1]).toBe(100)
  })

  it('uploads whatever transform returns, not the original bytes', async () => {
    const pending = transferFile(makeFile('a.txt', 100), {
      url: '/api/upload',
      throttleMs: 0,
      transform: () => new Blob(['compressed'])
    })

    await vi.waitFor(() => expect(FakeXHR.instances.length).toBe(1))
    const uploaded = (FakeXHR.last().body as FormData).get('file') as File
    await expect(blobText(uploaded)).resolves.toBe('compressed')

    FakeXHR.last().respond(200)
    await pending
  })

  it('emits no further progress once the transfer has failed', async () => {
    const updates: TransferProgress[] = []
    const pending = transferFile(makeFile('a.txt', 100), {
      url: '/api/upload',
      throttleMs: 0,
      onProgress: (progress) => updates.push(progress)
    })

    FakeXHR.last().respond(500, 'nope')
    await expect(pending).rejects.toMatchObject({ code: 'http' })

    expect(updates.some((u) => u.phase === 'success')).toBe(false)
  })
})
