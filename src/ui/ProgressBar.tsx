import * as React from 'react'

import { clampPercent } from '../core/progress'
import type { TransferPhase } from '../core/types'
import { useStyles } from './useStyles'

export interface ProgressBarProps {
  /** 0–100. Clamped, so a stray 103 will not overflow the track. */
  value: number
  /** Animate instead of filling, for when the total size is unknown. */
  indeterminate?: boolean
  /**
   * Tints the fill so reading and uploading are distinguishable at a glance,
   * and turns it red or green on a terminal state.
   */
  phase?: TransferPhase
  /** Overall width. Numbers are treated as px. Defaults to 100%. */
  width?: number | string
  /** Track thickness. Numbers are treated as px. Defaults to 6px. */
  height?: number | string
  /** Fill color. Overrides the phase tint. */
  color?: string
  /** Color of the unfilled track. */
  trackColor?: string
  /** Corner rounding. Defaults to a full pill. */
  radius?: number | string
  /** Render the percentage beside the track. */
  showLabel?: boolean
  formatLabel?: (value: number, phase: TransferPhase) => React.ReactNode
  className?: string
  style?: React.CSSProperties
  'aria-label'?: string
}

const toCssSize = (value?: number | string): string | undefined =>
  typeof value === 'number' ? `${value}px` : value

const defaultFormatLabel = (value: number): React.ReactNode =>
  `${Math.round(value)}%`

/**
 * The bar on its own, with no upload attached.
 *
 * Every visual prop maps to a `--rfu-*` custom property rather than a hardcoded
 * style, so the same knobs are reachable from a stylesheet when props are
 * inconvenient — a media query, or a global dark mode.
 */
export function ProgressBar(props: ProgressBarProps): React.ReactElement {
  const {
    value,
    indeterminate = false,
    phase = 'uploading',
    width,
    height,
    color,
    trackColor,
    radius,
    showLabel = false,
    formatLabel = defaultFormatLabel,
    className,
    style,
    'aria-label': ariaLabel
  } = props

  useStyles()

  const percent = clampPercent(value)

  const theme: Record<string, string> = {}
  const cssWidth = toCssSize(width)
  const cssHeight = toCssSize(height)
  const cssRadius = toCssSize(radius)
  if (cssWidth) theme['--rfu-bar-width'] = cssWidth
  if (cssHeight) theme['--rfu-bar-height'] = cssHeight
  if (cssRadius) theme['--rfu-bar-radius'] = cssRadius
  if (color) theme['--rfu-bar-color'] = color
  if (trackColor) theme['--rfu-bar-track'] = trackColor

  return (
    <div
      className={['rfu-progress', className].filter(Boolean).join(' ')}
      data-phase={phase}
      data-indeterminate={indeterminate ? 'true' : undefined}
      // React.CSSProperties has no room for `--*` keys, hence the cast.
      style={{ ...theme, ...style } as React.CSSProperties}
    >
      <div
        className='rfu-progress-track'
        role='progressbar'
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        // Omitted while indeterminate: that is what tells a screen reader the
        // value is unknown rather than zero.
        aria-valuenow={indeterminate ? undefined : Math.round(percent)}
        aria-busy={indeterminate || undefined}
      >
        <div
          className='rfu-progress-fill'
          style={indeterminate ? undefined : { width: `${percent}%` }}
        />
      </div>
      {showLabel ? (
        <span className='rfu-progress-label'>
          {formatLabel(percent, phase)}
        </span>
      ) : null}
    </div>
  )
}

export default ProgressBar
