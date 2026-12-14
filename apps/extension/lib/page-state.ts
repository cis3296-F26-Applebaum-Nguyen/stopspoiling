import type { BoardGame } from './scoreboard';
import { isPaused, type Settings } from '@stopspoiling/shared';

// Page-side pause state for the ESPN content script (#29, REQ-5.1).
// The content script marks <html> so CSS and #33's blur code can switch off
// without a reload. Nothing here reads or sends page content.

export const PAUSED_ATTRIBUTE = 'data-stopspoiling-paused';

/** Sets or clears data-stopspoiling-paused on <html>. Returns whether the page is paused. */
export function applyPauseState(
  settings: Pick<Settings, 'pausedGlobally' | 'pausedSites'>,
  hostname: string,
  doc: Document = document,
): boolean {
  const paused = isPaused(settings, hostname);
  if (paused) doc.documentElement.setAttribute(PAUSED_ATTRIBUTE, 'true');
  else doc.documentElement.removeAttribute(PAUSED_ATTRIBUTE);
  return paused;
}

// ---- popup → content script: "which site is this tab?" ----
// The popup can't read the tab's URL without the "tabs" or "activeTab" permission,
// which check:extension doesn't allow. The content script only runs on ESPN, so it
// answers with its own hostname. No answer means "not an ESPN page".

export const SITE_MESSAGE = { type: 'stopspoiling:get-site' } as const;

export interface SiteInfo {
  hostname: string;
  scoreboard?: BoardGame[];
  landingPage?: boolean;
  ready?: boolean;
  practice?: boolean;
}

export function isSiteMessage(message: unknown): boolean {
  return (
    typeof message === 'object' && message !== null && (message as { type?: unknown }).type === SITE_MESSAGE.type
  );
}
