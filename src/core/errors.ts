import type { TransferError, TransferErrorCode } from './types'

/**
 * Errors carry a `code` rather than being distinct subclasses.
 *
 * Subclassing Error means either shipping `Object.setPrototypeOf` shims for
 * older transpile targets or accepting that `instanceof` silently fails there.
 * A discriminant field costs nothing, narrows just as well in TypeScript, and
 * survives being serialized across a worker or logged.
 */
export function createTransferError(
  code: TransferErrorCode,
  message: string,
  extra?: { status?: number; response?: string; cause?: unknown }
): TransferError {
  const error = new Error(message) as TransferError
  error.code = code
  // 'AbortError' is the name the DOM uses for a canceled operation. Matching it
  // means existing `err.name === 'AbortError'` checks in consumer code keep working.
  if (code === 'aborted') error.name = 'AbortError'
  if (extra?.status !== undefined) error.status = extra.status
  if (extra?.response !== undefined) error.response = extra.response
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
