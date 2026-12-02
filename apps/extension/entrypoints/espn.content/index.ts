/**
 * ESPN content script. Runs at document_start on every espn.com page.
 *
 * Shell only for now: it marks the page so you can confirm it ran
 * (in DevTools, <html data-stopspoiling="loaded">). Blurring comes later.
 */
export const LOADED_ATTRIBUTE = 'data-stopspoiling';

export function markPageLoaded(doc: Document = document): void {
  doc.documentElement.setAttribute(LOADED_ATTRIBUTE, 'loaded');
}

export default defineContentScript({
  matches: ['*://*.espn.com/*'],
  runAt: 'document_start',

  main() {
    markPageLoaded();
  },
});
