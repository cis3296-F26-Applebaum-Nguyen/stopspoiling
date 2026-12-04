import { useEffect, useState } from 'react';
import { revealGame, scoreboardHref, setHideUnviewed, watchList } from '@/lib/saved-games';
import type { SavedGame, WatchList } from '@/lib/saved-games';
import { addFavoriteTeam, removeFavoriteTeam } from '@/lib/storage';
import TeamCard from './TeamCard';
import TeamPicker from './TeamPicker';
import { Button, buttonVariants } from './ui/Button';
import { usePopupData } from './use-popup-data';
import { useScoreboardTab } from './use-scoreboard-tab';

const SCOREBOARD = 'https://www.espn.com/nba/scoreboard';

function dateLabel(date: string): string {
  const iso = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

const CONNECTION_STATUS = {
  checking: 'Checking this tab…',
  disconnected: 'No ESPN scoreboard connected',
  loading: 'Connecting to scoreboard…',
  ready: 'Scoreboard connected',
  demo: 'Practice scoreboard open',
  empty: 'Connected · no games detected',
  'storage-error': 'Could not read protection settings',
} as const;

export default function App() {
  const [list, setList] = useState<WatchList | null>(null);
  const [modePending, setModePending] = useState(false);
  const [error, setError] = useState('');
  const { scoreboard, canReload, reloadTab } = useScoreboardTab();
  const { loading, loadFailed, favoriteTeamIds, watchedGameIds, schedule, now } = usePopupData();
  const inPractice = scoreboard.status === 'demo';
  const tabKnown = scoreboard.status !== 'checking';
  const source = inPractice ? 'demo' : 'espn';
  const hideScores = list?.hideUnviewed.espn ?? true;
  const saved = tabKnown ? list?.choices.filter((game) => game.status === 'saved' && game.source === source)
    .sort((a, b) => b.date.localeCompare(a.date)) ?? [] : [];

  useEffect(() => watchList(setList, () => setError('Could not load your watch list. Reopen the popup to retry.')), []);

  async function update(action: () => Promise<void>) {
    setError('');
    try {
      await action();
    } catch {
      setError('Could not save your change. Try again.');
    }
  }

  async function toggleMode() {
    setModePending(true);
    await update(() => setHideUnviewed('espn', !hideScores));
    setModePending(false);
  }

  return (
    <main className="popup">
      <header className="masthead">
        <h1 className="ss-wordmark">Stop<span>Spoiling</span></h1>
        <p>{inPractice ? 'Practice scoreboard' : 'ESPN NBA scoreboard'}</p>
      </header>

      <div className="protection-card">
        {!inPractice && <div className="mode">
          <div>
            <label htmlFor="hide-scores">Hide all unviewed scores</label>
            <p>Applies when the ESPN scoreboard is connected.</p>
          </div>
          <button id="hide-scores" className="ss-switch" type="button" role="switch" aria-checked={hideScores}
            aria-label="Hide all unviewed scores" disabled={!list || modePending} onClick={() => void toggleMode()} />
        </div>}
        <div className="connection" data-state={scoreboard.status}>
          <div role="status">
            <strong>{CONNECTION_STATUS[scoreboard.status]}</strong>
            {scoreboard.status === 'disconnected' && <p>On ESPN? Reload this tab to activate protection.</p>}
            {scoreboard.status === 'storage-error' && <p>Reload the scoreboard to try again.</p>}
          </div>
          {canReload && (scoreboard.status === 'disconnected' || scoreboard.status === 'storage-error')
            && <Button size="compact" type="button" onClick={() => void update(reloadTab)}>Reload this tab</Button>}
        </div>
      </div>
      {error && <p role="alert" className="error">{error}</p>}

      <div className="panels">
        {!inPractice && <section aria-labelledby="follow-title" className="panel">
          <div className="section-heading"><h2 id="follow-title">Followed teams</h2>
            {favoriteTeamIds.length > 0 && <span>{favoriteTeamIds.length}</span>}
          </div>
          {loadFailed ? <p className="error" role="alert">Could not load followed teams. Reopen the popup to retry.</p>
            : loading ? <p className="empty">Loading teams…</p> : <>
            <TeamPicker favoriteTeamIds={favoriteTeamIds} onAdd={(id) => void update(() => addFavoriteTeam(id))} />
            {!favoriteTeamIds.length ? <p className="empty">Follow a team to keep its scores hidden.</p> : (
              <ul className="team-list">
                {favoriteTeamIds.map((teamId) => <TeamCard key={teamId}
                  teamId={teamId} games={schedule?.games ?? []} now={now} watchedGameIds={watchedGameIds}
                  connected={scoreboard.status === 'ready' || scoreboard.status === 'empty'}
                  currentGames={scoreboard.games.filter((game) => game.teamIds.includes(teamId))}
                  onRemove={(id) => void update(() => removeFavoriteTeam(id))} />)}
              </ul>
            )}
          </>}
        </section>}

        <section aria-labelledby="queue-title" className="panel">
          <div className="section-heading"><h2 id="queue-title">Saved for later</h2>
            {saved.length > 0 && <span>{saved.length}</span>}
          </div>
          {tabKnown && list && saved.length === 0 && <p className="empty saved-empty">Save a matchup on the scoreboard to keep it here until you watch.</p>}
          {saved.length > 0 && (
            <ul className="saved-list">
              {saved.map((game: SavedGame) => (
                <li key={`${game.source}:${game.id}`} className="saved-game">
                  <a href={scoreboardHref(game)} target="_blank" rel="noreferrer">
                    <strong>{game.away} at {game.home}</strong>
                    <span>{inPractice ? 'Practice game' : dateLabel(game.date)} · Score hidden</span>
                  </a>
                  <Button type="button" size="compact" onClick={() => void update(() => revealGame(game))}
                    aria-label={`Mark ${game.away} at ${game.home} watched`}>Watched</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <footer>
        <a className={buttonVariants({ variant: 'primary' })} href={SCOREBOARD} target="_blank" rel="noreferrer">
          Open ESPN scoreboard
          <svg className="ss-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <use href="/icons.svg#arrow-up-right" />
          </svg>
        </a>
        {!inPractice && <a className={buttonVariants({ variant: 'ghost', size: 'compact', className: 'sample-link' })} href={browser.runtime.getURL('/demo.html')} target="_blank" rel="noreferrer">Try a practice game</a>}
      </footer>
    </main>
  );
}
