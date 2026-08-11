// Emits dist/index.css from the same src/styles.css that gets inlined into the
// JS bundle, so there is exactly one source of truth for the styles.
//
// The stylesheet injects itself at runtime, so importing this file is optional.
// It is published anyway because SSR users may prefer a real stylesheet over
// runtime injection, and because a strict CSP can forbid injected <style> tags.
// Loading it alongside the injected copy is harmless — identical rules.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

mkdirSync(join(root, 'dist'), { recursive: true })
copyFileSync(join(root, 'src', 'styles.css'), join(root, 'dist', 'index.css'))

console.log('copy-css: wrote dist/index.css')
