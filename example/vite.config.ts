import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/**
 * A deliberately slow upload endpoint, run inside the dev server.
 *
 * A progress bar is not much of a demo against localhost, where a 10MB file
 * lands instantly. This reads the request body in small sips, and TCP
 * backpressure paces the browser's upload to match — so the bar moves at a
 * speed you can actually watch. It also means the example needs no second
 * process and no dependencies.
 *
 * `/api/upload-fail` exists to demo the error and retry states.
 */
function mockUploadServer(): Plugin {
  const CHUNK_DELAY_MS = 35

  return {
    name: 'mock-upload-server',
    configureServer(server) {
      server.middlewares.use('/api/upload', (req, res) => {
        if (req.method !== 'POST' && req.method !== 'PUT') {
          res.statusCode = 405
          res.end()
          return
        }

        const shouldFail = (req.url ?? '').includes('fail')
        let received = 0

        req.on('data', (chunk: Buffer) => {
          received += chunk.length
          req.pause()
          setTimeout(() => req.resume(), CHUNK_DELAY_MS)
        })

        req.on('end', () => {
          if (shouldFail) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'Storage backend unavailable' }))
            return
          }
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: true, bytes: received }))
        })
      })
    }
  }
}

export default defineConfig({
  plugins: [react(), mockUploadServer()],
  // relative asset paths, so `npm run deploy` works from a gh-pages subpath
  base: './',
  resolve: {
    // The library is linked via `file:..` and lists react as a peer dependency.
    // Without deduping, Vite can pull a second React through the link and hooks
    // blow up at runtime.
    dedupe: ['react', 'react-dom']
  },
  optimizeDeps: {
    // Always read the freshly built dist/ rather than a prebundled copy.
    exclude: ['react-file-upload-progress']
  }
})
