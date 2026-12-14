import { useEffect, useState } from 'react';
import { teamName, type SavedMatch } from '@stopspoiling/shared';
import { updateBoard, watchBoard, type BoardAction, type BoardSource, type BoardState } from '@/lib/extension-storage';
import { scoreboardHref, type BoardGame } from '@/lib/scoreboard';

export function useBoard(source: BoardSource) {
  const [result, setResult] = useState<{ source: BoardSource; value?: BoardState; error?: boolean }>();
  useEffect(() => watchBoard(source,
    (value) => setResult({ source, value }),
    () => setResult({ source, error: true }),
  ), [source]);
  return result?.source === source ? result : undefined;
}

export function ScoreboardPanel({ source, board, failed, checking, ready, games, tabId }: {
  source: BoardSource;
  board?: BoardState;
  failed?: boolean;
  checking: boolean;
  ready?: boolean;
  games?: BoardGame[];
  tabId?: number;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const connected = Boolean(games) || source === 'demo';
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError('');
    try { await action(); }
    catch { setError('Could not update the scoreboard. Try again.'); }
    finally { setPending(false); }
  }
  const change = (action: BoardAction) => void run(() => updateBoard(source, action));
  return (
    <section className="board-panel protection" aria-label="Scoreboard">
      <div className="board-mode">
        <div>
          <h2>Hide all unwatched scores</h2>
          <p>{source === 'demo' ? 'Applies to the practice scoreboard.' : 'Applies to NBA scores on the scoreboard, ESPN homepage, and NBA landing page.'}</p>
        </div>
        <button type="button" className="button" role="switch"
          aria-label="Hide all unwatched scores" aria-checked={board?.hideAll ?? true}
          disabled={!board || pending}
          onClick={() => change({ action: 'mode', hideAll: !board?.hideAll })}>
          {board?.hideAll === false ? 'Off' : 'On'}
        </button>
      </div>
      <div className="board-connection">
        <span role="status">
          {checking ? 'Checking this tab…' : source === 'demo' ? 'Practice scoreboard open'
            : !connected ? 'Open ESPN’s NBA scoreboard' : !ready ? 'Connecting to scoreboard…'
              : games?.length ? 'Scoreboard connected' : 'Connected · no games detected'}
        </span>
        {connected && !ready && tabId !== undefined && (
          <button type="button" className="button button-small" disabled={pending}
            onClick={() => void run(() => browser.tabs.reload(tabId))}>Reload this tab</button>
        )}
      </div>
      {(error || failed) && <p className="window-error" role="alert">{error || 'Could not load saved games.'}</p>}
    </section>
  );
}

export function SavedGames({ source, saved }: { source: BoardSource; saved: SavedMatch[] }) {
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState(false);
  async function markWatched(game: SavedMatch) {
    setPending(game.id);
    setError(false);
    try { await updateBoard(source, { action: 'watch', game }); }
    catch { setError(true); }
    finally { setPending(undefined); }
  }
  return (
    <section className="board-panel protection" aria-labelledby="saved-title">
      <h2 id="saved-title">Saved for later {saved.length > 0 && <span className="note">{saved.length}</span>}</h2>
      {!saved.length ? <p>Save a matchup on the scoreboard to find it here later.</p> : (
        <ul className="saved-list">
          {saved.map((game) => {
            const matchup = `${teamName(game.away)} at ${teamName(game.home)}`;
            const href = source === 'demo' ? `demo.html#${game.id.split(':')[1]}` : scoreboardHref(game);
            return (
              <li key={game.id}>
                <a href={href} target="_blank" rel="noreferrer">{matchup}</a>
                <button className="button button-small" type="button" disabled={pending !== undefined}
                  aria-label={`Mark ${matchup} watched`} onClick={() => void markWatched(game)}>
                  {pending === game.id ? 'Saving…' : 'Watched'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="window-error" role="alert">Could not mark the game watched. Try again.</p>}
    </section>
  );
}
