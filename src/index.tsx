export { FileUpload, default as default } from './ui/FileUpload'
export type {
  ContainerProps,
  DropZoneProps,
  FileUploadClassNames,
  FileUploadComponents,
  FileUploadProps
} from './ui/FileUpload'

export { ProgressBar } from './ui/ProgressBar'
export type { ProgressBarProps } from './ui/ProgressBar'

export { FileItem } from './ui/FileItem'
export type { FileItemProps } from './ui/FileItem'

export { useFileUpload } from './hooks/useFileUpload'
export type {
  RejectedFile,
  UploadItem,
  UseFileUploadOptions,
  UseFileUploadResult
} from './hooks/useFileUpload'

// The transport primitives, for anyone who wants the progress plumbing without
// any of the React on top.
export { readFileWithProgress } from './core/readFile'
export type { ReadOptions } from './core/readFile'
export { uploadWithProgress } from './core/upload'
export type { UploadOptions } from './core/upload'
export { transferFile } from './core/transfer'
export type { TransferOptions } from './core/transfer'
export { validateFile } from './core/validate'
export type { ValidationOptions } from './core/validate'

export {
  DEFAULT_PHASE_WEIGHTS,
  DEFAULT_THROTTLE_MS,
  formatBytes,
  formatDuration
} from './core/progress'
export { isAbortError } from './core/errors'

export type {
  PhaseWeights,
  TransferError,
  TransferErrorCode,
  TransferPhase,
  TransferProgress,
  UploadResult
} from './core/types'
