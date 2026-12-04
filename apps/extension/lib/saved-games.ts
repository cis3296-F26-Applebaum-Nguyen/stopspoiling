export type ScoreboardSource = 'espn' | 'demo';

export interface SavedGame {
  id: string;
  source: ScoreboardSource;
  away: string;
  home: string;
  date: string;
}

const PREFIX = 'stopspoiling:saved:';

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
  await browser.storage.local.set({ [storageKey(game)]: game });
}

export async function markWatched(game: Pick<SavedGame, 'source' | 'id'>): Promise<void> {
  await browser.storage.local.remove(storageKey(game));
}

export function watchSavedGames(
  onGames: (games: SavedGame[]) => void,
  onError: () => void,
): () => void {
  let active = true;
  let revision = 0;

  async function refresh() {
    const current = ++revision;
    try {
      const values = await browser.storage.local.get(null);
      if (!active || current !== revision) return;
      onGames(Object.entries(values).flatMap(([key, value]) => (
        key.startsWith(PREFIX) && isSavedGame(value) && key === storageKey(value) ? [value] : []
      )));
    } catch {
      if (active && current === revision) onError();
    }
  }

  function onChanged(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(PREFIX))) {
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
