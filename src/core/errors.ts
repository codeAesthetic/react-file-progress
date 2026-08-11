export type TransferErrorCode = 'aborted' | 'network' | 'http' | 'load'

export interface TransferError extends Error {
  code: TransferErrorCode
  /** HTTP status, present when `code` is 'http'. */
  status?: number
}

/**
 * Errors carry a `code` rather than being distinct subclasses.
 *
 * Subclassing Error means either shipping `Object.setPrototypeOf` shims for
 * older transpile targets or accepting that `instanceof` silently fails there.
 * A discriminant field costs nothing and narrows just as well in TypeScript.
 */
export function createTransferError(
  code: TransferErrorCode,
  message: string,
  extra?: { status?: number; cause?: unknown }
): TransferError {
  const error = new Error(message) as TransferError
  error.code = code
  // 'AbortError' is the name the DOM uses for a canceled operation. Matching it
  // means existing `err.name === 'AbortError'` checks in consumer code keep working.
  if (code === 'aborted') error.name = 'AbortError'
  if (extra?.status !== undefined) error.status = extra.status
  if (extra?.cause !== undefined) {
    ;(error as { cause?: unknown }).cause = extra.cause
  }
  return error
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    ((error as TransferError).code === 'aborted' ||
      (error as Error).name === 'AbortError')
  )
}
