/**
 * Popup: the watch-list dashboard (#30).
 * Shows each favorite team's previous and next game and whether it is blurred.
 * It never shows scores, winners or result text.
 */
import { addFavoriteTeam, removeFavoriteTeam, setGameWatched } from '@/lib/extension-storage';
import { isPaused } from '@stopspoiling/shared';
import ProtectionControls, { useCurrentEspnTab } from './ProtectionControls';
import { scoreboardHref } from '@/lib/scoreboard';
import { SavedGames, ScoreboardPanel, useBoard } from './ScoreboardPanel';
import RefreshStatus from './RefreshStatus';
import TeamCard from './TeamCard';
import TeamPicker from './TeamPicker';
import { usePopupData } from './use-popup-data';

interface Props {
  /** Show sample games when no schedule is saved yet. On by default only in `yarn dev`. */
  useSampleWhenEmpty?: boolean;
}

export default function App({ useSampleWhenEmpty = import.meta.env.DEV }: Props) {
  const { version } = browser.runtime.getManifest();
  const { loading, settings, favoriteTeamIds, watchedGameIds, schedule, usingSample, now } =
    usePopupData(useSampleWhenEmpty);

  const tab = useCurrentEspnTab();
  const practice = tab.info?.practice === true;
  const source = practice ? 'demo' : 'espn';
  const board = useBoard(source);
  const site = tab.info?.hostname ?? null;
  const currentGames = tab.info?.scoreboard;
  const boardActive = (!!currentGames?.length || tab.info?.landingPage === true) && board?.value?.hideAll === true;
  const paused = isPaused(settings, site ?? undefined);
  const firstRun = favoriteTeamIds.length === 0;

  return (
    <main className="popup">
      <header className="brand">
        <h1>StopSpoiling</h1>
        <p className="sites">{practice ? "Practice scoreboard" : "NBA score protection for ESPN"}</p>
      </header>

      <ScoreboardPanel source={source} board={board?.value} failed={board?.error}
        checking={tab.checking} ready={tab.info?.ready} games={currentGames} tabId={tab.id} />

      {practice ? null : loading ? (
        <p className="empty loading">Loading...</p>
      ) : (
        <>
          {schedule === null && (
            <p className="warning" role="alert">
              <strong>Spoilers Ahead!</strong> No game schedule has loaded. Scoreboard and saved-game controls still work. Select Refresh to restore scheduled protection.
            </p>
          )}
          {usingSample && <p className="note">Showing sample games (development only).</p>}

          {(!firstRun || paused || boardActive) && (
            <ProtectionControls settings={settings} hasSchedule={schedule !== null} site={site} boardActive={boardActive} />
          )}
          {!firstRun && <h2 className="board-heading">Followed teams</h2>}
          <TeamPicker
            favoriteTeamIds={favoriteTeamIds}
            hours={settings.spoilerWindowHours}
            onAdd={(teamId) => void addFavoriteTeam(teamId)}
          />

          {!firstRun && !paused && schedule !== null && (
            <p className="watch-hint">Mark a game watched to show its score on ESPN.</p>
          )}
          {!firstRun && (
            <ul className="team-list">
              {favoriteTeamIds.map((teamId) => (
                <TeamCard
                  key={teamId}
                  teamId={teamId}
                  paused={paused}
                  currentGames={currentGames?.filter((g) => g.away === teamId || g.home === teamId)}
                  savedGameIds={board?.value?.saved.map((game) => game.id)}
                  games={schedule?.games ?? []}
                  watchedGameIds={watchedGameIds}
                  now={now}
                  windowHours={settings.spoilerWindowHours}
                  onRemove={(id) => void removeFavoriteTeam(id)}
                  onSetWatched={setGameWatched}
                />
              ))}
            </ul>
          )}
          <RefreshStatus />
        </>
      )}

      <SavedGames source={source} saved={board?.value?.saved ?? []} />
      <nav className="board-links" aria-label="Scoreboards">
        <a className="button button-primary" href={scoreboardHref()} target="_blank" rel="noreferrer">Open ESPN scoreboard</a>
        {!practice && <a className="button" href="demo.html" target="_blank" rel="noreferrer">Try a practice game</a>}
      </nav>
      <footer className="sr-only">
        <p className="status" role="status">
          Extension loaded (v{version})
        </p>
      </footer>
    </main>
  );
}
