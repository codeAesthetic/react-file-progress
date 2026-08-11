import * as React from 'react'

import { injectStyles } from '../injectStyles'

/**
 * Styles are injected during the insertion phase, so they land before React
 * commits any layout that depends on them.
 *
 * `useInsertionEffect` only exists from React 18, hence the fallbacks. The
 * branch chooses which hook to call but always calls exactly one, keeping the
 * hook count identical between a server render and client hydration — the usual
 * isomorphic-layout-effect pattern.
 */
const useIsomorphicInsertionEffect =
  typeof document !== 'undefined'
    ? React.useInsertionEffect || React.useLayoutEffect
    : React.useEffect

/** Called by every component that can be rendered on its own. */
export function useStyles(): void {
  useIsomorphicInsertionEffect(() => {
    injectStyles()
  }, [])
}
