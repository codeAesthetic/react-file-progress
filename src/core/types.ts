/**
 * A file moves through two independent stages.
 *
 * `loading` is the file coming off the user's disk into browser memory. It runs
 * automatically whenever a file is added and is the only thing this library
 * does by default — nothing is sent anywhere.
 *
 * `uploading` is a separate step you trigger yourself with `upload()`, or have
 * triggered for you by the `uploadFileOnLoad` flag. A file can sit at `ready`
 * indefinitely in between.
 */
export type FileStatus =
  'loading' | 'ready' | 'uploading' | 'uploaded' | 'error'

export interface UploadItem {
  id: string
  file: File
  /**
   * The file's bytes, once it has finished loading into the browser.
   *
   * Kept until the item is removed, so previews, checksums and re-uploads never
   * need to read the file twice. Call `remove()` or `clear()` to release it.
   */
  data: Blob | null
  status: FileStatus
  /** Disk to browser, 0–100. */
  loadProgress: number
  /** Browser to server, 0–100. */
  uploadProgress: number
  /** Why the file failed to load, upload, or validate. */
  error: string | null
  /** Whatever the server sent back, parsed as JSON when it looked like JSON. */
  response: unknown
}
