import * as React from 'react'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FileUpload, ProgressBar } from './index'
import { STYLE_ELEMENT_ID } from './injectStyles'
import { FakeXHR, FakeXHRConstructor, makeFile } from './testUtils'

const fileInput = (container: HTMLElement): HTMLInputElement => {
  const input = container.querySelector('input[type="file"]')
  if (!input) throw new Error('No file input rendered')
  return input as HTMLInputElement
}

describe('ProgressBar', () => {
  it('exposes the value to assistive technology', () => {
    render(<ProgressBar value={42} aria-label='Upload' />)
    const bar = screen.getByRole('progressbar', { name: 'Upload' })
    expect(bar).toHaveAttribute('aria-valuenow', '42')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
  })

  it('clamps values rather than overflowing the track', () => {
    render(<ProgressBar value={140} aria-label='Upload' />)
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100'
    )
  })

  it('drops aria-valuenow while indeterminate, so it does not read as zero', () => {
    render(<ProgressBar value={0} indeterminate aria-label='Upload' />)
    const bar = screen.getByRole('progressbar')
    expect(bar).not.toHaveAttribute('aria-valuenow')
    expect(bar).toHaveAttribute('aria-busy', 'true')
  })

  it('turns visual props into custom properties', () => {
    const { container } = render(
      <ProgressBar value={10} width={240} height={10} color='#f00' />
    )
    const root = container.querySelector('.rfu-progress') as HTMLElement
    expect(root.style.getPropertyValue('--rfu-bar-width')).toBe('240px')
    expect(root.style.getPropertyValue('--rfu-bar-height')).toBe('10px')
    expect(root.style.getPropertyValue('--rfu-bar-color')).toBe('#f00')
  })

  it('tags the phase so reading and uploading can be styled apart', () => {
    const { container } = render(<ProgressBar value={10} phase='reading' />)
    expect(container.querySelector('.rfu-progress')).toHaveAttribute(
      'data-phase',
      'reading'
    )
  })

  it('renders a label only when asked', () => {
    const { rerender } = render(<ProgressBar value={33} />)
    expect(screen.queryByText('33%')).toBeNull()
    rerender(<ProgressBar value={33} showLabel />)
    expect(screen.getByText('33%')).toBeInTheDocument()
  })
})

describe('style injection', () => {
  it('adds exactly one stylesheet however many components mount', () => {
    render(
      <>
        <ProgressBar value={1} />
        <ProgressBar value={2} />
        <FileUpload url='/api/upload' />
      </>
    )
    expect(document.querySelectorAll(`#${STYLE_ELEMENT_ID}`)).toHaveLength(1)
  })
})

describe('FileUpload', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the drop zone with its label and hint', () => {
    render(<FileUpload url='/api/upload' label='Drop it' hint='Max 5MB' />)
    expect(screen.getByText('Drop it')).toBeInTheDocument()
    expect(screen.getByText('Max 5MB')).toBeInTheDocument()
  })

  it('carries a chosen file through to a completed upload', async () => {
    const onAllComplete = vi.fn()
    const { container } = render(
      <FileUpload url='/api/upload' onAllComplete={onAllComplete} />
    )

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('report.pdf', 1000, 'application/pdf')] }
    })

    expect(screen.getByText('report.pdf')).toBeInTheDocument()

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    const xhr = FakeXHR.last()

    act(() => xhr.progress(500, 1000))
    await waitFor(() =>
      expect(
        screen.getByRole('progressbar', { name: /report.pdf/ })
      ).toHaveAttribute('aria-valuenow', '50')
    )

    act(() => xhr.respond(200, '{"ok":true}'))
    await waitFor(() =>
      expect(screen.getByText(/Uploaded/)).toBeInTheDocument()
    )
    await waitFor(() => expect(onAllComplete).toHaveBeenCalledTimes(1))
  })

  it('turns away a file over maxSize without starting a request', async () => {
    const { container } = render(<FileUpload url='/api/upload' maxSize={100} />)

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('huge.bin', 5000)] }
    })

    expect(screen.getByText(/over the 100 B limit/)).toBeInTheDocument()
    expect(FakeXHR.instances).toHaveLength(0)
  })

  it('turns away a file the accept list does not cover', () => {
    const { container } = render(
      <FileUpload url='/api/upload' accept='image/*' />
    )

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('notes.txt', 10, 'text/plain')] }
    })

    expect(screen.getByText(/not an accepted file type/)).toBeInTheDocument()
    expect(FakeXHR.instances).toHaveLength(0)
  })

  it('aborts the request when the item is canceled', async () => {
    const { container } = render(<FileUpload url='/api/upload' />)

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('big.zip', 9000)] }
    })

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: /Cancel big.zip/ }))

    expect(FakeXHR.last().aborted).toBe(true)
    await waitFor(() =>
      expect(screen.getByText('Canceled')).toBeInTheDocument()
    )
  })

  it('surfaces a failed upload and offers a retry', async () => {
    const { container } = render(<FileUpload url='/api/upload' />)

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('a.txt', 10)] }
    })

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    act(() => FakeXHR.last().respond(500, 'server exploded'))

    await waitFor(() =>
      expect(screen.getByText(/status 500/)).toBeInTheDocument()
    )

    fireEvent.click(screen.getByRole('button', { name: /Retry a.txt/ }))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(2))
  })

  it('holds files back until start() when autoStart is off', async () => {
    const { container } = render(
      <FileUpload url='/api/upload' autoStart={false}>
        {(api) => (
          <button type='button' onClick={() => api.start()}>
            Upload {api.items.length}
          </button>
        )}
      </FileUpload>
    )

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('a.txt', 10)] }
    })

    expect(screen.getByText(/Upload 1/)).toBeInTheDocument()
    expect(FakeXHR.instances).toHaveLength(0)

    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
  })

  it('keeps only `concurrency` uploads in flight at once', async () => {
    const { container } = render(
      <FileUpload url='/api/upload' concurrency={2} />
    )

    fireEvent.change(fileInput(container), {
      target: {
        files: [
          makeFile('1.txt', 10),
          makeFile('2.txt', 10),
          makeFile('3.txt', 10)
        ]
      }
    })

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(2))
    // The third only starts once a slot frees up.
    act(() => FakeXHR.instances[0].respond(200))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(3))
  })

  it('lets a custom component replace the bar entirely', () => {
    const CustomBar = ({ value }: { value: number }): React.ReactElement => (
      <div data-testid='custom-bar'>{Math.round(value)}</div>
    )

    const { container } = render(
      <FileUpload
        url='/api/upload'
        autoStart={false}
        components={{ ProgressBar: CustomBar }}
      />
    )

    fireEvent.change(fileInput(container), {
      target: { files: [makeFile('a.txt', 10)] }
    })

    expect(screen.getByTestId('custom-bar')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})
