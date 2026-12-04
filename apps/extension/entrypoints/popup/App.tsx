import { useEffect, useState } from 'react';
import { markWatched, scoreboardHref, watchSavedGames, type SavedGame } from '@/lib/saved-games';

const SCOREBOARD = 'https://www.espn.com/nba/scoreboard';

function dateLabel(date: string): string {
  const iso = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

export default function App() {
  const [games, setGames] = useState<SavedGame[] | null>(null);
  const [error, setError] = useState('');
  const version = browser.runtime.getManifest().version;

  useEffect(() => watchSavedGames(setGames, () => setError('Could not load your saved games. Reopen this popup to retry.')), []);

  async function watched(game: SavedGame) {
    setError('');
    try {
      await markWatched(game);
    } catch {
      setError('Could not mark the game watched. Try again.');
    }
  }

  return (
    <main className="popup">
      <header className="popup-header">
        <h1>StopSpoiling</h1>
        <a href={SCOREBOARD} target="_blank" rel="noreferrer">ESPN scoreboard ↗</a>
      </header>

      <section className="queue" aria-labelledby="queue-title">
        <h2 id="queue-title">Saved games</h2>
        {games === null && !error && <p className="hint">Loading…</p>}
        {games?.length === 0 && (
          <p className="hint">Choose <strong>Save for later</strong> on an NBA game to hide its score on the ESPN scoreboard.</p>
        )}
        {games && games.length > 0 && (
          <ul className="games">
            {[...games].sort((a, b) => b.date.localeCompare(a.date)).map((game) => (
              <li key={`${game.source}:${game.id}`} className="game">
                <a href={scoreboardHref(game)} target="_blank" rel="noreferrer">
                  <strong>{game.away} at {game.home}</strong>
                  <span>{game.source === 'demo' ? 'Sample game' : dateLabel(game.date)}</span>
                </a>
                <button type="button" onClick={() => void watched(game)} aria-label={`Mark ${game.away} at ${game.home} watched`}>
                  Watched
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert" className="error">{error}</p>}
      </section>

      <footer className="popup-footer">
        <a href={browser.runtime.getURL('/demo.html')} target="_blank" rel="noreferrer">Try with sample games</a>
        <span role="status" className="status">Extension loaded (v{version})</span>
      </footer>
    </main>
  );
}
