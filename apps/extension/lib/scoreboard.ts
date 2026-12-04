import {
  hideGame, READ_SCOREBOARD, revealGame, saveGame, setHideUnviewed, watchList,
  type GameChoice, type ScoreboardGame, type ScoreboardSnapshot, type ScoreboardSource,
} from './saved-games';
import { favoriteTeamIdsItem } from './storage';
import { teamIdFromName } from './teams';

const GAME_CARD = 'section.Scoreboard';
const TICKER_CARD = '.HeaderScoreboard .ScoreCell';
const SCOREBOARD_CONTENT = `${GAME_CARD}, .HeaderScoreboard`;
const ACTION = 'button[data-stopspoiling-action]';
const CONTROLS = '.stopspoiling-game-controls';
const TOOLBAR = '.stopspoiling-scoreboard-toolbar';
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
  const away = card.querySelector('.ScoreboardScoreCell__Item--away .ScoreCell__TeamName')?.textContent.trim();
  const home = card.querySelector('.ScoreboardScoreCell__Item--home .ScoreCell__TeamName')?.textContent.trim();
  if (away && home && away !== home) return { away, home };
  const names = Array.from(card.querySelectorAll('.ScoreboardScoreCell__Item .ScoreCell__TeamName'))
    .map((name) => name.textContent.trim()).filter(Boolean);
  if (new Set(names).size !== 2) return undefined;
  return { away: names[0]!, home: names.find((name) => name !== names[0])! };
}

function renderCard(card: HTMLElement, status: GameChoice['status'] | undefined, autoHide: boolean, pageReady: boolean) {
  const upcoming = card.querySelector('.ScoreboardScoreCell--pre') !== null;
  const covered = !upcoming && (status === 'saved' || (autoHide && !status));
  card.toggleAttribute('data-stopspoiling-protected', covered);
  card.toggleAttribute('data-stopspoiling-saved', status === 'saved');
  if (!pageReady) return;
  const teams = matchup(card);
  const container = card.querySelector('.Scoreboard__RowContainer');
  if (!teams || !gameId(card) || !container) return;

  let controls = container.querySelector<HTMLElement>(CONTROLS);
  if (!controls) {
    controls = card.ownerDocument.createElement('div');
    controls.className = 'stopspoiling-game-controls';
    controls.innerHTML = `
      <span class="stopspoiling-game-state"></span>
      <div class="stopspoiling-game-actions">
        <button type="button" data-stopspoiling-action="reveal"></button>
        <button type="button" data-stopspoiling-action="save">Save for later</button>
        <button type="button" data-stopspoiling-action="hide">Hide again</button>
      </div>`;
    container.append(controls);
  }

  const detail = controls.querySelector('.stopspoiling-game-state')!;
  const message = upcoming ? (status === 'saved' ? 'Saved for later' : 'Upcoming')
    : status === 'saved' ? 'Saved · score hidden' : covered ? 'Score hidden' : 'Score visible';
  if (detail.textContent !== message) detail.textContent = message;
  const [reveal, save, hide] = controls.querySelectorAll<HTMLButtonElement>(ACTION);
  const label = status === 'saved' ? 'Mark watched' : 'Reveal score';
  if (reveal!.textContent !== label) reveal!.textContent = label;
  reveal!.hidden = !covered;
  save!.hidden = status === 'saved';
  hide!.hidden = !(upcoming ? status === 'saved' : status === 'revealed' && autoHide);
  const hideLabel = upcoming ? 'Remove from saved' : 'Hide again';
  if (hide!.textContent !== hideLabel) hide!.textContent = hideLabel;
  for (const button of [reveal!, save!, hide!]) {
    button.setAttribute('aria-label', `${button.textContent}: ${teams.away} at ${teams.home}`);
  }
}

function renderToolbar(doc: Document, first: HTMLElement | null, hideUnviewed: boolean) {
  let toolbar = doc.querySelector<HTMLElement>(TOOLBAR);
  if (!toolbar) {
    const container = doc.querySelector('[data-stopspoiling-toolbar-anchor]') ?? first?.closest('.gameModules');
    if (!container) return;
    toolbar = doc.createElement('div');
    toolbar.className = 'stopspoiling-scoreboard-toolbar';
    toolbar.innerHTML = `
      <div><strong>Hide all unviewed scores</strong><p>Followed teams and saved games stay protected.</p></div>
      <button type="button" role="switch" aria-label="Hide all unviewed scores" data-stopspoiling-action="mode"></button>`;
    container.before(toolbar);
  }
  toolbar.querySelector('button')!.setAttribute('aria-checked', String(hideUnviewed));
}

/** Run the same controls on ESPN and on the packaged example scoreboard. */
export function startScoreboard(doc: Document, source: ScoreboardSource): () => void {
  const view = doc.defaultView!;
  let choices: Map<string, GameChoice['status']> | undefined;
  let favorites: Set<string> | undefined;
  let hideUnviewed = true;
  let watchListFailed = false;
  let favoritesFailed = false;

  function render() {
    const root = doc.documentElement;
    if (!root) return;
    const onScoreboard = source === 'demo' || /^\/nba\/scoreboard(?:\/|$)/.test(view.location.pathname);
    root.toggleAttribute('data-stopspoiling-scoreboard', onScoreboard);
    if (!onScoreboard) return;

    let error = doc.querySelector<HTMLElement>('#stopspoiling-storage-error');
    const storageFailed = watchListFailed || favoritesFailed;
    if (storageFailed && !error && doc.body) {
      error = doc.createElement('p');
      error.id = 'stopspoiling-storage-error';
      error.setAttribute('role', 'alert');
      error.textContent = 'StopSpoiling could not read your watch list. Reload this page to try again.';
      doc.body.prepend(error);
    } else if (!storageFailed) {
      error?.remove();
    }

    if (!choices || !favorites) return;
    const followed = favorites;
    const follows = (name: string) => followed.has(teamIdFromName(name) ?? '');
    const pageReady = doc.readyState !== 'loading';
    const hasSaved = Array.from(choices.values()).includes('saved');
    root.toggleAttribute('data-stopspoiling-hide-unviewed', hideUnviewed);
    root.toggleAttribute('data-stopspoiling-hide-aside', hideUnviewed || hasSaved || favorites.size > 0);
    const cards = doc.querySelectorAll<HTMLElement>(GAME_CARD);
    const coveredIds = new Set<string>();
    for (const card of cards) {
      const id = gameId(card);
      const teams = matchup(card);
      const followsTeam = teams && [teams.away, teams.home].some(follows);
      renderCard(card, id ? choices.get(id) : undefined, hideUnviewed || Boolean(followsTeam), pageReady);
      if (id && card.hasAttribute('data-stopspoiling-protected')) coveredIds.add(id);
    }
    for (const card of doc.querySelectorAll<HTMLElement>(TICKER_CARD)) {
      const id = gameId(card);
      const linkedSport = card.querySelector('a[href*="/gameId/"]')?.getAttribute('href')?.match(/\/(nba|nfl|mlb|nhl|wnba|mens-college-basketball|womens-college-basketball|college-football)\//)?.[1];
      const names = card.querySelectorAll('.ScoreCell__TeamName');
      const followsTeam = (!linkedSport || linkedSport === 'nba')
        && Array.from(names).some((name) => follows(name.textContent));
      // Some ticker cards are inserted before ESPN adds their link. Keep them covered
      // while unresolved if a protected game might be among them.
      const status = id ? choices.get(id) : undefined;
      const linkedGameCovered = id ? coveredIds.has(id) : hasSaved || followed.size > 0;
      card.toggleAttribute('data-stopspoiling-protected', status === 'saved' || (!status && (followsTeam || linkedGameCovered)));
    }
    if (pageReady) renderToolbar(doc, cards[0] ?? null, hideUnviewed);
    root.setAttribute('data-stopspoiling-ready', '');
  }

  async function onClick(event: MouseEvent) {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(ACTION) : null;
    if (!button || !choices || !favorites || button.disabled || !doc.documentElement.hasAttribute('data-stopspoiling-scoreboard')) return;

    button.disabled = true;
    try {
      const action = button.dataset.stopspoilingAction;
      if (action === 'mode' && button.closest(TOOLBAR)) {
        await setHideUnviewed(source, !hideUnviewed);
        return;
      }

      const card = button.closest(GAME_CARD);
      if (!card) return;
      const id = gameId(card);
      const teams = matchup(card);
      if (!teams || !id) return;
      const game = { id, source, ...teams, date: scoreboardDate(view.location.pathname) };
      if (action === 'save') await saveGame(game);
      if (action === 'reveal') await revealGame(game);
      if (action === 'hide') await hideGame(game);
    } catch {
      const text = button.closest(CONTROLS)?.querySelector('.stopspoiling-game-state') ?? button.closest(TOOLBAR)?.querySelector('p');
      if (text) text.textContent = 'Could not update. Try again.';
    } finally {
      button.disabled = false;
    }
  }

  const observer = new MutationObserver((changes) => {
    const relevant = changes.some(({ target, addedNodes }) => {
      const element = target instanceof Element ? target : target.parentElement;
      if (element?.closest(SCOREBOARD_CONTENT) && !element.closest(CONTROLS)) return true;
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
  const stopWatching = watchList((list) => {
    choices = new Map(list.choices.filter((game) => game.source === source).map((game) => [game.id, game.status]));
    hideUnviewed = list.hideUnviewed[source];
    watchListFailed = false;
    render();
  }, () => {
    watchListFailed = true;
    render();
  });

  function updateFavorites(ids: string[]) {
    favorites = new Set(Array.isArray(ids) ? ids : []);
    favoritesFailed = false;
    render();
  }
  let readingFavorites = true;
  const stopFavorites = favoriteTeamIdsItem.watch((ids) => {
    readingFavorites = false;
    updateFavorites(ids);
  });
  void favoriteTeamIdsItem.getValue().then((ids) => {
    if (readingFavorites) updateFavorites(ids);
  }, () => {
    if (!readingFavorites) return;
    favoritesFailed = true;
    render();
  });

  function onMessage(message: unknown, _sender: unknown, respond: (snapshot: ScoreboardSnapshot) => void) {
    if (message !== READ_SCOREBOARD || !doc.documentElement.hasAttribute('data-stopspoiling-scoreboard')) return;
    if (watchListFailed || favoritesFailed) {
      respond({ status: 'storage-error', games: [] });
      return;
    }
    if (!doc.documentElement.hasAttribute('data-stopspoiling-ready') || doc.readyState === 'loading') {
      respond({ status: 'loading', games: [] });
      return;
    }
    const date = scoreboardDate(view.location.pathname);
    const games = Array.from(doc.querySelectorAll(GAME_CARD)).flatMap((card): ScoreboardGame[] => {
      const id = gameId(card);
      const teams = matchup(card);
      if (!id || !teams) return [];
      const teamIds = [teams.away, teams.home].map(teamIdFromName).filter((name): name is string => Boolean(name));
      return [{ id, source, ...teams, date, teamIds, upcoming: Boolean(card.querySelector('.ScoreboardScoreCell--pre')) }];
    });
    respond({ status: games.length ? 'ready' : 'empty', games });
  }
  browser.runtime.onMessage.addListener(onMessage);

  return () => {
    readingFavorites = false;
    stopFavorites();
    stopWatching();
    browser.runtime.onMessage.removeListener(onMessage);
    observer.disconnect();
    doc.removeEventListener('click', onClick);
    doc.removeEventListener('DOMContentLoaded', render);
    view.removeEventListener('popstate', render);
    doc.documentElement.removeAttribute('data-stopspoiling-scoreboard');
    doc.documentElement.removeAttribute('data-stopspoiling-ready');
    doc.documentElement.removeAttribute('data-stopspoiling-hide-unviewed');
    doc.documentElement.removeAttribute('data-stopspoiling-hide-aside');
  };
}
