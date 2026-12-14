// Score flash prevention (#36).
//
// The content script runs at document_start, before storage has loaded, so a
// score could paint before we know whether to blur it. This CSS hides every
// ESPN score element (quarter scores and the winner arrow included, #60) until
// a scan with loaded state has checked it. On the homepage strip, team rows
// also lose the CSS winner arrow and the loser's gray until checked (#62).
// Unprotected scores show as soon as they are checked; protected ones are
// blurred instead. Paused pages show everything.

import {
  ESPN_FEATURED_RECORD_SELECTOR,
  ESPN_LINE_SCORE_SELECTOR,
  ESPN_RESULT_HINT_SELECTOR,
  ESPN_SCORE_SELECTOR,
  ESPN_WINNER_ICON_SELECTOR,
} from '@/lib/sites/espn';
import { NEUTRAL_COLOR, REVEALED_ATTRIBUTE } from '@/lib/reveal';

const SCOREBOARD_EXTRAS = [
  '.ScoreboardScoreCell__RecordContainer',
  '.Scoreboard__Callouts',
  '.Scoreboard__Column--2',
  '.Scoreboard__Column--3',
].map((selector) => `.Scoreboard ${selector}`).join(', ');

export const CHECKED_ATTRIBUTE = 'data-ss-checked';

/** Final scores, quarter scores and winner arrows: everything that can give a result away. */
const HIDE_UNTIL_CHECKED_SELECTOR =
  `${ESPN_SCORE_SELECTOR}, ${ESPN_LINE_SCORE_SELECTOR}, ${ESPN_WINNER_ICON_SELECTOR}, ${SCOREBOARD_EXTRAS}, ${ESPN_FEATURED_RECORD_SELECTOR}`;

/** Adds the "not paused, not checked yet, not revealed" conditions to each selector. */
function unchecked(selectorList: string, suffix = ''): string {
  return selectorList
    .split(',')
    .map((selector) =>
      `html:not([data-stopspoiling-paused]) ${selector.trim()}` +
      `:not([${CHECKED_ATTRIBUTE}]):not([${REVEALED_ATTRIBUTE}])${suffix}`)
    .join(', ');
}

/**
 * Matches score elements that are still waiting to be checked. A plain list,
 * not :is(), since the homepage selectors have a descendant part (#62).
 */
export const UNCHECKED_SCORE_SELECTOR = unchecked(HIDE_UNTIL_CHECKED_SELECTOR);

/** Homepage team rows still waiting to be checked. They stay visible. */
export const UNCHECKED_HINT_SELECTOR = unchecked(ESPN_RESULT_HINT_SELECTOR);

export const EARLY_HIDE_CSS = `
${UNCHECKED_SCORE_SELECTOR} {
  visibility: hidden !important;
}
${unchecked(ESPN_RESULT_HINT_SELECTOR, '::after')},
${unchecked(ESPN_RESULT_HINT_SELECTOR, ' .icon-font-after::after')} {
  visibility: hidden !important;
}
${unchecked(ESPN_RESULT_HINT_SELECTOR, ' *')} {
  color: ${NEUTRAL_COLOR} !important;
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
  const checked = `${HIDE_UNTIL_CHECKED_SELECTOR}, ${ESPN_RESULT_HINT_SELECTOR}`;
  for (const score of root.querySelectorAll(checked)) {
    if (!score.hasAttribute(CHECKED_ATTRIBUTE)) {
      score.setAttribute(CHECKED_ATTRIBUTE, '');
    }
  }
}
