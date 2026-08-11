import { memo, useRef, useState } from 'react'

import {
  FileItem,
  FileUpload,
  ProgressBar,
  formatBytes
} from 'react-file-upload-progress'
import type {
  FileItemProps,
  ProgressBarProps,
  UseFileUploadResult
} from 'react-file-upload-progress'
// Note: no stylesheet import. The components inject their own styles.

// The dev server has a deliberately throttled upload endpoint (see
// vite.config.ts). A static build has no server, so it posts to a public echo
// service instead — with a small size cap, since it is somebody else's box.
const PROD = import.meta.env.PROD
const UPLOAD_URL = PROD ? 'https://httpbin.org/post' : '/api/upload'
const FAILING_URL = PROD ? 'https://httpbin.org/status/500' : '/api/upload-fail'

interface Settings {
  withUrl: boolean
  uploadFileOnLoad: boolean
  maxSizeMB: number
  accept: string
  multiple: boolean
  disabled: boolean
  failing: boolean
  slowLoad: boolean
  slowUpload: boolean
  customUI: boolean
  barColor: string
  barHeight: number
  showLabel: boolean
}

const DEFAULTS: Settings = {
  withUrl: false,
  uploadFileOnLoad: false,
  maxSizeMB: PROD ? 5 : 200,
  accept: '',
  multiple: true,
  disabled: false,
  failing: false,
  slowLoad: false,
  slowUpload: false,
  customUI: false,
  barColor: '#3b82f6',
  barHeight: 6,
  showLabel: false
}

const PRESETS: Array<{ name: string; blurb: string; settings: Partial<Settings> }> =
  [
    {
      name: 'Load into browser',
      blurb:
        'The default, and no server anywhere — not even a url. The file loads off disk and stops at ready, with its bytes on item.data.',
      settings: { withUrl: false, uploadFileOnLoad: false, customUI: false }
    },
    {
      name: 'Upload on click',
      blurb:
        'A url is set, so each ready file gets an Upload button you press when you want.',
      settings: { withUrl: true, uploadFileOnLoad: false, customUI: false }
    },
    {
      name: 'uploadFileOnLoad',
      blurb:
        'One flag, and the upload fires the moment the file finishes loading. No button.',
      settings: { withUrl: true, uploadFileOnLoad: true, customUI: false }
    },
    {
      name: 'Custom components',
      blurb: 'The same logic with the card and the bar swapped for your own.',
      settings: { withUrl: true, uploadFileOnLoad: false, customUI: true }
    }
  ]

/* ---------- simulated slow disk ---------- */

/**
 * Feeds the library the same file, only slowly.
 *
 * Reading off a local SSD is near-instant — 150MB lands in about 90ms — so the
 * load bar is gone before you see it. This hands the library a stream that
 * takes a few seconds instead, which is what the read genuinely costs from a
 * network share, a cloud-synced folder or an external drive. Nothing in the
 * library changes; it just receives a slower source.
 */
function makeSlowFile(file: File, targetSeconds: number): File {
  const CHUNK = 128 * 1024
  const chunks = Math.max(1, Math.ceil(file.size / CHUNK))
  const delay = (targetSeconds * 1000) / chunks

  return {
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
    stream(): ReadableStream<Uint8Array> {
      let offset = 0
      return new ReadableStream<Uint8Array>({
        async pull(controller) {
          if (offset >= file.size) {
            controller.close()
            return
          }
          const end = Math.min(offset + CHUNK, file.size)
          const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer())
          offset = end
          await new Promise((resolve) => setTimeout(resolve, delay))
          controller.enqueue(bytes)
        }
      })
    }
    // Duck-typed rather than a real File: the library only reads name, size,
    // type and stream(), and File cannot be subclassed with a custom stream.
  } as unknown as File
}

/** The default look, rebuilt from the exported pieces via the children prop. */
function SlowDiskBody({ api }: { api: UseFileUploadResult }): React.ReactElement {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <input
        ref={inputRef}
        type='file'
        multiple
        className='rfu-input'
        data-slow='true'
        onChange={(event) => {
          api.addFiles(
            Array.from(event.target.files ?? []).map((f) => makeSlowFile(f, 4))
          )
          event.target.value = ''
        }}
      />
      <button
        type='button'
        className='rfu-dropzone'
        onClick={() => inputRef.current?.click()}
      >
        <span className='rfu-dropzone-label'>
          Drop a file to load it into the browser
        </span>
        <span className='rfu-dropzone-hint'>
          Simulating a slow disk — a network drive or external SSD
        </span>
      </button>

      {api.items.length > 0 ? (
        <ul className='rfu-list'>
          {api.items.map((item) => (
            <FileItem
              key={item.id}
              item={item}
              upload={() => api.upload(item.id)}
              cancel={() => api.cancel(item.id)}
              retry={() => api.retry(item.id)}
              remove={() => api.remove(item.id)}
              canUpload={false}
              ProgressBar={ProgressBar}
            />
          ))}
        </ul>
      ) : null}
    </>
  )
}

/* ---------- custom slot components ---------- */

const StripeBar = memo(function StripeBar({ value, status }: ProgressBarProps) {
  const done = status === 'uploaded'
  return (
    <div className='stripe'>
      <div
        className='stripe-fill'
        style={{
          width: `${value}%`,
          background: done
            ? '#16a34a'
            : 'linear-gradient(90deg,#f59e0b,#ef4444)'
        }}
      />
      <span className='stripe-value'>{Math.round(value)}%</span>
    </div>
  )
})

const CardItem = memo(function CardItem({
  item,
  upload,
  cancel,
  remove,
  canUpload,
  ProgressBar: Bar
}: FileItemProps) {
  const busy = item.status === 'loading' || item.status === 'uploading'
  const value =
    item.status === 'loading' ? item.loadProgress : item.uploadProgress

  return (
    <li className='card-item'>
      <div className='card-item-top'>
        <strong>{item.file.name}</strong>
        <span>
          {item.status === 'ready' && canUpload ? (
            <button type='button' onClick={upload}>
              Send
            </button>
          ) : null}
          <button type='button' onClick={busy ? cancel : remove}>
            {busy ? 'Stop' : 'Remove'}
          </button>
        </span>
      </div>
      {busy || item.status === 'uploaded' ? (
        <Bar value={value} status={item.status} />
      ) : null}
      <small>
        {item.status} · {formatBytes(item.file.size)}
      </small>
    </li>
  )
})

/* ---------- generated snippet ---------- */

function uploadUrl(s: Settings): string | undefined {
  if (!s.withUrl) return undefined
  const base = s.failing ? FAILING_URL : UPLOAD_URL
  // The dev mock server reads ?ms= to pace the upload. httpbin has no such
  // knob, so on the deployed demo the speed is whatever the network gives you.
  return s.slowUpload && !PROD ? `${base}?ms=9000` : base
}

function snippetFor(s: Settings): string {
  const lines: string[] = []
  if (s.withUrl) lines.push(`  url='${uploadUrl(s)}'`)
  if (s.uploadFileOnLoad) lines.push('  uploadFileOnLoad')
  if (s.accept) lines.push(`  accept='${s.accept}'`)
  lines.push(`  maxSize={${s.maxSizeMB} * 1024 * 1024}`)
  if (!s.multiple) lines.push('  multiple={false}')
  if (s.disabled) lines.push('  disabled')
  if (s.barColor !== DEFAULTS.barColor || s.barHeight !== DEFAULTS.barHeight || s.showLabel) {
    lines.push(
      `  progressBar={{ color: '${s.barColor}', height: ${s.barHeight}${s.showLabel ? ', showLabel: true' : ''} }}`
    )
  }
  if (s.customUI) {
    lines.push('  components={{ Item: CardItem, ProgressBar: StripeBar }}')
  }
  return `<FileUpload\n${lines.join('\n')}\n/>`
}

/* ---------- app ---------- */

const App = () => {
  const [settings, setSettings] = useState<Settings>({
    ...DEFAULTS,
    ...PRESETS[0].settings
  })
  const [preset, setPreset] = useState(PRESETS[0].name)
  // Bumping this remounts the uploader, which is the simplest way to clear the
  // file list when someone switches to a preset that behaves differently.
  const [resetKey, setResetKey] = useState(0)

  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void =>
    setSettings((prev) => ({ ...prev, [key]: value }))

  const applyPreset = (name: string, patch: Partial<Settings>): void => {
    setPreset(name)
    setSettings((prev) => ({ ...prev, ...patch }))
    setResetKey((n) => n + 1)
  }

  const blurb = PRESETS.find((p) => p.name === preset)?.blurb

  return (
    <main className='page'>
      <header>
        <h1>react-file-upload-progress</h1>
        <p className='sub'>
          A progress bar for getting a file <em>into the browser</em> — and
          another for sending it to a server, only when you say so.
        </p>
      </header>

      <nav className='tabs'>
        {PRESETS.map((entry) => (
          <button
            key={entry.name}
            type='button'
            className={entry.name === preset ? 'tab tab-active' : 'tab'}
            onClick={() => applyPreset(entry.name, entry.settings)}
          >
            {entry.name}
          </button>
        ))}
      </nav>

      <p className='blurb'>{blurb}</p>

      <section className='stage'>
        <FileUpload
          key={resetKey}
          url={uploadUrl(settings)}
          uploadFileOnLoad={settings.uploadFileOnLoad}
          accept={settings.accept || undefined}
          maxSize={settings.maxSizeMB * 1024 * 1024}
          multiple={settings.multiple}
          disabled={settings.disabled}
          progressBar={{
            color: settings.barColor,
            height: settings.barHeight,
            showLabel: settings.showLabel
          }}
          components={
            settings.customUI
              ? { Item: CardItem, ProgressBar: StripeBar }
              : undefined
          }
        >
          {settings.slowLoad
            ? (api) => <SlowDiskBody api={api} />
            : undefined}
        </FileUpload>
      </section>

      <section className='panel'>
        <h2>Play with the props</h2>

        <div className='controls'>
          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.withUrl}
              onChange={(e) => set('withUrl', e.target.checked)}
            />
            <span>
              <code>url</code> set — enables uploading at all
            </span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.uploadFileOnLoad}
              disabled={!settings.withUrl}
              onChange={(e) => set('uploadFileOnLoad', e.target.checked)}
            />
            <span>
              <code>uploadFileOnLoad</code>
            </span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.multiple}
              onChange={(e) => set('multiple', e.target.checked)}
            />
            <span>
              <code>multiple</code>
            </span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.disabled}
              onChange={(e) => set('disabled', e.target.checked)}
            />
            <span>
              <code>disabled</code>
            </span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.customUI}
              onChange={(e) => set('customUI', e.target.checked)}
            />
            <span>
              <code>components</code> — custom card and bar
            </span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.failing}
              disabled={!settings.withUrl}
              onChange={(e) => set('failing', e.target.checked)}
            />
            <span>Make the server fail, for the error and retry states</span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.slowLoad}
              onChange={(e) => set('slowLoad', e.target.checked)}
            />
            <span>Simulate a slow disk — watch the load bar</span>
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.slowUpload}
              disabled={!settings.withUrl || PROD}
              onChange={(e) => set('slowUpload', e.target.checked)}
            />
            <span>
              Slow upload — watch the bar creep
              {PROD ? ' (local dev only)' : ''}
            </span>
          </label>

          <label className='ctl ctl-wide'>
            <span>
              <code>maxSize</code> — {settings.maxSizeMB} MB
            </span>
            <input
              type='range'
              min={1}
              max={PROD ? 20 : 500}
              value={settings.maxSizeMB}
              onChange={(e) => set('maxSizeMB', Number(e.target.value))}
            />
          </label>

          <label className='ctl ctl-wide'>
            <span>
              <code>accept</code> — file types
            </span>
            <select
              value={settings.accept}
              onChange={(e) => set('accept', e.target.value)}
            >
              <option value=''>anything</option>
              <option value='image/*'>image/*</option>
              <option value='video/*'>video/*</option>
              <option value='.pdf'>.pdf</option>
              <option value='.pdf,.doc,.docx'>.pdf,.doc,.docx</option>
            </select>
          </label>

          <label className='ctl ctl-wide'>
            <span>
              <code>progressBar.height</code> — {settings.barHeight}px
            </span>
            <input
              type='range'
              min={2}
              max={24}
              value={settings.barHeight}
              onChange={(e) => set('barHeight', Number(e.target.value))}
            />
          </label>

          <label className='ctl ctl-wide'>
            <span>
              <code>progressBar.color</code>
            </span>
            <input
              type='color'
              value={settings.barColor}
              onChange={(e) => set('barColor', e.target.value)}
            />
          </label>

          <label className='ctl'>
            <input
              type='checkbox'
              checked={settings.showLabel}
              onChange={(e) => set('showLabel', e.target.checked)}
            />
            <span>
              <code>progressBar.showLabel</code>
            </span>
          </label>
        </div>

        <pre className='snippet'>{snippetFor(settings)}</pre>
      </section>

      {PROD ? (
        <p className='note'>
          This deployed demo posts to httpbin.org, so upload speed is real
          network time and files are capped at 20MB. Running it locally uses a
          throttled endpoint built into the dev server.
        </p>
      ) : null}
    </main>
  )
}

export default App
