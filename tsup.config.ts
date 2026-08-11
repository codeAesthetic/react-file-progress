import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.tsx'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  // Sourcemaps were the largest single item in the published tarball for a
  // library this small. Flip back to true if you need to debug the shipped bundle.
  sourcemap: false,
  target: 'es2018',
  external: ['react', 'react-dom']
})
