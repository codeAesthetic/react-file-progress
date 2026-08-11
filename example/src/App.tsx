import { memo, useState } from 'react'

import { FileUpload, formatBytes } from 'react-file-upload-progress'
import type {
  FileItemProps,
  ProgressBarProps
} from 'react-file-upload-progress'
// Note: no stylesheet import. The components inject their own styles.

// The dev server has a deliberately throttled upload endpoint (see
// vite.config.ts). A static build has no server, so it posts to a public echo
// service instead — with a small size cap, since it is somebody else's box.
const PROD = import.meta.env.PROD
const UPLOAD_URL = PROD ? 'https://httpbin.org/post' : '/api/upload'
const FAILING_URL = PROD ? 'https://httpbin.org/status/500' : '/api/upload-fail'
const MAX_SIZE = PROD ? 5e6 : 200e6

type DemoId = 'load' | 'upload' | 'auto' | 'custom'

const DEMOS: Array<{ id: DemoId; title: string; blurb: string }> = [
  {
    id: 'load',
    title: 'Load into browser',
    blurb:
      'The default, and no server anywhere — not even a url. Drop something big to watch it load off disk. It stops at ready, with the bytes on item.data.'
  },
  {
    id: 'upload',
    title: 'Upload on click',
    blurb:
      'Same load, but a url is set — so each ready file gets an Upload button that you press when you want.'
  },
  {
    id: 'auto',
    title: 'uploadFileOnLoad',
    blurb:
      'One flag, and the upload fires the moment the file finishes loading. No button.'
  },
  {
    id: 'custom',
    title: 'Customize',
    blurb: 'The card and the bar replaced with your own components.'
  }
]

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
  const value = item.status === 'loading' ? item.loadProgress : item.uploadProgress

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

/* ---------- app ---------- */

const App = () => {
  const [demo, setDemo] = useState<DemoId>('load')
  const [failing, setFailing] = useState(false)
  const url = failing ? FAILING_URL : UPLOAD_URL
  const active = DEMOS.find((entry) => entry.id === demo)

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
        {DEMOS.map((entry) => (
          <button
            key={entry.id}
            type='button'
            className={entry.id === demo ? 'tab tab-active' : 'tab'}
            onClick={() => setDemo(entry.id)}
          >
            {entry.title}
          </button>
        ))}
      </nav>

      {demo !== 'load' ? (
        <label className='toggle'>
          <input
            type='checkbox'
            checked={failing}
            onChange={(event) => setFailing(event.target.checked)}
          />
          Make the server fail, to see the error and retry states
        </label>
      ) : null}

      <p className='blurb'>{active?.blurb}</p>

      <section className='stage'>
        {demo === 'load' ? (
          <FileUpload
            maxSize={MAX_SIZE}
            label='Drop a file to load it into the browser'
            hint='Nothing is uploaded — there is no url set'
          />
        ) : null}

        {demo === 'upload' ? (
          <FileUpload
            url={url}
            maxSize={MAX_SIZE}
            hint='Loads first, then waits for you to press Upload'
          />
        ) : null}

        {demo === 'auto' ? (
          <FileUpload
            url={url}
            uploadFileOnLoad
            maxSize={MAX_SIZE}
            hint='Uploads itself as soon as it has loaded'
          />
        ) : null}

        {demo === 'custom' ? (
          <FileUpload
            url={url}
            maxSize={MAX_SIZE}
            label='Custom card and bar'
            components={{ Item: CardItem, ProgressBar: StripeBar }}
          />
        ) : null}
      </section>

      {PROD ? (
        <p className='note'>
          This deployed demo posts to httpbin.org, so upload speed is real
          network time and files are capped at 5MB. Running it locally uses a
          throttled endpoint built into the dev server.
        </p>
      ) : null}
    </main>
  )
}

export default App
