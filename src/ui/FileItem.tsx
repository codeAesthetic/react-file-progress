import * as React from 'react'

import { formatBytes, formatDuration } from '../core/progress'
import type { UploadItem } from '../hooks/useFileUpload'
import type { ProgressBarProps } from './ProgressBar'

export interface FileItemProps {
  item: UploadItem
  cancel: () => void
  retry: () => void
  remove: () => void
  /** The bar to render — the slot override from `components`, when given. */
  ProgressBar: React.ComponentType<ProgressBarProps>
  progressBarProps?: Partial<ProgressBarProps>
  className?: string
}

function statusText(item: UploadItem): string {
  // `overall`, not `percent`. The bar renders overall, and a bar sitting at 59%
  // beside text reading "52%" looks broken even though both are right — the
  // upload is 52% done, which is 59% of the combined read-then-upload journey.
  const { phase, overall, bytesPerSecond, etaSeconds } = item.progress

  switch (phase) {
    case 'reading':
      // Named explicitly rather than folded into "Uploading", because on a big
      // file this phase is the one people are waiting on and a stalled bar with
      // no explanation reads as a bug.
      return `Reading from disk · ${Math.round(overall)}%`
    case 'uploading': {
      const parts = [`${Math.round(overall)}%`]
      if (bytesPerSecond > 0) parts.push(`${formatBytes(bytesPerSecond)}/s`)
      if (etaSeconds !== null) parts.push(`${formatDuration(etaSeconds)} left`)
      return parts.join(' · ')
    }
    case 'success':
      return `Uploaded · ${formatBytes(item.file.size)}`
    case 'canceled':
      return 'Canceled'
    case 'error':
      return item.error?.message ?? 'Upload failed'
    default:
      return formatBytes(item.file.size)
  }
}

export function FileItem(props: FileItemProps): React.ReactElement {
  const {
    item,
    cancel,
    retry,
    remove,
    ProgressBar,
    progressBarProps,
    className
  } = props

  const { phase } = item.progress
  const isActive = phase === 'reading' || phase === 'uploading'
  const canRetry = phase === 'error' || phase === 'canceled'

  return (
    <li
      className={['rfu-item', className].filter(Boolean).join(' ')}
      data-phase={phase}
    >
      <div className='rfu-item-head'>
        <span className='rfu-item-name' title={item.file.name}>
          {item.file.name}
        </span>
        <span className='rfu-item-actions'>
          {canRetry ? (
            <button
              type='button'
              className='rfu-icon-btn'
              onClick={retry}
              aria-label={`Retry ${item.file.name}`}
            >
              ↻
            </button>
          ) : null}
          <button
            type='button'
            className='rfu-icon-btn'
            onClick={isActive ? cancel : remove}
            aria-label={`${isActive ? 'Cancel' : 'Remove'} ${item.file.name}`}
          >
            ✕
          </button>
        </span>
      </div>

      <ProgressBar
        value={item.progress.overall}
        phase={phase}
        indeterminate={item.progress.indeterminate && isActive}
        aria-label={`${item.file.name} progress`}
        {...progressBarProps}
      />

      <span className='rfu-item-status'>{statusText(item)}</span>
    </li>
  )
}

export default FileItem
