import { markWatched, saveGame, watchSavedGames, type SavedGame, type ScoreboardSource } from './saved-games';

const GAME_CARD = 'section.Scoreboard';
const TICKER_CARD = '.HeaderScoreboard .ScoreCell';
const SCOREBOARD_CONTENT = `${GAME_CARD}, .HeaderScoreboard`;
const ACTION = 'button[data-stopspoiling-action]';
const DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});

function scoreboardDate(pathname: string): string {
  const routeDate = pathname.match(/\/date\/(\d{8})(?:\/|$)/)?.[1];
  if (routeDate) return routeDate;
  const parts = DAY.formatToParts();
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('');
}

function gameId(element: Element): string | undefined {
  return /^\d+$/.test(element.id)
    ? element.id
    : element.querySelector('a[href*="/gameId/"]')?.getAttribute('href')?.match(/\/gameId\/(\d+)(?:[/?#]|$)/)?.[1];
}

function matchup(card: Element): { away: string; home: string } | undefined {
  const names = Array.from(card.querySelectorAll('.ScoreboardScoreCell__Item .ScoreCell__TeamName'))
    .map((name) => name.textContent.trim()).filter(Boolean);
  if (new Set(names).size !== 2) return undefined;
  return { away: names[0]!, home: names.find((name) => name !== names[0])! };
}

function renderCard(card: HTMLElement, saved: boolean, pageReady: boolean) {
  card.toggleAttribute('data-stopspoiling-protected', saved);
  if (!pageReady) return;
  const teams = matchup(card);
  const id = gameId(card);
  const container = card.querySelector('.Scoreboard__RowContainer');
  if (!teams || !id || !container) return;

  let button = container.querySelector<HTMLButtonElement>(ACTION);
  if (!button) {
    const controls = card.ownerDocument.createElement('div');
    controls.className = 'stopspoiling-game-controls';
    button = card.ownerDocument.createElement('button');
    button.type = 'button';
    button.setAttribute('data-stopspoiling-action', '');
    controls.append(button);
    container.append(controls);
  }

  const label = saved ? 'Mark watched · reveal score' : 'Save for later';
  if (button.textContent !== label) button.textContent = label;
  button.setAttribute('aria-label', `${label}: ${teams.away} at ${teams.home}`);
}

/** Run the same controls on ESPN and on the packaged example scoreboard. */
export function startScoreboard(doc: Document, source: ScoreboardSource): () => void {
  const view = doc.defaultView!;
  let saved: Set<string> | undefined;
  let storageFailed = false;

  function render() {
    const root = doc.documentElement;
    if (!root) return;
    const onScoreboard = source === 'demo' || /^\/nba\/scoreboard(?:\/|$)/.test(view.location.pathname);
    root.toggleAttribute('data-stopspoiling-scoreboard', onScoreboard);
    root.toggleAttribute('data-stopspoiling-ready', saved !== undefined);
    if (!onScoreboard) return;

    let error = doc.querySelector<HTMLElement>('#stopspoiling-storage-error');
    if (storageFailed && !error && doc.body) {
      error = doc.createElement('p');
      error.id = 'stopspoiling-storage-error';
      error.setAttribute('role', 'alert');
      error.textContent = 'StopSpoiling could not read your watch list. Reload this page to try again.';
      doc.body.prepend(error);
    } else if (!storageFailed) {
      error?.remove();
    }

    if (!saved) return;
    const savedIds = saved;
    for (const card of doc.querySelectorAll<HTMLElement>(GAME_CARD)) {
      const id = gameId(card);
      renderCard(card, id !== undefined && savedIds.has(id), doc.readyState !== 'loading');
    }
    for (const card of doc.querySelectorAll<HTMLElement>(TICKER_CARD)) {
      const id = gameId(card);
      // Some ticker cards are inserted before ESPN adds their link. Keep them covered
      // while unresolved if a saved game might be among them.
      card.toggleAttribute('data-stopspoiling-protected', id ? savedIds.has(id) : savedIds.size > 0);
    }
  }

  async function onClick(event: MouseEvent) {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(ACTION) : null;
    const card = button?.closest(GAME_CARD);
    if (!button || !card || !saved || !doc.documentElement.hasAttribute('data-stopspoiling-scoreboard')) return;
    const id = gameId(card);
    const teams = matchup(card);
    if (!teams || !id || button.disabled) return;

    button.disabled = true;
    try {
      if (saved.has(id)) {
        await markWatched({ id, source });
      } else {
        await saveGame({ id, source, ...teams, date: scoreboardDate(view.location.pathname) });
      }
    } catch {
      button.textContent = 'Could not update · try again';
    } finally {
      button.disabled = false;
    }
  }

  const observer = new MutationObserver((changes) => {
    const relevant = changes.some(({ target, addedNodes }) => {
      const element = target instanceof Element ? target : target.parentElement;
      if (element?.closest(SCOREBOARD_CONTENT) && !element.closest('.stopspoiling-game-controls')) return true;
      return Array.from(addedNodes).some((node) => node instanceof Element
        && (node.matches(SCOREBOARD_CONTENT) || node.querySelector(SCOREBOARD_CONTENT)));
    });
    if (relevant || !doc.documentElement?.hasAttribute('data-stopspoiling-scoreboard')) render();
  });
  observer.observe(doc, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'href', 'id'] });

  doc.addEventListener('click', onClick);
  doc.addEventListener('DOMContentLoaded', render);
  view.addEventListener('popstate', render);
  render();
  const stopWatching = watchSavedGames((games) => {
    saved = new Set(games.filter((game) => game.source === source).map((game) => game.id));
    storageFailed = false;
    render();
  }, () => {
    storageFailed = true;
    render();
  });

  return () => {
    stopWatching();
    observer.disconnect();
    doc.removeEventListener('click', onClick);
    doc.removeEventListener('DOMContentLoaded', render);
    view.removeEventListener('popstate', render);
    doc.documentElement.removeAttribute('data-stopspoiling-scoreboard');
    doc.documentElement.removeAttribute('data-stopspoiling-ready');
  };
}
