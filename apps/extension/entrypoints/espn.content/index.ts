import { getSettings, watchSettings } from '@/lib/extension-storage';
import { applyPauseState, isSiteMessage, type SiteInfo } from '@/lib/page-state';
import { installReveal, prepareBlurred, PROVISIONAL_BLUR_CSS } from '@/lib/reveal';

/**
 * ESPN content script. Runs at document_start on every espn.com page.
 *
 * - Marks the page so you can confirm it ran (<html data-stopspoiling="loaded">).
 * - #29: follows Pause settings without a reload (data-stopspoiling-paused on <html>).
 * - #29: click-to-reveal on elements #33 marks with data-ss-blurred (provisional hook).
 * - Answers the popup's "which site is this?" so it can offer "Pause on this site".
 * Blurring itself is #33.
 */
export const LOADED_ATTRIBUTE = 'data-stopspoiling';

export function markPageLoaded(doc: Document = document): void {
  doc.documentElement.setAttribute(LOADED_ATTRIBUTE, 'loaded');
}

function addProvisionalStyle(doc: Document): void {
  const style = doc.createElement('style');
  style.dataset.stopspoiling = 'provisional-blur';
  style.textContent = PROVISIONAL_BLUR_CSS;
  (doc.head ?? doc.documentElement).append(style);
}

/** Keeps blurred elements keyboard-reachable as ESPN adds content. */
function watchForBlurred(doc: Document): void {
  prepareBlurred(doc);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) prepareBlurred(node.parentNode ?? node);
      }
      if (record.type === 'attributes' && record.target instanceof Element) {
        prepareBlurred(record.target.parentNode ?? record.target);
      }
    }
  }).observe(doc.documentElement, { childList: true, subtree: true, attributeFilter: ['data-ss-blurred'] });
}

export default defineContentScript({
  matches: ['*://*.espn.com/*'],
  runAt: 'document_start',

  main() {
    markPageLoaded();
    const hostname = location.hostname;

    void getSettings().then((settings) => applyPauseState(settings, hostname));
    watchSettings((settings) => applyPauseState(settings, hostname));

    addProvisionalStyle(document);
    installReveal(document);
    watchForBlurred(document);

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isSiteMessage(message)) return undefined;
      sendResponse({ hostname } satisfies SiteInfo);
      return undefined;
    });
  },
});
