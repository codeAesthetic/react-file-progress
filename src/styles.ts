/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 * Edit src/styles.css and run `npm run styles` (or any build/test) to refresh.
 */
export const styles = `/*
 * Single source of truth for the library's styles — edit this file, never
 * src/styles.ts.
 *
 * It feeds the build two ways:
 *   1. scripts/generate-styles.mjs turns it into src/styles.ts, which
 *      src/injectStyles.ts injects at runtime — this is why consumers need no
 *      CSS import;
 *   2. scripts/copy-css.mjs copies it verbatim to dist/index.css, for SSR setups
 *      and content security policies that forbid injected <style> tags.
 *
 * Class names are hand-namespaced with \`rfu-\` because they ship literally and
 * must not collide with host apps.
 *
 * Colors and sizes are driven by custom properties. Components set these inline
 * when the matching prop is supplied; otherwise the defaults below apply.
 * Consumers can override them from their own stylesheet without touching props.
 */

.rfu-root,
.rfu-progress {
  --rfu-bar-color: #3b82f6;
  --rfu-bar-color-loading: #a78bfa;
  --rfu-bar-track: rgba(0, 0, 0, 0.09);
  --rfu-bar-height: 6px;
  --rfu-bar-width: 100%;
  --rfu-bar-radius: 999px;
  --rfu-success: #22c55e;
  --rfu-danger: #ef4444;
  --rfu-surface: #fff;
  --rfu-border: rgba(0, 0, 0, 0.14);
  --rfu-text: #111;
  --rfu-muted: #6b7280;
  --rfu-radius: 12px;
  --rfu-accent-soft: rgba(59, 130, 246, 0.08);
}

.rfu-root *,
.rfu-progress * {
  box-sizing: border-box;
}

.rfu-surface {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--rfu-surface);
  border: 1px solid var(--rfu-border);
  border-radius: var(--rfu-radius);
  color: var(--rfu-text);
  font-family: inherit;
}

/*
 * The real input stays in the DOM rather than \`display: none\`, so form
 * associations and testing-library's upload helpers keep working. It is the
 * drop zone button that is visible.
 */
.rfu-input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.rfu-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  min-height: 104px;
  padding: 20px;
  font: inherit;
  color: var(--rfu-text);
  text-align: center;
  background: transparent;
  border: 1.5px dashed var(--rfu-border);
  border-radius: var(--rfu-radius);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

@media (hover: hover) {
  .rfu-dropzone:hover:not(:disabled) {
    border-color: var(--rfu-bar-color);
    background: var(--rfu-accent-soft);
  }
}

.rfu-dropzone:focus-visible {
  outline: 2px solid var(--rfu-bar-color);
  outline-offset: 2px;
}

.rfu-dragging .rfu-dropzone {
  border-color: var(--rfu-bar-color);
  background: var(--rfu-accent-soft);
}

.rfu-dropzone:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.rfu-dropzone-label {
  font-size: 14px;
  font-weight: 500;
}

.rfu-dropzone-hint {
  font-size: 12px;
  color: var(--rfu-muted);
}

.rfu-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rfu-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rfu-item-head {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
}

.rfu-item-name {
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rfu-item-actions {
  display: flex;
  flex: none;
  gap: 4px;
  align-items: center;
}

.rfu-btn {
  padding: 4px 10px;
  font: inherit;
  font-size: 12px;
  color: var(--rfu-text);
  background: transparent;
  border: 1px solid var(--rfu-border);
  border-radius: 7px;
  cursor: pointer;
}

@media (hover: hover) {
  .rfu-btn:hover {
    border-color: var(--rfu-bar-color);
    background: var(--rfu-accent-soft);
  }
}

.rfu-icon-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  font-size: 13px;
  line-height: 1;
  color: var(--rfu-muted);
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

@media (hover: hover) {
  .rfu-icon-btn:hover {
    color: var(--rfu-text);
    background: rgba(0, 0, 0, 0.07);
  }
}

.rfu-btn:focus-visible,
.rfu-icon-btn:focus-visible {
  outline: 2px solid var(--rfu-bar-color);
  outline-offset: 1px;
}

.rfu-item-status {
  font-size: 12px;
  color: var(--rfu-muted);
  font-variant-numeric: tabular-nums;
}

.rfu-item[data-status='error'] .rfu-item-status {
  color: var(--rfu-danger);
}

/* ---- progress bar ---- */

.rfu-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  width: var(--rfu-bar-width);
}

.rfu-progress-track {
  position: relative;
  flex: 1;
  height: var(--rfu-bar-height);
  overflow: hidden;
  background: var(--rfu-bar-track);
  border-radius: var(--rfu-bar-radius);
}

.rfu-progress-fill {
  width: 0;
  height: 100%;
  background: var(--rfu-bar-color);
  border-radius: inherit;
  /*
   * Progress is throttled to ~10 updates a second, which reads as stepping
   * without a transition to smooth the gaps between ticks.
   */
  transition: width 0.15s linear, background-color 0.2s ease;
}

/* Loading into the browser and uploading to a server are different operations,
 * and a single color makes them indistinguishable. */
.rfu-progress[data-status='loading'] .rfu-progress-fill {
  background: var(--rfu-bar-color-loading);
}

.rfu-progress[data-status='uploaded'] .rfu-progress-fill {
  background: var(--rfu-success);
}

.rfu-progress[data-status='error'] .rfu-progress-fill {
  background: var(--rfu-danger);
}

.rfu-progress[data-indeterminate='true'] .rfu-progress-fill {
  width: 40%;
  animation: rfu-slide 1.1s ease-in-out infinite;
}

@keyframes rfu-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(250%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rfu-progress-fill {
    transition: none;
  }
  .rfu-progress[data-indeterminate='true'] .rfu-progress-fill {
    width: 100%;
    animation: none;
    opacity: 0.6;
  }
}

.rfu-progress-label {
  flex: none;
  min-width: 34px;
  font-size: 12px;
  color: var(--rfu-muted);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
`

export default styles
