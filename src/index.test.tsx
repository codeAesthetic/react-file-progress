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

const drop = (container: HTMLElement, ...files: File[]): void => {
  fireEvent.change(fileInput(container), { target: { files } })
}

/** Waits for the file to finish loading into the browser and reach `ready`. */
const waitForReady = async (name: string): Promise<void> => {
  await waitFor(() =>
    expect(screen.getByText(/In browser/)).toBeInTheDocument()
  )
  expect(screen.getByText(name)).toBeInTheDocument()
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

  it('tags the status so loading and uploading can be styled apart', () => {
    const { container } = render(<ProgressBar value={10} status='loading' />)
    expect(container.querySelector('.rfu-progress')).toHaveAttribute(
      'data-status',
      'loading'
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
        <FileUpload />
      </>
    )
    expect(document.querySelectorAll(`#${STYLE_ELEMENT_ID}`)).toHaveLength(1)
  })
})

describe('loading into the browser', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads an added file and stops there — nothing is uploaded', async () => {
    const onLoadComplete = vi.fn()
    const { container } = render(
      <FileUpload url='/api/upload' onLoadComplete={onLoadComplete} />
    )

    drop(container, makeFile('notes.txt', 400))

    await waitForReady('notes.txt')
    expect(screen.getByText(/In browser/)).toBeInTheDocument()
    // The whole point: no request was made.
    expect(FakeXHR.instances).toHaveLength(0)
    expect(onLoadComplete).toHaveBeenCalledTimes(1)
  })

  it('hands back the loaded bytes on the item', async () => {
    const onLoadComplete = vi.fn()
    const { container } = render(<FileUpload onLoadComplete={onLoadComplete} />)

    drop(container, makeFile('data.bin', 128))

    await waitFor(() => expect(onLoadComplete).toHaveBeenCalled())
    const item = onLoadComplete.mock.calls[0][0]
    expect(item.status).toBe('ready')
    expect(item.data).toBeInstanceOf(Blob)
    expect(item.data.size).toBe(128)
  })

  it('works with no url at all — the load-only case', async () => {
    const { container } = render(<FileUpload />)
    drop(container, makeFile('local.txt', 200))

    await waitForReady('local.txt')
    // No url means no upload button, because there is nowhere to send it.
    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull()
  })
})

describe('uploading', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uploads only once the button is pressed', async () => {
    const onUploadComplete = vi.fn()
    const { container } = render(
      <FileUpload url='/api/upload' onUploadComplete={onUploadComplete} />
    )

    drop(container, makeFile('report.pdf', 1000))
    await waitForReady('report.pdf')
    expect(FakeXHR.instances).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))

    act(() => FakeXHR.last().progress(500, 1000))
    await waitFor(() =>
      expect(
        screen.getByRole('progressbar', { name: /report.pdf/ })
      ).toHaveAttribute('aria-valuenow', '50')
    )

    act(() => FakeXHR.last().respond(200, '{"id":7}'))
    await waitFor(() =>
      expect(screen.getByText(/Uploaded/)).toBeInTheDocument()
    )
    expect(onUploadComplete.mock.calls[0][0].response).toEqual({ id: 7 })
  })

  it('uploads automatically with uploadFileOnLoad', async () => {
    const { container } = render(
      <FileUpload url='/api/upload' uploadFileOnLoad />
    )

    drop(container, makeFile('auto.txt', 300))

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    // No manual button — it would be redundant.
    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull()

    act(() => FakeXHR.last().respond(200))
    await waitFor(() =>
      expect(screen.getByText(/Uploaded/)).toBeInTheDocument()
    )
  })

  it('returns to ready when an upload is canceled, keeping the file', async () => {
    const { container } = render(<FileUpload url='/api/upload' />)

    drop(container, makeFile('big.zip', 9000))
    await waitForReady('big.zip')
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: /Cancel big.zip/ }))

    expect(FakeXHR.last().aborted).toBe(true)
    // The bytes never left the browser, so the file is ready to send again.
    await waitFor(() =>
      expect(screen.getByText(/In browser/)).toBeInTheDocument()
    )
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
  })

  it('surfaces a failed upload and retries it', async () => {
    const onError = vi.fn()
    const { container } = render(
      <FileUpload url='/api/upload' onError={onError} />
    )

    drop(container, makeFile('a.txt', 100))
    await waitForReady('a.txt')
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))

    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
    act(() => FakeXHR.last().respond(500))

    await waitFor(() =>
      expect(screen.getByText(/status 500/)).toBeInTheDocument()
    )
    expect(onError).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(2))
  })
})

describe('validation', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows an oversized file as an error in the same list', async () => {
    const onError = vi.fn()
    const { container } = render(
      <FileUpload url='/api/upload' maxSize={100} onError={onError} />
    )

    drop(container, makeFile('huge.bin', 5000))

    expect(screen.getByText(/over the 100 B limit/)).toBeInTheDocument()
    expect(screen.getByText('huge.bin')).toBeInTheDocument()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(FakeXHR.instances).toHaveLength(0)
  })

  it('rejects a file the accept list does not cover', () => {
    const { container } = render(<FileUpload accept='image/*' />)
    drop(container, makeFile('notes.txt', 10, 'text/plain'))
    expect(screen.getByText(/not an accepted file type/)).toBeInTheDocument()
  })
})

describe('customization', () => {
  beforeEach(() => {
    FakeXHR.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXHRConstructor)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lets a custom component replace the bar', async () => {
    const CustomBar = ({ value }: { value: number }): React.ReactElement => (
      <div data-testid='custom-bar'>{Math.round(value)}</div>
    )

    const { container } = render(
      <FileUpload url='/api/upload' components={{ ProgressBar: CustomBar }} />
    )

    drop(container, makeFile('a.txt', 100))
    await waitForReady('a.txt')
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))

    await waitFor(() =>
      expect(screen.getByTestId('custom-bar')).toBeInTheDocument()
    )
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('lets a custom container wrap the whole thing', () => {
    const MyCard = ({
      children
    }: {
      children: React.ReactNode
    }): React.ReactElement => (
      <section data-testid='my-card'>{children}</section>
    )

    render(<FileUpload components={{ Container: MyCard }} />)
    expect(screen.getByTestId('my-card')).toBeInTheDocument()
  })

  it('hands the whole api to a render prop', async () => {
    const { container } = render(
      <FileUpload url='/api/upload'>
        {({ items, upload }) => (
          <button type='button' onClick={() => upload()}>
            Send {items.length} ({items[0]?.status ?? 'none'})
          </button>
        )}
      </FileUpload>
    )

    drop(container, makeFile('a.txt', 100))
    await waitFor(() =>
      expect(screen.getByText(/Send 1 \(ready\)/)).toBeInTheDocument()
    )

    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(FakeXHR.instances).toHaveLength(1))
  })
})
