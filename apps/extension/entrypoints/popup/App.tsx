/**
 * Popup: the watch-list dashboard (#30).
 * Shows each favorite team's previous and next game and whether it is blurred.
 * It never shows scores, winners or result text.
 */
import { addFavoriteTeam, removeFavoriteTeam, setGameWatched } from '@/lib/extension-storage';
import { isPaused } from '@stopspoiling/shared';
import ProtectionControls, { useCurrentEspnSite } from './ProtectionControls';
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

  const site = useCurrentEspnSite();
  const paused = isPaused(settings, site ?? undefined);
  const firstRun = favoriteTeamIds.length === 0;

  return (
    <main className="popup">
      <header className="brand">
        <h1>StopSpoiling</h1>
        <p className="sites">NBA score protection for ESPN</p>
      </header>

      {loading ? (
        <p className="empty loading">Loading...</p>
      ) : (
        <>
          {schedule === null && (
            <p className="warning" role="alert">
              <strong>Spoilers Ahead!</strong> No game schedule has loaded yet, so scores are not
              blurred. Select Refresh to try again.
            </p>
          )}
          {usingSample && <p className="note">Showing sample games (development only).</p>}

          {(!firstRun || paused) && (
            <ProtectionControls settings={settings} hasSchedule={schedule !== null} site={site} />
          )}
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

      <footer className="sr-only">
        <p className="status" role="status">
          Extension loaded (v{version})
        </p>
      </footer>
    </main>
  );
}
