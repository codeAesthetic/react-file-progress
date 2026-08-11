import * as React from 'react'

import { useFileUpload } from '../hooks/useFileUpload'
import type {
  UseFileUploadOptions,
  UseFileUploadResult
} from '../hooks/useFileUpload'
import { FileItem } from './FileItem'
import type { FileItemProps } from './FileItem'
import { ProgressBar } from './ProgressBar'
import type { ProgressBarProps } from './ProgressBar'
import { useStyles } from './useStyles'

export interface ContainerProps {
  children: React.ReactNode
  className: string
  style?: React.CSSProperties
}

export interface DropZoneProps {
  isDragging: boolean
  disabled: boolean
  label: React.ReactNode
  hint: React.ReactNode
  /** Opens the native file picker. */
  browse: () => void
  className: string
}

/**
 * Swap any piece of the default UI for your own.
 *
 * Components rather than render props, so an override can be wrapped in
 * `React.memo` — these re-render on every progress tick, which is up to ten
 * times a second per file.
 *
 * Note that the drag-and-drop handlers stay on the wrapper this component owns,
 * not on the DropZone slot. A custom drop zone therefore cannot accidentally
 * break file dropping by forgetting to spread props.
 */
export interface FileUploadComponents {
  Container?: React.ComponentType<ContainerProps>
  DropZone?: React.ComponentType<DropZoneProps>
  Item?: React.ComponentType<FileItemProps>
  ProgressBar?: React.ComponentType<ProgressBarProps>
}

export interface FileUploadClassNames {
  root?: string
  dropzone?: string
  list?: string
  item?: string
  bar?: string
}

export interface FileUploadProps extends UseFileUploadOptions {
  multiple?: boolean
  disabled?: boolean
  label?: React.ReactNode
  hint?: React.ReactNode
  showFileList?: boolean
  /** Adds one size-weighted bar for the whole batch above the list. */
  showOverallBar?: boolean
  components?: FileUploadComponents
  classNames?: FileUploadClassNames
  /** Forwarded to every bar — width, color, height, label formatting. */
  progressBar?: Partial<ProgressBarProps>
  className?: string
  style?: React.CSSProperties
  /** Replaces the entire body with your own render, keeping the queue logic. */
  children?: (api: UseFileUploadResult) => React.ReactNode
}

const DefaultContainer = ({
  children,
  className,
  style
}: ContainerProps): React.ReactElement => (
  <div className={className} style={style}>
    {children}
  </div>
)

const DefaultDropZone = ({
  disabled,
  label,
  hint,
  browse,
  className
}: DropZoneProps): React.ReactElement => (
  <button
    type='button'
    className={className}
    onClick={browse}
    disabled={disabled}
  >
    <span className='rfu-dropzone-label'>{label}</span>
    {hint ? <span className='rfu-dropzone-hint'>{hint}</span> : null}
  </button>
)

export function FileUpload(props: FileUploadProps): React.ReactElement {
  const {
    multiple = true,
    disabled = false,
    label = 'Drop files here, or click to browse',
    hint,
    showFileList = true,
    showOverallBar = false,
    components,
    classNames,
    progressBar,
    className,
    style,
    children
  } = props

  useStyles()

  const api = useFileUpload(props)
  const { items, rejected, addFiles, cancel, retry, remove, overall } = api

  const inputRef = React.useRef<HTMLInputElement>(null)
  const [isDragging, setDragging] = React.useState(false)
  // Dragging over a child fires dragleave on the parent. Counting enter/leave
  // pairs instead of toggling a boolean keeps the highlight from flickering.
  const dragDepth = React.useRef(0)

  const Container = components?.Container ?? DefaultContainer
  const DropZone = components?.DropZone ?? DefaultDropZone
  const Item = components?.Item ?? FileItem
  const Bar = components?.ProgressBar ?? ProgressBar

  const browse = React.useCallback(() => {
    if (!disabled) inputRef.current?.click()
  }, [disabled])

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    addFiles(event.target.files)
    // Clearing the value lets the same file be picked twice in a row, which
    // otherwise fires no change event at all.
    event.target.value = ''
  }

  const handleDragEnter = (event: React.DragEvent): void => {
    event.preventDefault()
    if (disabled) return
    dragDepth.current += 1
    setDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent): void => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  const handleDrop = (event: React.DragEvent): void => {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (!disabled) addFiles(event.dataTransfer.files)
  }

  const rootClassName = [
    'rfu-root',
    isDragging ? 'rfu-dragging' : '',
    disabled ? 'rfu-disabled' : '',
    classNames?.root,
    className
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Container className={rootClassName} style={style}>
      <div
        className='rfu-surface'
        onDragEnter={handleDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type='file'
          className='rfu-input'
          multiple={multiple}
          accept={props.accept}
          disabled={disabled}
          onChange={handleChange}
        />

        {children ? (
          children(api)
        ) : (
          <>
            <DropZone
              isDragging={isDragging}
              disabled={disabled}
              label={label}
              hint={hint}
              browse={browse}
              className={['rfu-dropzone', classNames?.dropzone]
                .filter(Boolean)
                .join(' ')}
            />

            {showOverallBar && items.length > 0 ? (
              <Bar
                value={overall}
                showLabel
                aria-label='Overall upload progress'
                className={classNames?.bar}
                {...progressBar}
              />
            ) : null}

            {showFileList && items.length > 0 ? (
              <ul
                className={['rfu-list', classNames?.list]
                  .filter(Boolean)
                  .join(' ')}
              >
                {items.map((item) => (
                  <Item
                    key={item.id}
                    item={item}
                    cancel={() => cancel(item.id)}
                    retry={() => retry(item.id)}
                    remove={() => remove(item.id)}
                    ProgressBar={Bar}
                    progressBarProps={{
                      className: classNames?.bar,
                      ...progressBar
                    }}
                    className={classNames?.item}
                  />
                ))}
              </ul>
            ) : null}

            {rejected.length > 0 ? (
              <ul className='rfu-rejected'>
                {rejected.map((entry, index) => (
                  <li key={`${entry.file.name}-${index}`}>{entry.reason}</li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </Container>
  )
}

export default FileUpload
