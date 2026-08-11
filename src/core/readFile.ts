import { createTransferError } from './errors'

export interface ReadOptions {
  /** Called as bytes arrive. `total` is 0 when the size is unknown. */
  onProgress?: (loaded: number, total: number) => void
  signal?: AbortSignal
}

type StreamableBlob = Blob & { stream(): ReadableStream<Uint8Array> }

/**
 * `Blob.stream()` landed in Chrome 76, Firefox 102 and Safari 14.1. Everything
 * older takes the FileReader path, which reports progress just as accurately —
 * it simply cannot hand back the bytes incrementally.
 */
export function supportsBlobStream(blob: Blob): boolean {
  return (
    typeof (blob as Partial<StreamableBlob>).stream === 'function' &&
    typeof ReadableStream !== 'undefined'
  )
}

/** Preferred path: bytes arrive in chunks, so progress is genuinely continuous. */
export async function readViaStream(
  blob: Blob,
  options: ReadOptions = {}
): Promise<Blob> {
  const { onProgress, signal } = options
  const total = blob.size
  const reader = (blob as StreamableBlob).stream().getReader()
  const chunks: BlobPart[] = []
  let loaded = 0

  try {
    for (;;) {
      if (signal?.aborted) {
        throw createTransferError('aborted', 'File read was canceled')
      }
      const { done, value } = await reader.read()
      if (done) break
      if (value && value.byteLength > 0) {
        chunks.push(value)
        loaded += value.byteLength
        onProgress?.(loaded, total)
      }
    }
  } catch (error) {
    // Release the underlying source before surfacing the failure, otherwise the
    // stream stays locked and the File cannot be retried.
    await reader.cancel().catch(() => undefined)
    throw error
  }

  onProgress?.(loaded, total || loaded)
  return new Blob(chunks, { type: blob.type })
}

/** Fallback path: one buffer at the end, but `onprogress` still ticks. */
export function readViaFileReader(
  blob: Blob,
  options: ReadOptions = {}
): Promise<Blob> {
  const { onProgress, signal } = options

  return new Promise<Blob>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createTransferError('aborted', 'File read was canceled'))
      return
    }

    const reader = new FileReader()
    const abort = (): void => reader.abort()
    const cleanup = (): void => signal?.removeEventListener('abort', abort)

    reader.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total)
    }
    reader.onload = () => {
      cleanup()
      onProgress?.(blob.size, blob.size)
      resolve(new Blob([reader.result as ArrayBuffer], { type: blob.type }))
    }
    reader.onerror = () => {
      cleanup()
      reject(
        createTransferError(
          'read',
          reader.error?.message || 'The file could not be read',
          { cause: reader.error }
        )
      )
    }
    reader.onabort = () => {
      cleanup()
      reject(createTransferError('aborted', 'File read was canceled'))
    }

    signal?.addEventListener('abort', abort)
    reader.readAsArrayBuffer(blob)
  })
}

/**
 * Reads a file off disk into memory, reporting progress as it goes.
 *
 * Worth saying plainly: you usually do not need this. Handing a File straight
 * to XHR streams it from disk without a memory copy. Read it first only when
 * you need the bytes on the client — a thumbnail, a checksum, compression.
 */
export function readFileWithProgress(
  blob: Blob,
  options: ReadOptions = {}
): Promise<Blob> {
  if (blob.size === 0) {
    options.onProgress?.(0, 0)
    return Promise.resolve(blob)
  }
  return supportsBlobStream(blob)
    ? readViaStream(blob, options)
    : readViaFileReader(blob, options)
}
