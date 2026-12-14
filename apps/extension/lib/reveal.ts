// Temporary reveal (#29, REQ-4.1, REQ-4.2).
//
// PROVISIONAL CONTRACT, not agreed with Davit (#33) yet:
//   - #33 marks each hidden score element with  data-ss-blurred
//   - a revealed element gets                    data-ss-revealed  (and loses data-ss-blurred)
//   - #33 must not re-blur an element that has   data-ss-revealed
// Reveals live only in the page: nothing is saved, the game is not marked
// watched, other tabs stay blurred, and a reload blurs it again.

export const BLURRED_ATTRIBUTE = 'data-ss-blurred';
export const REVEALED_ATTRIBUTE = 'data-ss-revealed';
/** Hides a non-score hint about the result, such as ESPN's winner arrow (#60). */
export const HIDDEN_ATTRIBUTE = 'data-ss-hidden';
/**
 * Removes result hints that ESPN draws with CSS (#62): a ::after winner arrow
 * and the loser's grayed-out text. The element itself stays visible.
 */
export const NEUTRAL_ATTRIBUTE = 'data-ss-neutral';
/** ESPN's normal text color, given to both teams so the loser doesn't stand out. */
export const NEUTRAL_COLOR = '#1d1e1f';
const BLURRED_SELECTOR = `[${BLURRED_ATTRIBUTE}]`;

export const REVEAL_QUESTION = 'Reveal this score? It may spoil the game.';

/**
 * Placeholder blur so pause and reveal can be seen on fixture pages.
 * #33 owns the real styling. Paused pages show everything.
 */
export const PROVISIONAL_BLUR_CSS = `
html:not([data-stopspoiling-paused]) [${BLURRED_ATTRIBUTE}] {
  filter: blur(8px);
  cursor: pointer;
  /* ESPN grays out the loser's scores, which would show through the blur. */
  color: #6c6d6f !important;
}
html:not([data-stopspoiling-paused]) [${HIDDEN_ATTRIBUTE}] {
  visibility: hidden !important;
}
html:not([data-stopspoiling-paused]) [${NEUTRAL_ATTRIBUTE}]::after,
html:not([data-stopspoiling-paused]) [${NEUTRAL_ATTRIBUTE}] .icon-font-after::after {
  visibility: hidden !important;
}
html:not([data-stopspoiling-paused]) [${NEUTRAL_ATTRIBUTE}] * {
  color: ${NEUTRAL_COLOR} !important;
}
html:not([data-stopspoiling-paused]) [${BLURRED_ATTRIBUTE}]:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
`;

/** Makes blurred elements reachable and named for keyboard and screen-reader users. */
export function prepareBlurred(root: ParentNode = document): void {
  for (const element of root.querySelectorAll<HTMLElement>(BLURRED_SELECTOR)) {
    if (!element.hasAttribute('tabindex')) element.tabIndex = 0;
    element.setAttribute('role', 'button');
    element.setAttribute('aria-label', 'Hidden score. Press Enter to reveal.');
  }
}

/** Reveals one element. Only that element changes. */
export function revealElement(element: Element): void {
  element.removeAttribute(BLURRED_ATTRIBUTE);
  element.removeAttribute(HIDDEN_ATTRIBUTE);
  element.removeAttribute(NEUTRAL_ATTRIBUTE);
  element.setAttribute(REVEALED_ATTRIBUTE, '');
  if (element.getAttribute('role') === 'button') element.removeAttribute('tabindex');
  element.removeAttribute('role');
  element.removeAttribute('aria-label');
}

/**
 * Reveals a score and every other blurred score of the same game on this page
 * (both final scores and the quarter scores, #60), so one confirm is enough.
 * The game's winner arrow (and the homepage strip's colors, #62) come back too.
 * An element without a game ID is revealed on its own.
 */
export function revealGame(element: Element, root: ParentNode = document): void {
  const gameId = element.getAttribute('data-ss-game-id');
  revealElement(element);
  if (!gameId) return;

  const gameParts = `${BLURRED_SELECTOR}, [${HIDDEN_ATTRIBUTE}], [${NEUTRAL_ATTRIBUTE}]`;
  for (const other of root.querySelectorAll(gameParts)) {
    if (other.getAttribute('data-ss-game-id') === gameId) revealElement(other);
  }
}

export interface RevealOptions {
  onReveal?: () => void;
  /** Asks the user. Defaults to window.confirm. Return false to cancel. */
  confirm?: (question: string) => boolean | Promise<boolean>;
  /** True while protection is paused: clicks then pass through untouched. */
  isPaused?: () => boolean;
}

/**
 * Click (or Enter / Space) on a blurred score asks before revealing it.
 * Uses one listener on the document, so elements #33 blurs later are covered too.
 * Returns a function that removes the listeners.
 */
export function installReveal(doc: Document = document, options: RevealOptions = {}): () => void {
  const ask = options.confirm ?? ((question: string) => doc.defaultView?.confirm(question) ?? false);
  const paused = options.isPaused ?? (() => doc.documentElement.hasAttribute('data-stopspoiling-paused'));

  async function handle(event: Event, target: EventTarget | null) {
    if (paused()) return;
    const element = target instanceof Element ? target.closest(BLURRED_SELECTOR) : null;
    if (!element) return;
    // Stop ESPN's own link or handler under the score from running.
    event.preventDefault();
    event.stopPropagation();
    if (await ask(REVEAL_QUESTION)) {
      revealGame(element, doc);
      options.onReveal?.();
    }
  }

  const onClick = (event: MouseEvent) => void handle(event, event.target);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') void handle(event, event.target);
  };

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('keydown', onKeyDown, true);
  return () => {
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('keydown', onKeyDown, true);
  };
}
