// Score flash prevention (#36).
//
// The content script runs at document_start, before storage has loaded, so a
// score could paint before we know whether to blur it. This CSS hides every
// ESPN score element until a scan with loaded state has checked it.
// Unprotected scores show as soon as they are checked; protected ones are
// blurred instead. Paused pages show everything.

import { ESPN_SCORE_SELECTOR } from '@/lib/sites/espn';
import { REVEALED_ATTRIBUTE } from '@/lib/reveal';

export const CHECKED_ATTRIBUTE = 'data-ss-checked';

/** Matches score elements that are still waiting to be checked. */
export const UNCHECKED_SCORE_SELECTOR =
  `html:not([data-stopspoiling-paused]) :is(${ESPN_SCORE_SELECTOR})` +
  `:not([${CHECKED_ATTRIBUTE}]):not([${REVEALED_ATTRIBUTE}])`;

export const EARLY_HIDE_CSS = `
${UNCHECKED_SCORE_SELECTOR} {
  visibility: hidden !important;
}
`;

/** Adds the hiding CSS. Safe to call before <head> exists. */
export function addEarlyHideStyle(doc: Document = document): void {
  if (doc.querySelector('style[data-stopspoiling="early-hide"]')) return;

  const style = doc.createElement('style');
  style.dataset.stopspoiling = 'early-hide';
  style.textContent = EARLY_HIDE_CSS;
  (doc.head ?? doc.documentElement).append(style);
}

/**
 * Marks every current score element as checked. Call only after a protection
 * scan that used loaded state, so nothing shows before it was evaluated.
 */
export function markScoresChecked(root: ParentNode = document): void {
  for (const score of root.querySelectorAll<HTMLElement>(ESPN_SCORE_SELECTOR)) {
    if (!score.hasAttribute(CHECKED_ATTRIBUTE)) {
      score.setAttribute(CHECKED_ATTRIBUTE, '');
    }
  }
}
