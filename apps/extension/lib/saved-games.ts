export type ScoreboardSource = 'espn' | 'demo';

export interface SavedGame {
  id: string;
  source: ScoreboardSource;
  away: string;
  home: string;
  date: string;
}

export type GameChoice = SavedGame & { status: 'saved' | 'revealed' };

export interface WatchList {
  choices: GameChoice[];
  hideUnviewed: Record<ScoreboardSource, boolean>;
}

export const READ_SCOREBOARD = 'stopspoiling:read-scoreboard';

export type ScoreboardGame = SavedGame & {
  teamIds: string[];
  upcoming: boolean;
};

export interface ScoreboardSnapshot {
  status: 'loading' | 'ready' | 'empty' | 'storage-error';
  games: ScoreboardGame[];
}

const PREFIX = 'stopspoiling:saved:';
const MODE_PREFIX = 'stopspoiling:hide-unviewed:';

function storageKey(game: Pick<SavedGame, 'source' | 'id'>): string {
  return `${PREFIX}${game.source}:${game.id}`;
}

function isSavedGame(value: unknown): value is SavedGame {
  if (!value || typeof value !== 'object') return false;
  const game = value as Partial<SavedGame>;
  return (game.source === 'espn' || game.source === 'demo')
    && typeof game.id === 'string' && /^\d+$/.test(game.id)
    && typeof game.away === 'string' && game.away.length > 0
    && typeof game.home === 'string' && game.home.length > 0
    && typeof game.date === 'string' && /^\d{8}$/.test(game.date);
}

export async function saveGame(game: SavedGame): Promise<void> {
  // One key per game so changes from different tabs cannot overwrite other games.
  await browser.storage.local.set({ [storageKey(game)]: { ...game, status: 'saved' } });
}

export async function revealGame(game: SavedGame): Promise<void> {
  await browser.storage.local.set({ [storageKey(game)]: { ...game, status: 'revealed' } });
}

export async function hideGame(game: Pick<SavedGame, 'source' | 'id'>): Promise<void> {
  await browser.storage.local.remove(storageKey(game));
}

export async function setHideUnviewed(source: ScoreboardSource, hide: boolean): Promise<void> {
  await browser.storage.local.set({ [`${MODE_PREFIX}${source}`]: hide });
}

export async function resetSampleGames(): Promise<void> {
  const entries = await browser.storage.local.get(null);
  const demoKeys = Object.keys(entries).filter((key) => key.startsWith(`${PREFIX}demo:`));
  await browser.storage.local.remove([...demoKeys, `${MODE_PREFIX}demo`]);
}

export function watchList(
  onUpdate: (list: WatchList) => void,
  onError: () => void,
): () => void {
  let active = true;
  let revision = 0;

  async function refresh() {
    const current = ++revision;
    try {
      const values = await browser.storage.local.get(null);
      if (!active || current !== revision) return;
      const choices = Object.entries(values).flatMap(([key, value]): GameChoice[] => {
        if (!key.startsWith(PREFIX) || !isSavedGame(value) || key !== storageKey(value)) return [];
        // Entries from the original preview have no status and represent saved games.
        return [{ ...value, status: 'status' in value && value.status === 'revealed' ? 'revealed' : 'saved' }];
      });
      onUpdate({
        choices,
        hideUnviewed: {
          espn: values[`${MODE_PREFIX}espn`] !== false,
          demo: values[`${MODE_PREFIX}demo`] !== false,
        },
      });
    } catch {
      if (active && current === revision) onError();
    }
  }

  function onChanged(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(PREFIX) || key.startsWith(MODE_PREFIX))) {
      void refresh();
    }
  }

  browser.storage.onChanged.addListener(onChanged);
  void refresh();
  return () => {
    active = false;
    browser.storage.onChanged.removeListener(onChanged);
  };
}

export function scoreboardHref(game: SavedGame): string {
  const page = game.source === 'demo'
    ? browser.runtime.getURL('/demo.html')
    : `https://www.espn.com/nba/scoreboard/_/date/${game.date}`;
  return `${page}#${game.id}`;
}
