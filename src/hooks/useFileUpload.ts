import * as React from 'react'

import { isAbortError } from '../core/errors'
import { loadFileWithProgress } from '../core/loadFile'
import { THROTTLE_MS, throttle, toPercent } from '../core/progress'
import type { UploadItem } from '../core/types'
import { uploadWithProgress } from '../core/upload'
import { validateFile } from '../core/validate'

export interface UseFileUploadOptions {
  /** Where `upload()` sends files. Only needed if you actually upload. */
  url?: string
  /** Upload each file as soon as it finishes loading into the browser. */
  uploadFileOnLoad?: boolean
  /** Allowed file types, same grammar as the input attribute: '.pdf,image/*'. */
  accept?: string
  /** Largest allowed file, in bytes. */
  maxSize?: number
  method?: string
  headers?: Record<string, string>
  /** Multipart field name holding the file. Defaults to 'file'. */
  fieldName?: string
  /** The file is now in the browser — `item.data` holds its bytes. */
  onLoadComplete?: (item: UploadItem) => void
  /** The server accepted the file — `item.response` holds its reply. */
  onUploadComplete?: (item: UploadItem) => void
  /** Loading, uploading or validation failed. */
  onError?: (item: UploadItem) => void
}

export interface UseFileUploadResult {
  items: UploadItem[]
  addFiles: (files: FileList | File[] | null) => void
  /** Upload one ready file, or every ready file when called bare. */
  upload: (id?: string) => void
  /** Abort one file, or everything in flight when called bare. */
  cancel: (id?: string) => void
  /** Re-run whichever stage failed. */
  retry: (id: string) => void
  remove: (id: string) => void
  clear: () => void
  /** True while any file is loading or uploading. */
  isBusy: boolean
}

let idCounter = 0
const nextId = (): string => `rfu-${++idCounter}`

const message = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong'

/**
 * Owns the file list and both stages.
 *
 * Exported on its own so the UI in this package is entirely optional — take the
 * hook and render whatever you like.
 */
export function useFileUpload(
  options: UseFileUploadOptions = {}
): UseFileUploadResult {
  const [items, setItems] = React.useState<UploadItem[]>([])

  // Options are almost always a fresh object literal each render. Reading them
  // through a ref keeps every callback stable without asking consumers to memoize.
  const optionsRef = React.useRef(options)
  optionsRef.current = options

  const itemsRef = React.useRef(items)
  itemsRef.current = items

  const controllers = React.useRef(new Map<string, AbortController>())

  const patch = React.useCallback(
    (id: string, update: (item: UploadItem) => UploadItem): void => {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? update(item) : item))
      )
    },
    []
  )

  const startUpload = React.useCallback(
    async (id: string, file: File, data: Blob): Promise<void> => {
      const { url, method, headers, fieldName, onUploadComplete, onError } =
        optionsRef.current

      if (!url) {
        // eslint-disable-next-line no-console
        console.warn(
          '[react-file-upload-progress] Cannot upload without a `url`. ' +
            'The file is loaded and available as item.data.'
        )
        return
      }

      const controller = new AbortController()
      controllers.current.set(id, controller)

      patch(id, (item) => ({
        ...item,
        status: 'uploading',
        uploadProgress: 0,
        error: null
      }))

      const emit = throttle((percent: number) => {
        patch(id, (item) => ({ ...item, uploadProgress: percent }))
      }, THROTTLE_MS)

      try {
        const result = await uploadWithProgress(data, file.name, {
          url,
          method,
          headers,
          fieldName,
          onProgress: (loaded, total) => emit(toPercent(loaded, total)),
          signal: controller.signal
        })

        emit.cancel()
        patch(id, (item) => {
          const next: UploadItem = {
            ...item,
            status: 'uploaded',
            uploadProgress: 100,
            response: result.data
          }
          onUploadComplete?.(next)
          return next
        })
      } catch (error) {
        emit.cancel()
        // Canceling an upload leaves the file loaded and ready to try again —
        // the bytes are still in the browser, only the request went away.
        if (isAbortError(error)) {
          patch(id, (item) => ({ ...item, status: 'ready', uploadProgress: 0 }))
        } else {
          patch(id, (item) => {
            const next: UploadItem = {
              ...item,
              status: 'error',
              error: message(error)
            }
            onError?.(next)
            return next
          })
        }
      } finally {
        controllers.current.delete(id)
      }
    },
    [patch]
  )

  const startLoad = React.useCallback(
    async (id: string, file: File): Promise<void> => {
      const controller = new AbortController()
      controllers.current.set(id, controller)

      const emit = throttle((percent: number) => {
        patch(id, (item) => ({ ...item, loadProgress: percent }))
      }, THROTTLE_MS)

      try {
        const data = await loadFileWithProgress(file, {
          onProgress: (loaded, total) => emit(toPercent(loaded, total)),
          signal: controller.signal
        })

        emit.cancel()
        patch(id, (item) => {
          const next: UploadItem = {
            ...item,
            data,
            status: 'ready',
            loadProgress: 100,
            error: null
          }
          optionsRef.current.onLoadComplete?.(next)
          return next
        })

        controllers.current.delete(id)
        if (optionsRef.current.uploadFileOnLoad) {
          await startUpload(id, file, data)
        }
      } catch (error) {
        emit.cancel()
        patch(id, (item) => {
          const next: UploadItem = {
            ...item,
            status: 'error',
            error: isAbortError(error) ? 'Canceled' : message(error)
          }
          optionsRef.current.onError?.(next)
          return next
        })
        controllers.current.delete(id)
      }
    },
    [patch, startUpload]
  )

  const addFiles = React.useCallback(
    (incoming: FileList | File[] | null): void => {
      const list = Array.from(incoming ?? [])
      if (list.length === 0) return

      const { accept, maxSize, onError } = optionsRef.current

      const created: UploadItem[] = list.map((file) => {
        // Rejected files join the same list as an error, rather than living in
        // a separate array the consumer has to render a second time.
        const reason = validateFile(file, { accept, maxSize })
        return {
          id: nextId(),
          file,
          data: null,
          status: reason ? 'error' : 'loading',
          loadProgress: 0,
          uploadProgress: 0,
          error: reason,
          response: null
        }
      })

      setItems((prev) => [...prev, ...created])

      for (const item of created) {
        if (item.status === 'error') onError?.(item)
        else void startLoad(item.id, item.file)
      }
    },
    [startLoad]
  )

  const upload = React.useCallback(
    (id?: string): void => {
      for (const item of itemsRef.current) {
        if (id !== undefined && item.id !== id) continue
        if (item.status !== 'ready' || !item.data) continue
        void startUpload(item.id, item.file, item.data)
      }
    },
    [startUpload]
  )

  const cancel = React.useCallback((id?: string): void => {
    if (id !== undefined) {
      controllers.current.get(id)?.abort()
      return
    }
    controllers.current.forEach((controller) => controller.abort())
  }, [])

  const retry = React.useCallback(
    (id: string): void => {
      const item = itemsRef.current.find((candidate) => candidate.id === id)
      if (!item) return

      // Where it failed decides what to retry: bytes in hand means the upload
      // is what broke, otherwise the file never finished loading.
      if (item.data) {
        void startUpload(item.id, item.file, item.data)
        return
      }

      const { accept, maxSize } = optionsRef.current
      const reason = validateFile(item.file, { accept, maxSize })
      if (reason) {
        patch(id, (current) => ({ ...current, status: 'error', error: reason }))
        return
      }

      patch(id, (current) => ({
        ...current,
        status: 'loading',
        loadProgress: 0,
        error: null
      }))
      void startLoad(item.id, item.file)
    },
    [patch, startLoad, startUpload]
  )

  const remove = React.useCallback((id: string): void => {
    controllers.current.get(id)?.abort()
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const clear = React.useCallback((): void => {
    controllers.current.forEach((controller) => controller.abort())
    setItems([])
  }, [])

  React.useEffect(() => {
    const inFlight = controllers.current
    return () => {
      inFlight.forEach((controller) => controller.abort())
      inFlight.clear()
    }
  }, [])

  const isBusy = items.some(
    (item) => item.status === 'loading' || item.status === 'uploading'
  )

  return {
    items,
    addFiles,
    upload,
    cancel,
    retry,
    remove,
    clear,
    isBusy
  }
}
