import '@/assets/scoreboard.css';
import { boardGames, isNbaScoreboard, renderBoardControls } from '@/lib/scoreboard';
import { getNextProtectionChange } from '@stopspoiling/engine';

import {
  DEFAULT_SETTINGS,
  isSitePaused,
  type Schedule,
  type Settings,
} from '@stopspoiling/shared';
import {
  getCachedSchedule,
  getSettings,
  readBoard,
  watchBoard,
  type BoardState,
  type BoardAction,
  scheduleItem,
  watchSettings,
} from '@/lib/extension-storage';
import { applyPauseState, isSiteMessage, type SiteInfo } from '@/lib/page-state';
import {
  applyEspnProtection,
  isEspnLandingPage,
  observeEspnChanges,
} from '@/lib/sites/espn';
import {
  addEarlyHideStyle,
  markScoresChecked,
} from '@/lib/early-hide';
import {
  installReveal,
  prepareBlurred,
  PROVISIONAL_BLUR_CSS,
} from '@/lib/reveal';

export const LOADED_ATTRIBUTE = 'data-stopspoiling';

interface CurrentState {
  schedule: Schedule | null;
  settings: Settings;
  board: BoardState;
}

let currentState: CurrentState = {
  schedule: null,
  settings: { ...DEFAULT_SETTINGS },
  board: { hideAll: true, saved: [], watched: [] },
};

// Scores stay hidden by the early-hide CSS until state has loaded.
let stateLoaded = false;
let boundaryTimer: ReturnType<typeof setTimeout> | null = null;
let scanQueued = false;

export function markPageLoaded(doc: Document = document): void {
  doc.documentElement.setAttribute(LOADED_ATTRIBUTE, 'loaded');
}

function addProvisionalStyle(doc: Document): void {
  if (doc.querySelector('style[data-stopspoiling="provisional-blur"]')) {
    return;
  }

  const style = doc.createElement('style');
  style.dataset.stopspoiling = 'provisional-blur';
  style.textContent = PROVISIONAL_BLUR_CSS;
  (doc.head ?? doc.documentElement).append(style);
}

function applyProtection(doc: Document = document): void {
  const onBoard = isNbaScoreboard(location.pathname);
  doc.documentElement.toggleAttribute('data-ss-hide-sidebar',
    onBoard && currentState.board.hideAll && !doc.documentElement.hasAttribute('data-stopspoiling-paused'));
  if (!stateLoaded) return;
  applyEspnProtection(doc, {
    ...currentState,
    watchedGameIds: currentState.board.watched,
    hideAllOnBoard: onBoard && currentState.board.hideAll,
    hideAllOnLandingPage: isEspnLandingPage(location.pathname) && currentState.board.hideAll,
    saved: currentState.board.saved,
    hostname: location.hostname,
    now: new Date(),
  });

  prepareBlurred(doc);
  markScoresChecked(doc);
  renderBoardControls(doc, onBoard ? boardGames(doc, 'espn', currentState.schedule) : new Map(),
    currentState.board, async (change: BoardAction) => {
      if (!await browser.runtime.sendMessage({ type: 'stopspoiling:board', change })) {
        throw new Error('Could not update the scoreboard');
      }
    }, () => queueProtectionScan(doc));
  scheduleBoundaryUpdate(doc);
}

function queueProtectionScan(doc: Document = document): void {
  if (scanQueued) return;
  scanQueued = true;

  queueMicrotask(() => {
    scanQueued = false;
    applyProtection(doc);
  });
}

/**
 * Watches only page content changes. It does not observe our blur attributes,
 * preventing loops caused by StopSpoiling's own styling.
 */
function watchEspnContent(doc: Document): () => void {
  return observeEspnChanges(doc.documentElement, () => {
    queueProtectionScan(doc);
  });
}

/** Keeps blurred elements keyboard-accessible for temporary reveal. */
function watchForBlurred(doc: Document): () => void {
  prepareBlurred(doc);

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.target instanceof Element) {
        prepareBlurred(record.target.parentNode ?? record.target);
      }
    }
  });

  observer.observe(doc.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-ss-blurred'],
  });

  return () => observer.disconnect();
}

/**
 * Rechecks the open page when a protected game starts or its protection
 * window expires.
 */
function scheduleBoundaryUpdate(doc: Document): void {
  if (boundaryTimer !== null) {
    clearTimeout(boundaryTimer);
    boundaryTimer = null;
  }

  const nowMs = Date.now();
  const pausedForSite = isSitePaused(
    currentState.settings,
    location.hostname,
  );

  const changes = currentState.schedule?.games
    .filter(
      (game) =>
        game.status === 'scheduled' && game.startTimeUtc !== null,
    )
    .map((game) => {
      const hasSelectedTeam =
        currentState.settings.favoriteTeamIds.includes(game.homeTeamId) ||
        currentState.settings.favoriteTeamIds.includes(game.awayTeamId);

      return getNextProtectionChange(
        Date.parse(game.startTimeUtc!),
        nowMs,
        {
          watched: currentState.board.watched.includes(game.id),
          hasSelectedTeam,
          pausedGlobally: currentState.settings.pausedGlobally,
          pausedForSite,
          windowHours: currentState.settings.spoilerWindowHours,
        },
      );
    })
    .filter(
      (change): change is number =>
        change !== null && change > nowMs,
    ) ?? [];

  if (changes.length === 0) return;

  const nextChange = Math.min(...changes);
  const maximumDelay = 2_147_483_647;
  const delay = Math.min(
    Math.max(nextChange - nowMs + 25, 0),
    maximumDelay,
  );

  boundaryTimer = setTimeout(() => {
    applyProtection(doc);
  }, delay);
}

async function loadState(doc: Document): Promise<void> {
  try {
    const [schedule, settings, board] = await Promise.all([
      getCachedSchedule(),
      getSettings(),
      readBoard('espn'),
    ]);

    currentState = {
      schedule,
      settings,
      board,
    };

    applyPauseState(settings, location.hostname);
  } catch (error) {
    // Without state nothing can be matched, so scores are shown rather than
    // hidden forever.
    console.error('StopSpoiling could not load its state', error);
  }

  stateLoaded = true;
  applyProtection(doc);
}

export default defineContentScript({
  matches: ['*://*.espn.com/*'],
  runAt: 'document_start',

  main() {
    // Avoid installing observers and handlers twice.
    if (
      document.documentElement.getAttribute(LOADED_ATTRIBUTE) === 'loaded'
    ) {
      return;
    }

    markPageLoaded();
    addEarlyHideStyle(document);
    addProvisionalStyle(document);
    installReveal(document, { onReveal: () => queueProtectionScan(document) });
    watchForBlurred(document);
    watchEspnContent(document);

    void loadState(document);

    watchSettings((settings) => {
      currentState.settings = settings;
      applyPauseState(settings, location.hostname);
      applyProtection(document);
    });

    scheduleItem.watch(() => {
      void getCachedSchedule().then((schedule) => {
        currentState.schedule = schedule;
        applyProtection(document);
      });
    });

    watchBoard('espn', (board) => {
      currentState.board = board;
      queueProtectionScan(document);
    }, () => {});

    browser.runtime.onMessage.addListener(
      (message, _sender, sendResponse) => {
        if (!isSiteMessage(message)) return undefined;

        sendResponse({
          hostname: location.hostname,
          landingPage: isEspnLandingPage(location.pathname),
          scoreboard: isNbaScoreboard(location.pathname)
            ? [...boardGames(document, 'espn', currentState.schedule).values()] : undefined,
          ready: stateLoaded,
        } satisfies SiteInfo);

        return undefined;
      },
    );
  },
});
