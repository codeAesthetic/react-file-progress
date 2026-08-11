/**
 * A transfer moves through at most two phases: `reading` pulls the bytes off
 * the user's disk into memory, `uploading` pushes them to the server.
 *
 * Most transfers only ever see `uploading`. XHR streams a File straight from
 * disk, so reading it into memory first costs a full extra copy and buys
 * nothing — the read phase only runs when the consumer actually needs the bytes
 * (a preview, a checksum, client-side compression). See `readBeforeUpload` and
 * `transform` on TransferOptions.
 */
export type TransferPhase =
  'idle' | 'reading' | 'uploading' | 'success' | 'error' | 'canceled'

/** A snapshot of one file's transfer, recomputed as bytes move. */
export interface TransferProgress {
  phase: TransferPhase
  /** Bytes moved in the current phase. */
  loaded: number
  /** Bytes to move in the current phase, or 0 when unknown. */
  total: number
  /** Progress through the current phase alone, 0–100. */
  percent: number
  /** Progress across every phase of this transfer, 0–100. */
  overall: number
  /** Smoothed transfer rate in bytes per second. */
  bytesPerSecond: number
  /** Seconds remaining at the current rate, or null when not yet knowable. */
  etaSeconds: number | null
  /** True when the total size is unknown, so the bar should animate instead. */
  indeterminate: boolean
}

/**
 * How much of the combined bar each phase is worth.
 *
 * Reading from disk runs at hundreds of MB/s and uploading rarely beats a few
 * MB/s, so an even split would make the bar sprint to the halfway point and
 * then crawl. The defaults reflect where the time actually goes. Values are
 * normalized, so `{ reading: 1, uploading: 9 }` works as well as fractions.
 */
export interface PhaseWeights {
  reading: number
  uploading: number
}

export type TransferErrorCode =
  'aborted' | 'network' | 'http' | 'timeout' | 'read' | 'validation'

export interface TransferError extends Error {
  code: TransferErrorCode
  /** HTTP status, present when `code` is 'http'. */
  status?: number
  /** Raw response body, present when `code` is 'http'. */
  response?: string
}

export interface UploadResult {
  status: number
  /** Parsed JSON when the response was JSON, otherwise the raw text. */
  data: unknown
  /** The unparsed response body. */
  text: string
}
