import * as React from 'react'

import { isAbortError } from '../core/errors'
import { transferFile } from '../core/transfer'
import type { TransferOptions } from '../core/transfer'
import type {
  TransferError,
  TransferProgress,
  UploadResult
} from '../core/types'
import { validateFile } from '../core/validate'
import type { ValidationOptions } from '../core/validate'

export interface UploadItem {
  id: string
  file: File
  progress: TransferProgress
  error: TransferError | null
  result: UploadResult | null
}

export interface RejectedFile {
  file: File
  reason: string
}

export interface UseFileUploadOptions
  extends TransferOptions, ValidationOptions {
  /** Begin transferring as soon as files are added. Defaults to true. */
  autoStart?: boolean
  /** How many files may be in flight at once. Defaults to 3. */
  concurrency?: number
  /** Cap on how many files the list will hold. */
  maxFiles?: number
  onItemComplete?: (item: UploadItem) => void
  onItemError?: (item: UploadItem) => void
  /** Fires once the last in-flight transfer settles. */
  onAllComplete?: (items: UploadItem[]) => void
  onReject?: (rejected: RejectedFile[]) => void
}

export interface UseFileUploadResult {
  items: UploadItem[]
  /** Files turned away by `accept`, `maxSize` or `maxFiles`. */
  rejected: RejectedFile[]
  addFiles: (files: FileList | File[] | null) => void
  /** Queue one item, or every not-yet-started item when called bare. */
  start: (id?: string) => void
  /** Abort one item, or everything in flight when called bare. */
  cancel: (id?: string) => void
  retry: (id: string) => void
  remove: (id: string) => void
  clear: () => void
  /** Size-weighted progress across every item, 0–100. */
  overall: number
  isUploading: boolean
}

const IDLE_PROGRESS: TransferProgress = {
  phase: 'idle',
  loaded: 0,
  total: 0,
  percent: 0,
  overall: 0,
  bytesPerSecond: 0,
  etaSeconds: null,
  indeterminate: false
}

const ACTIVE_PHASES = ['reading', 'uploading'] as const

function isActive(item: UploadItem): boolean {
  return (ACTIVE_PHASES as readonly string[]).includes(item.progress.phase)
}

let idCounter = 0
const nextId = (): string => `rfu-${++idCounter}`

/**
 * Picks out the keys `transferFile` understands.
 *
 * Spelled out rather than stripped with a rest element: which unused
 * destructured bindings get reported differs between TypeScript's
 * `noUnusedLocals` and eslint's `ignoreRestSiblings`, and an explicit list
 * cannot silently start forwarding a UI option into the transfer layer.
 */
function toTransferOptions(options: UseFileUploadOptions): TransferOptions {
  return {
    url: options.url,
    method: options.method,
    headers: options.headers,
    body: options.body,
    fieldName: options.fieldName,
    formData: options.formData,
    withCredentials: options.withCredentials,
    timeout: options.timeout,
    readBeforeUpload: options.readBeforeUpload,
    transform: options.transform,
    phaseWeights: options.phaseWeights,
    throttleMs: options.throttleMs
  }
}

/**
 * Owns the queue, the per-file state machine and the abort controllers.
 *
 * Exported on its own so the UI in this package is entirely optional — take the
 * hook and render whatever you like.
 */
export function useFileUpload(
  options: UseFileUploadOptions
): UseFileUploadResult {
  // Only `concurrency` is read during render; `autoStart` and `maxFiles` are
  // consulted inside callbacks, which read the latest options through the ref.
  const { concurrency = 3 } = options

  const [items, setItems] = React.useState<UploadItem[]>([])
  const [rejected, setRejected] = React.useState<RejectedFile[]>([])

  // Options are almost always a fresh object literal each render. Reading them
  // through a ref keeps callbacks stable without asking consumers to memoize.
  const optionsRef = React.useRef(options)
  optionsRef.current = options

  const itemsRef = React.useRef(items)
  itemsRef.current = items

  const controllers = React.useRef(new Map<string, AbortController>())
  const queued = React.useRef(new Set<string>())

  const patch = React.useCallback(
    (id: string, update: (item: UploadItem) => UploadItem): void => {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? update(item) : item))
      )
    },
    []
  )

  const run = React.useCallback(
    async (item: UploadItem): Promise<void> => {
      const controller = new AbortController()
      controllers.current.set(item.id, controller)

      const options = optionsRef.current
      const { onItemComplete, onItemError, onProgress } = options
      const transferOptions = toTransferOptions(options)
      const willRead = Boolean(
        transferOptions.readBeforeUpload || transferOptions.transform
      )

      patch(item.id, (current) => ({
        ...current,
        error: null,
        result: null,
        progress: {
          ...IDLE_PROGRESS,
          phase: willRead ? 'reading' : 'uploading'
        }
      }))

      try {
        const result = await transferFile(
          item.file,
          {
            ...transferOptions,
            onProgress: (progress) => {
              onProgress?.(progress)
              patch(item.id, (current) => ({ ...current, progress }))
            }
          },
          controller.signal
        )

        patch(item.id, (current) => {
          const next = { ...current, result, error: null }
          onItemComplete?.(next)
          return next
        })
      } catch (error) {
        const canceled = isAbortError(error)
        patch(item.id, (current) => {
          const next: UploadItem = {
            ...current,
            error: canceled ? null : (error as TransferError),
            progress: {
              ...current.progress,
              phase: canceled ? 'canceled' : 'error',
              bytesPerSecond: 0,
              etaSeconds: null
            }
          }
          if (!canceled) onItemError?.(next)
          return next
        })
      } finally {
        controllers.current.delete(item.id)
      }
    },
    [patch]
  )

  // The pump. Re-runs on every progress tick, which is what frees a slot the
  // moment a transfer settles rather than at the end of the whole batch.
  React.useEffect(() => {
    if (queued.current.size === 0) return

    let slots = concurrency - items.filter(isActive).length

    for (const id of Array.from(queued.current)) {
      if (slots <= 0) break
      const item = items.find((candidate) => candidate.id === id)
      if (!item) {
        queued.current.delete(id)
        continue
      }
      if (isActive(item)) continue

      queued.current.delete(id)
      slots -= 1
      void run(item)
    }
  }, [items, concurrency, run])

  const isUploading = items.some(isActive) || queued.current.size > 0

  // onAllComplete fires on the falling edge, so it cannot double-fire while
  // progress events keep the effect running.
  const wasUploading = React.useRef(false)
  React.useEffect(() => {
    if (wasUploading.current && !isUploading) {
      optionsRef.current.onAllComplete?.(itemsRef.current)
    }
    wasUploading.current = isUploading
  }, [isUploading])

  React.useEffect(() => {
    const inFlight = controllers.current
    return () => {
      inFlight.forEach((controller) => controller.abort())
      inFlight.clear()
    }
  }, [])

  const addFiles = React.useCallback(
    (incoming: FileList | File[] | null): void => {
      if (!incoming) return
      const list = Array.from(incoming)
      if (list.length === 0) return

      const { accept, maxSize, maxFiles: limit, onReject } = optionsRef.current
      const accepted: UploadItem[] = []
      const refused: RejectedFile[] = []
      let room =
        limit === undefined ? Infinity : limit - itemsRef.current.length

      for (const file of list) {
        const reason = validateFile(file, { accept, maxSize })
        if (reason) {
          refused.push({ file, reason })
          continue
        }
        if (room <= 0) {
          refused.push({ file, reason: `Only ${limit} files can be uploaded` })
          continue
        }
        room -= 1
        accepted.push({
          id: nextId(),
          file,
          progress: { ...IDLE_PROGRESS },
          error: null,
          result: null
        })
      }

      if (refused.length > 0) {
        setRejected((prev) => [...prev, ...refused])
        onReject?.(refused)
      }
      if (accepted.length === 0) return

      if (optionsRef.current.autoStart !== false) {
        accepted.forEach((item) => queued.current.add(item.id))
      }
      setItems((prev) => [...prev, ...accepted])
    },
    []
  )

  const start = React.useCallback((id?: string): void => {
    const targets = id
      ? itemsRef.current.filter((item) => item.id === id)
      : itemsRef.current.filter((item) => item.progress.phase === 'idle')

    if (targets.length === 0) return
    targets.forEach((item) => queued.current.add(item.id))
    // Nudge the pump: it keys off `items`, so it needs a new array identity.
    setItems((prev) => [...prev])
  }, [])

  const cancel = React.useCallback((id?: string): void => {
    if (id) {
      queued.current.delete(id)
      controllers.current.get(id)?.abort()
      return
    }
    queued.current.clear()
    controllers.current.forEach((controller) => controller.abort())
  }, [])

  const retry = React.useCallback(
    (id: string): void => {
      patch(id, (item) => ({
        ...item,
        error: null,
        progress: { ...IDLE_PROGRESS }
      }))
      queued.current.add(id)
    },
    [patch]
  )

  const remove = React.useCallback((id: string): void => {
    queued.current.delete(id)
    controllers.current.get(id)?.abort()
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const clear = React.useCallback((): void => {
    queued.current.clear()
    controllers.current.forEach((controller) => controller.abort())
    setItems([])
    setRejected([])
  }, [])

  // Weighted by file size — a 2KB thumbnail should not move the bar as much as
  // the 40MB video queued behind it.
  const overall = React.useMemo(() => {
    if (items.length === 0) return 0
    const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0)
    if (totalBytes <= 0) {
      return (
        items.reduce((sum, item) => sum + item.progress.overall, 0) /
        items.length
      )
    }
    return (
      items.reduce(
        (sum, item) => sum + item.progress.overall * item.file.size,
        0
      ) / totalBytes
    )
  }, [items])

  return {
    items,
    rejected,
    addFiles,
    start,
    cancel,
    retry,
    remove,
    clear,
    overall,
    isUploading
  }
}
