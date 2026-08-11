import { createTransferError } from './errors'
import type { UploadResult } from './types'

export interface UploadOptions {
  url: string
  /** Defaults to POST. */
  method?: string
  headers?: Record<string, string>
  /**
   * 'formdata' sends multipart/form-data with the file under `fieldName` — what
   * almost every server expects. 'binary' PUTs the raw bytes as the whole body,
   * which is what pre-signed S3/GCS URLs want.
   */
  body?: 'formdata' | 'binary'
  /** Multipart field name for the file. Ignored when `body` is 'binary'. */
  fieldName?: string
  /** Extra multipart fields. Ignored when `body` is 'binary'. */
  formData?: Record<string, string>
  withCredentials?: boolean
  /** Milliseconds before the request is abandoned. 0 disables the timeout. */
  timeout?: number
  onProgress?: (loaded: number, total: number) => void
  signal?: AbortSignal
}

/**
 * Parsing is attempted regardless of Content-Type, because plenty of APIs
 * return JSON labelled as text/plain. The raw body is kept either way so
 * nothing is lost when the guess is wrong.
 */
function parseBody(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function buildPayload(
  data: Blob,
  filename: string,
  options: UploadOptions
): Blob | FormData {
  if (options.body === 'binary') return data

  const form = new FormData()
  for (const [key, value] of Object.entries(options.formData ?? {})) {
    form.append(key, value)
  }
  form.append(options.fieldName ?? 'file', data, filename)
  return form
}

/**
 * Uploads a Blob, reporting real byte-level progress.
 *
 * This is XHR rather than fetch on purpose. fetch still cannot report upload
 * progress portably — streaming request bodies need `duplex: 'half'`, which is
 * Chromium-only and requires HTTP/2. XHR's `upload.onprogress` works in every
 * browser this package supports.
 */
export function uploadWithProgress(
  data: Blob,
  filename: string,
  options: UploadOptions
): Promise<UploadResult> {
  const { url, method = 'POST', signal, onProgress } = options

  return new Promise<UploadResult>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createTransferError('aborted', 'Upload was canceled'))
      return
    }

    const xhr = new XMLHttpRequest()
    const abort = (): void => xhr.abort()
    const cleanup = (): void => signal?.removeEventListener('abort', abort)

    xhr.open(method, url, true)

    if (options.withCredentials) xhr.withCredentials = true
    if (options.timeout) xhr.timeout = options.timeout

    for (const [key, value] of Object.entries(options.headers ?? {})) {
      // Setting Content-Type on a FormData body would clobber the multipart
      // boundary the browser generates, and the server would fail to parse it.
      if (options.body !== 'binary' && key.toLowerCase() === 'content-type') {
        continue
      }
      xhr.setRequestHeader(key, value)
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total)
    }

    xhr.onload = () => {
      cleanup()
      const text = xhr.responseText ?? ''
      if (xhr.status >= 200 && xhr.status < 300) {
        // The last upload event can arrive a touch short of the total; settle
        // the bar at 100 so it never freezes just below the end.
        onProgress?.(data.size, data.size)
        resolve({ status: xhr.status, data: parseBody(text), text })
        return
      }
      reject(
        createTransferError('http', `Upload failed with status ${xhr.status}`, {
          status: xhr.status,
          response: text
        })
      )
    }

    xhr.onerror = () => {
      cleanup()
      reject(
        createTransferError(
          'network',
          'Upload failed — the network request could not complete'
        )
      )
    }
    xhr.ontimeout = () => {
      cleanup()
      reject(createTransferError('timeout', 'Upload timed out'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(createTransferError('aborted', 'Upload was canceled'))
    }

    signal?.addEventListener('abort', abort)
    xhr.send(buildPayload(data, filename, options))
  })
}
