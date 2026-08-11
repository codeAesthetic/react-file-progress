import { formatBytes } from './progress'

export interface ValidationOptions {
  /** Same grammar as the `accept` attribute: '.png,image/*,application/pdf'. */
  accept?: string
  /** Largest allowed size in bytes. */
  maxSize?: number
}

function matchesAcceptToken(file: File, token: string): boolean {
  const type = (file.type || '').toLowerCase()
  const name = file.name.toLowerCase()

  if (token.startsWith('.')) return name.endsWith(token)
  if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1))
  return type === token
}

/**
 * Returns a human-readable reason the file is unacceptable, or null.
 *
 * The `accept` attribute on an <input> is only a filter in the picker dialog —
 * it is trivially bypassed by drag-and-drop, so the same rules get applied here
 * too. Neither check is a substitute for validating on the server.
 */
export function validateFile(
  file: File,
  options: ValidationOptions = {}
): string | null {
  const { accept, maxSize } = options

  if (maxSize !== undefined && file.size > maxSize) {
    return `${file.name} is ${formatBytes(file.size)}, over the ${formatBytes(maxSize)} limit`
  }

  if (accept) {
    const tokens = accept
      .split(',')
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean)

    if (tokens.length > 0 && !tokens.some((t) => matchesAcceptToken(file, t))) {
      return `${file.name} is not an accepted file type`
    }
  }

  return null
}
