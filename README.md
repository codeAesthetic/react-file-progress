# react-file-upload-progress

> Tiny React file upload with real progress — for both the disk-to-browser read and the browser-to-server upload

[![NPM](https://img.shields.io/npm/v/react-file-upload-progress.svg)](https://www.npmjs.com/package/react-file-upload-progress) [![License](https://img.shields.io/npm/l/react-file-upload-progress.svg)](https://www.npmjs.com/package/react-file-upload-progress)

- Byte-level progress, speed and ETA — not a fake animation
- Drop zone, multi-file queue, cancel, retry, concurrency limit
- Every piece swappable: bring your own card, your own bar, or no UI at all
- No stylesheet import — the components inject their own styles
- Themeable via props or CSS custom properties
- SSR safe, ships ESM + CJS with TypeScript types
- Zero runtime dependencies

## Install

```bash
npm install --save react-file-upload-progress
```

React 16.8 or newer is required (it is a peer dependency).

## The two phases

There are two different things people mean by "upload progress", and this
library reports both:

| Phase | What is happening | When it runs |
| --- | --- | --- |
| `reading` | Bytes move from the user's disk into browser memory | Only when you ask for it |
| `uploading` | Bytes move from the browser to your server | Always |

**The read phase is off by default, on purpose.** `XMLHttpRequest` streams a
`File` straight from disk, so reading it into memory first costs a full extra
copy of the file and buys nothing. Turn it on only when you actually need the
bytes on the client:

```tsx
<FileUpload url='/api/upload' readBeforeUpload />          // want the phase
<FileUpload url='/api/upload' transform={compressImage} /> // implies the phase
```

Typical reasons: generating a thumbnail, hashing for deduplication, encrypting,
compressing, or validating file contents before sending.

When both phases run they share one bar. Reading is worth the first 15% of it by
default, because reading from disk runs at hundreds of MB/s while uploads rarely
beat a few MB/s — an even split would sprint to halfway and then crawl. Tune it
with `phaseWeights`.

## Usage

One import. The stylesheet is injected automatically the first time a component
mounts.

```tsx
import { FileUpload } from 'react-file-upload-progress'

const App = () => (
  <FileUpload
    url='/api/upload'
    accept='image/*'
    maxSize={10 * 1024 * 1024}
    onItemComplete={(item) => console.log(item.file.name, item.result)}
  />
)
```

## Demo

Five variants — default, read + upload, a themed bar, custom components, and a
headless build — plus a deliberately throttled upload endpoint so the bars are
actually watchable:

```bash
cd example && npm install && npm run dev
```

# Reference

## `<FileUpload />`

Accepts everything in [`useFileUpload` options](#usefileupload) plus:

| Property | description | Type | Default |
| --- | --- | --- | --- |
| `multiple` | allow selecting more than one file | boolean | true |
| `disabled` | block picking and dropping | boolean | false |
| `label` | drop zone heading | ReactNode | 'Drop files here, or click to browse' |
| `hint` | smaller line under the label | ReactNode | - |
| `showFileList` | render the per-file list | boolean | true |
| `showOverallBar` | add one size-weighted bar for the whole batch | boolean | false |
| `components` | swap in your own Container, DropZone, Item or ProgressBar | object | - |
| `classNames` | class names for root, dropzone, list, item, bar | object | - |
| `progressBar` | props forwarded to every bar | Partial\<ProgressBarProps\> | - |
| `children` | render prop replacing the body, receiving the hook result | function | - |

## `<ProgressBar />`

Exported on its own — usable with no upload attached.

| Property | description | Type | Default |
| --- | --- | --- | --- |
| `value` | progress, 0–100 (clamped) | number | - |
| `indeterminate` | animate instead of filling | boolean | false |
| `phase` | tints the fill per phase | TransferPhase | 'uploading' |
| `width` | overall width; numbers become px | number \| string | 100% |
| `height` | track thickness; numbers become px | number \| string | 6px |
| `color` | fill color, overriding the phase tint | string | #3b82f6 |
| `trackColor` | color of the unfilled track | string | rgba(0,0,0,.09) |
| `radius` | corner rounding | number \| string | 999px |
| `showLabel` | render the percentage beside the track | boolean | false |
| `formatLabel` | custom label | (value, phase) => ReactNode | `42%` |

```tsx
<ProgressBar value={62} width={240} height={10} color='#8b5cf6' showLabel />
```

Renders `role="progressbar"` with `aria-valuenow`, and drops `aria-valuenow` in
favour of `aria-busy` while indeterminate, so it is not announced as 0%.

## `useFileUpload`

The queue and state machine, with no UI attached.

```tsx
const { items, addFiles, start, cancel, retry, remove, clear, overall, isUploading } =
  useFileUpload({ url: '/api/upload' })
```

### Options

| Option | description | Type | Default |
| --- | --- | --- | --- |
| `url` | where to send the file | string | - |
| `method` | HTTP method | string | 'POST' |
| `headers` | request headers | Record\<string, string\> | - |
| `body` | 'formdata' for multipart, 'binary' for pre-signed URLs | string | 'formdata' |
| `fieldName` | multipart field holding the file | string | 'file' |
| `formData` | extra multipart fields | Record\<string, string\> | - |
| `withCredentials` | send cookies cross-origin | boolean | false |
| `timeout` | ms before abandoning the request | number | 0 |
| `readBeforeUpload` | run the disk-read phase | boolean | false |
| `transform` | rewrite bytes before upload; implies the read phase | (data, file) => Blob | - |
| `phaseWeights` | how much of the bar each phase owns | { reading, uploading } | { .15, .85 } |
| `throttleMs` | how often progress is reported | number | 100 |
| `autoStart` | begin as soon as files are added | boolean | true |
| `concurrency` | how many uploads run at once | number | 3 |
| `accept` | same grammar as the input attribute | string | - |
| `maxSize` | largest allowed size in bytes | number | - |
| `maxFiles` | cap on the queue | number | - |
| `onItemComplete` | one file finished | (item) => void | - |
| `onItemError` | one file failed | (item) => void | - |
| `onAllComplete` | the last in-flight transfer settled | (items) => void | - |
| `onReject` | files turned away by validation | (rejected) => void | - |
| `onProgress` | every progress tick, for any file | (progress) => void | - |

### Progress shape

Each item carries a `progress` object:

```ts
{
  phase: 'idle' | 'reading' | 'uploading' | 'success' | 'error' | 'canceled'
  loaded: number          // bytes moved in the current phase
  total: number           // bytes to move in the current phase
  percent: number         // through the current phase alone, 0–100
  overall: number         // across every phase, 0–100 — this is what bars render
  bytesPerSecond: number  // smoothed
  etaSeconds: number | null
  indeterminate: boolean
}
```

## Styling

Three levels, cheapest first.

**CSS custom properties** — set them on `.rfu-root` or `.rfu-progress`, or pass
the matching props:

```css
.rfu-root {
  --rfu-bar-color: #3b82f6;
  --rfu-bar-color-reading: #a78bfa;
  --rfu-bar-track: rgba(0, 0, 0, 0.09);
  --rfu-bar-height: 6px;
  --rfu-bar-radius: 999px;
  --rfu-success: #22c55e;
  --rfu-danger: #ef4444;
  --rfu-surface: #fff;
  --rfu-border: rgba(0, 0, 0, 0.14);
  --rfu-text: #111;
  --rfu-muted: #6b7280;
  --rfu-radius: 12px;
}
```

**Class names** — stable and unhashed: `rfu-root`, `rfu-surface`, `rfu-dropzone`,
`rfu-list`, `rfu-item`, `rfu-progress`, `rfu-progress-track`,
`rfu-progress-fill`, `rfu-progress-label`. The bar also carries
`data-phase="reading|uploading|success|error"`.

**Components** — replace any piece outright:

```tsx
<FileUpload
  url='/api/upload'
  components={{ Item: MyRow, ProgressBar: MyBar }}
/>
```

Slots are components rather than render props so they can be wrapped in
`React.memo` — they re-render up to ten times a second per file. Drag-and-drop
handlers stay on the wrapper the library owns, so a custom drop zone cannot
break file dropping by forgetting to spread props.

## Headless

`children` takes over the body while keeping the queue:

```tsx
<FileUpload url='/api/upload'>
  {({ items, overall, cancel }) => (
    <>
      <p>{Math.round(overall)}% overall</p>
      {items.map((item) => (
        <div key={item.id}>
          {item.file.name} — {item.progress.phase} {Math.round(item.progress.overall)}%
          <button onClick={() => cancel(item.id)}>Cancel</button>
        </div>
      ))}
    </>
  )}
</FileUpload>
```

Or skip the components entirely and use `useFileUpload` directly.

## Without React

The transport primitives are exported too:

```ts
import {
  readFileWithProgress,
  uploadWithProgress,
  transferFile
} from 'react-file-upload-progress'

await uploadWithProgress(file, file.name, {
  url: '/api/upload',
  onProgress: (loaded, total) => console.log(loaded / total)
})
```

## Why XHR and not fetch

`fetch` still cannot report upload progress portably. Streaming request bodies
require `duplex: 'half'`, which is Chromium-only and needs HTTP/2.
`XMLHttpRequest.upload.onprogress` works everywhere, so that is what the
transport uses. Download progress via `fetch` is fine — it is uploads that are
the problem.

## Browser support

Reading uses `Blob.stream()` where available (Chrome 76+, Firefox 102+, Safari
14.1+) and falls back to `FileReader` with its `progress` event, which reports
just as accurately.

## Development

```bash
npm install          # installs and builds
npm run verify       # generated-file check, lint, typecheck, tests, build
npm test             # unit tests only
```

Styles are authored in `src/styles.css`. That file is the single source of
truth: `scripts/generate-styles.mjs` turns it into `src/styles.ts` (which is
what gets injected at runtime) and `scripts/copy-css.mjs` copies it to
`dist/index.css` for anyone who prefers a real stylesheet. Both run
automatically as part of `npm run build` and `npm test` — edit the `.css`, never
the generated `.ts`.

Tests drive a fake `XMLHttpRequest` (`src/testUtils.ts`), because jsdom will not
fire `upload.onprogress` without a real network stack — and byte-level progress
is the whole point of the library.

## License

MIT © [codeAesthetic](https://github.com/codeAesthetic)
