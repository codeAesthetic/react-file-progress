/**
 * Test doubles. Not part of the published package — `files` in package.json
 * ships `dist` only.
 *
 * jsdom implements XMLHttpRequest, but it will not fire `upload.onprogress`
 * without a real network stack behind it. Since byte-level upload progress is
 * the entire point of this library, the transport is faked so tests can drive
 * those events deterministically rather than racing a live server.
 */
export class FakeXHR {
  static instances: FakeXHR[] = []

  static reset(): void {
    FakeXHR.instances = []
  }

  /** The most recently constructed request. */
  static last(): FakeXHR {
    const instance = FakeXHR.instances[FakeXHR.instances.length - 1]
    if (!instance) throw new Error('No XMLHttpRequest was created')
    return instance
  }

  upload: { onprogress: ((event: ProgressEvent) => void) | null } = {
    onprogress: null
  }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  ontimeout: (() => void) | null = null
  onabort: (() => void) | null = null

  status = 0
  responseText = ''
  withCredentials = false
  timeout = 0

  method = ''
  url = ''
  headers: Record<string, string> = {}
  body: Document | XMLHttpRequestBodyInit | null = null
  aborted = false

  constructor() {
    FakeXHR.instances.push(this)
  }

  open(method: string, url: string): void {
    this.method = method
    this.url = url
  }

  setRequestHeader(key: string, value: string): void {
    this.headers[key] = value
  }

  send(body: Document | XMLHttpRequestBodyInit | null): void {
    this.body = body
  }

  abort(): void {
    this.aborted = true
    this.onabort?.()
  }

  // --- helpers the tests drive ---

  progress(loaded: number, total: number): void {
    this.upload.onprogress?.({
      lengthComputable: true,
      loaded,
      total
    } as ProgressEvent)
  }

  respond(status: number, text = ''): void {
    this.status = status
    this.responseText = text
    this.onload?.()
  }

  networkError(): void {
    this.onerror?.()
  }

  timedOut(): void {
    this.ontimeout?.()
  }
}

export const FakeXHRConstructor = FakeXHR as unknown as typeof XMLHttpRequest

/**
 * A Blob that reports chunked progress through `readViaStream`.
 *
 * The reader is hand-rolled rather than a real ReadableStream so the test does
 * not depend on which web-streams globals the jsdom build happens to expose.
 */
export function streamableBlob(chunks: Uint8Array[], type = ''): Blob {
  const blob = new Blob(chunks as BlobPart[], { type })
  let index = 0

  const reader = {
    read: (): Promise<{ done: boolean; value?: Uint8Array }> =>
      Promise.resolve(
        index < chunks.length
          ? { done: false, value: chunks[index++] }
          : { done: true, value: undefined }
      ),
    cancel: (): Promise<undefined> => Promise.resolve(undefined)
  }

  Object.defineProperty(blob, 'stream', {
    configurable: true,
    value: () => ({ getReader: () => reader })
  })

  return blob
}

export function makeFile(
  name: string,
  size: number,
  type = 'text/plain'
): File {
  return new File([new Uint8Array(size)], name, { type })
}

/**
 * Reads a Blob back as text.
 *
 * `Blob.prototype.text()` is missing from the jsdom build these tests run on,
 * and jsdom's `FormData.get()` returns a fresh wrapper rather than the object
 * that was appended — so assertions go through the bytes, not identity.
 */
export function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}
