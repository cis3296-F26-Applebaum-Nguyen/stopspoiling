import { teamIdFromLabel, teamName, type SavedMatch, type Schedule } from '@stopspoiling/shared';
import type { BoardAction, BoardState } from './extension-storage';
import { espnGameId, matchScheduleGame, ESPN_TEAM_SELECTOR } from './sites/espn';
import { BLURRED_ATTRIBUTE, REVEALED_ATTRIBUTE, REVEAL_QUESTION, revealGame } from './reveal';

export interface BoardGame extends SavedMatch {
  upcoming: boolean;
}

export function isNbaScoreboard(pathname: string): boolean {
  return /^\/nba\/scoreboard(?:\/|$)/.test(pathname);
}

export function scoreboardHref(game?: SavedMatch): string {
  const root = 'https://www.espn.com/nba/scoreboard';
  if (!game) return root;
  const dateUrl = `${root}/_/date/${game.date}`;
  return game.id.startsWith('espn:') ? `${dateUrl}#${game.id.slice(5)}` : dateUrl;
}

export function boardGames(doc: Document, source: 'espn' | 'demo', schedule: Schedule | null) {
  const routeDate = doc.location.pathname.match(/\/date\/(\d{8})(?:\/|$)/)?.[1];
  const calendarDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' })
    .format(new Date()).replaceAll('-', '');
  const games = new Map<HTMLElement, BoardGame>();

  for (const card of doc.querySelectorAll<HTMLElement>('section.Scoreboard')) {
    const espnId = espnGameId(card);
    if (!espnId || card.querySelector('a[href*="/gameId"]:not([href*="/nba/"])')) continue;
    const labels = [...new Map([...card.querySelectorAll(ESPN_TEAM_SELECTOR)].map((name) =>
      [teamIdFromLabel(name.textContent), name.textContent] as const,
    )).entries()].filter(([id]) => id !== undefined);
    const [first, second] = labels;
    if (labels.length !== 2 || !first?.[0] || !second?.[0]) continue;
    const scheduled = matchScheduleGame({ container: card, teamNames: [first[1], second[1]] }, schedule);
    const away = scheduled?.awayTeamId ?? first[0];
    const home = scheduled?.homeTeamId ?? second[0];
    games.set(card, {
      id: scheduled ? scheduled.id : `${source}:${espnId}`, away, home,
      date: routeDate ?? calendarDate,
      upcoming: !!card.querySelector('.ScoreboardScoreCell--pre'),
    });
  }
  return games;
}

const controlsSelector = '.ss-board-controls';

export function renderBoardControls(
  doc: Document, games: Map<HTMLElement, BoardGame>, board: BoardState,
  update: (change: BoardAction) => Promise<void>,
  recheck: () => void,
): void {
  for (const controls of doc.querySelectorAll<HTMLElement>(controlsSelector)) {
    const card = controls.closest<HTMLElement>('.Scoreboard');
    if (card && !games.has(card)) controls.remove();
    if (!card && games.size === 0) controls.remove();
  }

  if (!games.size) return;
  const first = games.keys().next().value!;
  const anchor = doc.querySelector('[data-stopspoiling-toolbar-anchor]') ?? first.closest('.gameModules') ?? first;
  const toolbar = doc.querySelector('.ss-board-toolbar') ??
    makeControls(doc, anchor, 'ss-board-toolbar', ['mode'], true);
  wire(toolbar, 'mode', 'Hide all unwatched scores', () => update({ action: 'mode', hideAll: !board.hideAll }));
  toolbar.querySelector('button')?.setAttribute('aria-checked', String(board.hideAll));

  for (const [card, game] of games) {
    const container = card.querySelector('.Scoreboard__RowContainer') ?? card;
    const controls = container.querySelector(controlsSelector) ??
      makeControls(doc, container, 'ss-game-controls', ['save', 'reveal', 'watch', 'hide']);
    const saved = board.saved.some((entry) => entry.id === game.id);
    const watched = board.watched.includes(game.id);
    const score = card.querySelector(`[${BLURRED_ATTRIBUTE}]`);
    const revealed = [...doc.querySelectorAll(`[${REVEALED_ATTRIBUTE}]`)]
      .filter((element) => element.getAttribute('data-ss-game-id') === game.id);
    const hideAgain = () => {
      for (const element of revealed) element.removeAttribute(REVEALED_ATTRIBUTE);
      recheck();
    };
    wire(controls, 'save', saved ? 'Remove from saved' : 'Save for later',
      async () => {
        await update({ action: saved ? 'remove' : 'save', game });
        if (!saved) hideAgain();
      });
    wire(controls, 'watch', watched ? 'Mark unwatched' : 'Mark watched',
      () => update({ action: watched ? 'unwatch' : 'watch', game }), game.upcoming);
    wire(controls, 'reveal', 'Reveal score', () => {
      if (score && doc.defaultView?.confirm(REVEAL_QUESTION)) revealGame(score, doc);
      recheck();
    }, !score);
    wire(controls, 'hide', 'Hide again', hideAgain, !revealed.length);
    const status = saved ? 'Saved for later' : watched ? 'Watched' : game.upcoming ? 'Upcoming' : score ? 'Score hidden' : 'Score visible';
    const label = controls.querySelector('p')!;
    if (label.textContent !== status) label.textContent = status;
    for (const button of controls.querySelectorAll('button')) {
      button.setAttribute('aria-label', `${button.textContent} · ${teamName(game.away)} at ${teamName(game.home)}`);
    }
  }
}

function makeControls(doc: Document, anchor: Element, className: string, actions: string[], toolbar = false) {
  const controls = doc.createElement('div');
  controls.className = `ss-board-controls ${className}`;
  if (!toolbar) controls.append(doc.createElement('p'));
  for (const action of actions) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    if (toolbar) button.setAttribute('role', 'switch');
    controls.append(button);
  }
  const error = doc.createElement('span');
  error.className = 'ss-board-error';
  error.setAttribute('role', 'alert');
  controls.append(error);
  if (toolbar) anchor.before(controls);
  else anchor.append(controls);
  return controls;
}

function wire(root: Element, action: string, label: string, run: () => void | Promise<void>, hidden = false) {
  const button = root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)!;
  button.hidden = hidden;
  if (button.textContent !== label) button.textContent = label;
  button.onclick = async () => {
    const error = root.querySelector('.ss-board-error')!;
    button.disabled = true;
    if (error.textContent) error.textContent = '';
    try { await run(); }
    catch { error.textContent = 'Could not save. Try again.'; }
    finally { button.disabled = false; }
  };
}
