import { memo, useState } from 'react'

import {
  FileUpload,
  ProgressBar,
  formatBytes,
  useFileUpload
} from 'react-file-upload-progress'
import type { FileItemProps, ProgressBarProps } from 'react-file-upload-progress'
// Note: no stylesheet import. The components inject their own styles.

const UPLOAD_URL = '/api/upload'
const FAILING_URL = '/api/upload-fail'

type DemoId = 'default' | 'phases' | 'themed' | 'slots' | 'headless'

const DEMOS: Array<{ id: DemoId; title: string; blurb: string }> = [
  {
    id: 'default',
    title: 'Default',
    blurb:
      'Upload only. The File streams straight from disk to the server — nothing is read into memory first.'
  },
  {
    id: 'phases',
    title: 'Read + upload',
    blurb:
      'readBeforeUpload turns on the disk-read phase. Watch the bar go purple while reading, then blue while uploading.'
  },
  {
    id: 'themed',
    title: 'Themed bar',
    blurb: 'width, color, height and trackColor on the progress bar.'
  },
  {
    id: 'slots',
    title: 'Custom components',
    blurb: 'The card and the bar swapped for your own components.'
  },
  {
    id: 'headless',
    title: 'Headless',
    blurb: 'useFileUpload on its own, with the UI written from scratch.'
  }
]

/* ---------- custom slot components ---------- */

const StripeBar = memo(function StripeBar({
  value,
  phase
}: ProgressBarProps) {
  const done = phase === 'success'
  return (
    <div className='stripe'>
      <div
        className='stripe-fill'
        style={{
          width: `${value}%`,
          background: done ? '#16a34a' : 'linear-gradient(90deg,#f59e0b,#ef4444)'
        }}
      />
      <span className='stripe-value'>{Math.round(value)}%</span>
    </div>
  )
})

const CardItem = memo(function CardItem({
  item,
  cancel,
  remove,
  ProgressBar: Bar
}: FileItemProps) {
  const active =
    item.progress.phase === 'reading' || item.progress.phase === 'uploading'

  return (
    <li className='card-item'>
      <div className='card-item-top'>
        <strong>{item.file.name}</strong>
        <button type='button' onClick={active ? cancel : remove}>
          {active ? 'Stop' : 'Remove'}
        </button>
      </div>
      <Bar value={item.progress.overall} phase={item.progress.phase} />
      <small>{formatBytes(item.file.size)}</small>
    </li>
  )
})

/* ---------- headless demo ---------- */

function HeadlessDemo() {
  const { items, addFiles, cancel, overall, isUploading } = useFileUpload({
    url: UPLOAD_URL,
    readBeforeUpload: true
  })

  return (
    <div className='headless'>
      <input
        type='file'
        multiple
        onChange={(event) => addFiles(event.target.files)}
      />

      {items.length > 0 ? (
        <>
          <p className='headless-total'>
            {Math.round(overall)}% overall
            {isUploading ? (
              <button type='button' onClick={() => cancel()}>
                Cancel all
              </button>
            ) : null}
          </p>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <code>{item.file.name}</code> — {item.progress.phase} ·{' '}
                {Math.round(item.progress.overall)}%
                {item.progress.bytesPerSecond > 0
                  ? ` · ${formatBytes(item.progress.bytesPerSecond)}/s`
                  : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}

/* ---------- app ---------- */

const App = () => {
  const [demo, setDemo] = useState<DemoId>('default')
  const [failing, setFailing] = useState(false)
  const url = failing ? FAILING_URL : UPLOAD_URL

  const active = DEMOS.find((entry) => entry.id === demo)

  return (
    <main className='page'>
      <header>
        <h1>react-file-upload-progress</h1>
        <p className='sub'>
          Real progress for both phases — reading the file off disk, and pushing
          it to the server. The dev server throttles uploads on purpose so the
          bars are actually watchable.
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

      <label className='toggle'>
        <input
          type='checkbox'
          checked={failing}
          onChange={(event) => setFailing(event.target.checked)}
        />
        Make the server fail, to see the error and retry states
      </label>

      <p className='blurb'>{active?.blurb}</p>

      <section className='stage'>
        {demo === 'default' ? (
          <FileUpload url={url} hint='Any file, up to 50MB' maxSize={50e6} />
        ) : null}

        {demo === 'phases' ? (
          <FileUpload
            url={url}
            readBeforeUpload
            showOverallBar
            label='Drop files to read, then upload'
            hint='The first 15% of each bar is the disk read'
          />
        ) : null}

        {demo === 'themed' ? (
          <FileUpload
            url={url}
            label='Themed bars'
            hint='width, color, height, trackColor'
            progressBar={{
              width: '100%',
              height: 12,
              color: '#8b5cf6',
              trackColor: '#ede9fe',
              radius: 4,
              showLabel: true
            }}
          />
        ) : null}

        {demo === 'slots' ? (
          <FileUpload
            url={url}
            label='Custom card and bar'
            components={{ Item: CardItem, ProgressBar: StripeBar }}
          />
        ) : null}

        {demo === 'headless' ? <HeadlessDemo /> : null}
      </section>

      <section className='standalone'>
        <h2>ProgressBar on its own</h2>
        <p className='blurb'>
          The bar is exported separately, with no upload attached.
        </p>
        <div className='bars'>
          <ProgressBar value={35} showLabel />
          <ProgressBar value={70} color='#22c55e' height={10} showLabel />
          <ProgressBar value={0} indeterminate />
        </div>
      </section>
    </main>
  )
}

export default App
