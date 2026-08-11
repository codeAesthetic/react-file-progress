import * as React from 'react'

import { formatBytes } from '../core/progress'
import type { UploadItem } from '../core/types'
import type { ProgressBarProps } from './ProgressBar'

export interface FileItemProps {
  item: UploadItem
  /** Send this file to the server. Only meaningful once it is ready. */
  upload: () => void
  cancel: () => void
  retry: () => void
  remove: () => void
  /** True when a `url` is configured, so an upload button makes sense. */
  canUpload: boolean
  /** The bar to render — the slot override from `components`, when given. */
  ProgressBar: React.ComponentType<ProgressBarProps>
  progressBarProps?: Partial<ProgressBarProps>
  className?: string
}

function statusText(item: UploadItem): string {
  switch (item.status) {
    case 'loading':
      return `Loading into browser · ${Math.round(item.loadProgress)}%`
    case 'ready':
      // The headline state of this library: the file is in the browser, and
      // nothing has been sent anywhere.
      return `In browser · ${formatBytes(item.file.size)}`
    case 'uploading':
      return `Uploading · ${Math.round(item.uploadProgress)}%`
    case 'uploaded':
      return `Uploaded · ${formatBytes(item.file.size)}`
    default:
      return item.error ?? 'Something went wrong'
  }
}

export function FileItem(props: FileItemProps): React.ReactElement {
  const {
    item,
    upload,
    cancel,
    retry,
    remove,
    canUpload,
    ProgressBar,
    progressBarProps,
    className
  } = props

  const { status } = item
  const busy = status === 'loading' || status === 'uploading'
  // Ready and error states have nothing in flight to show, so the bar would
  // just be a full or empty rectangle taking up room.
  const showBar = busy || status === 'uploaded'
  const value = status === 'loading' ? item.loadProgress : item.uploadProgress

  return (
    <li
      className={['rfu-item', className].filter(Boolean).join(' ')}
      data-status={status}
    >
      <div className='rfu-item-head'>
        <span className='rfu-item-name' title={item.file.name}>
          {item.file.name}
        </span>

        <span className='rfu-item-actions'>
          {status === 'ready' && canUpload ? (
            <button type='button' className='rfu-btn' onClick={upload}>
              Upload
            </button>
          ) : null}

          {status === 'error' ? (
            <button type='button' className='rfu-btn' onClick={retry}>
              Retry
            </button>
          ) : null}

          <button
            type='button'
            className='rfu-icon-btn'
            onClick={busy ? cancel : remove}
            aria-label={`${busy ? 'Cancel' : 'Remove'} ${item.file.name}`}
          >
            ✕
          </button>
        </span>
      </div>

      {showBar ? (
        <ProgressBar
          value={value}
          status={status}
          aria-label={`${item.file.name} progress`}
          {...progressBarProps}
        />
      ) : null}

      <span className='rfu-item-status'>{statusText(item)}</span>
    </li>
  )
}

export default FileItem
