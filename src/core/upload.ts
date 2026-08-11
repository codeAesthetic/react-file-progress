import { createTransferError } from './errors'

export interface UploadOptions {
  url: string
  /** Defaults to POST. */
  method?: string
  /** Sent with the request — auth tokens usually go here. */
  headers?: Record<string, string>
  /** Multipart field name holding the file. Defaults to 'file'. */
  fieldName?: string
  onProgress?: (loaded: number, total: number) => void
  signal?: AbortSignal
}

export interface UploadResult {
  status: number
  /** Parsed JSON when the response was JSON, otherwise the raw text. */
  data: unknown
}

/**
 * Parsing is attempted regardless of Content-Type, because plenty of APIs
 * return JSON labelled as text/plain.
 */
function parseBody(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

/**
 * Sends a Blob as multipart/form-data, reporting real byte-level progress.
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
      reject(createTransferError('aborted', 'Canceled'))
      return
    }

    const xhr = new XMLHttpRequest()
    const abort = (): void => xhr.abort()
    const cleanup = (): void => signal?.removeEventListener('abort', abort)

    xhr.open(method, url, true)

    for (const [key, value] of Object.entries(options.headers ?? {})) {
      // Setting Content-Type here would clobber the multipart boundary the
      // browser generates, and the server could no longer parse the body.
      if (key.toLowerCase() === 'content-type') continue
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
        resolve({ status: xhr.status, data: parseBody(text) })
        return
      }
      reject(
        createTransferError('http', `Upload failed with status ${xhr.status}`, {
          status: xhr.status
        })
      )
    }

    xhr.onerror = () => {
      cleanup()
      reject(createTransferError('network', 'Upload failed — network error'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(createTransferError('aborted', 'Canceled'))
    }

    signal?.addEventListener('abort', abort)

    const form = new FormData()
    form.append(options.fieldName ?? 'file', data, filename)
    xhr.send(form)
  })
}
