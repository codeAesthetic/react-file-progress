import {
  DEFAULT_THROTTLE_MS,
  computeEta,
  computeOverall,
  createSpeedMeter,
  throttle,
  toPercent
} from './progress'
import { readFileWithProgress } from './readFile'
import type { UploadOptions } from './upload'
import { uploadWithProgress } from './upload'
import type {
  PhaseWeights,
  TransferPhase,
  TransferProgress,
  UploadResult
} from './types'

export interface TransferOptions extends Omit<
  UploadOptions,
  'onProgress' | 'signal'
> {
  /**
   * Read the file into memory before uploading, reporting progress for that
   * phase too. Off by default — XHR streams a File from disk on its own, so
   * reading first costs an extra full copy of the file in memory.
   */
  readBeforeUpload?: boolean
  /**
   * Rewrite the bytes before they go up: compress an image, encrypt, strip
   * EXIF. Supplying this implies `readBeforeUpload`.
   */
  transform?: (data: Blob, file: File) => Blob | Promise<Blob>
  phaseWeights?: PhaseWeights
  /** How often progress is reported, in ms. Defaults to 100. */
  throttleMs?: number
  onProgress?: (progress: TransferProgress) => void
}

/** Runs one file through read (when needed) and upload as a single progression. */
export async function transferFile(
  file: File,
  options: TransferOptions,
  signal?: AbortSignal
): Promise<UploadResult> {
  const {
    readBeforeUpload,
    transform,
    phaseWeights,
    throttleMs = DEFAULT_THROTTLE_MS,
    onProgress,
    ...uploadOptions
  } = options

  const willRead = Boolean(readBeforeUpload || transform)
  const meter = createSpeedMeter()
  const emit = throttle((progress: TransferProgress) => {
    onProgress?.(progress)
  }, throttleMs)

  const report = (
    phase: TransferPhase,
    loaded: number,
    total: number
  ): void => {
    const bytesPerSecond = meter.sample(loaded, Date.now())
    const percent = toPercent(loaded, total)
    emit({
      phase,
      loaded,
      total,
      percent,
      overall: computeOverall(phase, percent, willRead, phaseWeights),
      bytesPerSecond,
      etaSeconds: computeEta(loaded, total, bytesPerSecond),
      indeterminate: total <= 0
    })
  }

  try {
    let payload: Blob = file

    if (willRead) {
      report('reading', 0, file.size)
      payload = await readFileWithProgress(file, {
        onProgress: (loaded, total) => report('reading', loaded, total),
        signal
      })
      if (transform) payload = await transform(payload, file)

      // Land the read phase on 100 before the upload starts. Without this the
      // throttle can swallow the boundary tick and the bar visibly jumps.
      emit.flush()
      meter.reset()
    }

    report('uploading', 0, payload.size)
    const result = await uploadWithProgress(payload, file.name, {
      ...uploadOptions,
      onProgress: (loaded, total) => report('uploading', loaded, total),
      signal
    })

    // Deliver the terminal state directly — a queued tick would otherwise
    // arrive after it and repaint the bar as still running.
    emit.cancel()
    onProgress?.({
      phase: 'success',
      loaded: payload.size,
      total: payload.size,
      percent: 100,
      overall: 100,
      bytesPerSecond: 0,
      etaSeconds: null,
      indeterminate: false
    })

    return result
  } catch (error) {
    emit.cancel()
    throw error
  }
}
