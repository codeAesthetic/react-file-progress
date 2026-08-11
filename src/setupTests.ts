import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// vitest runs with `globals: false`, so testing-library cannot register its own
// auto-cleanup hook. Without this, every rendered tree stays in the document and
// queries start matching elements left behind by earlier tests.
afterEach(cleanup)
