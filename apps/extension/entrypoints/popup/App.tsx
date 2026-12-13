/**
 * Popup: the watch-list dashboard (#30).
 * Shows each favorite team's previous and next game and whether it is blurred.
 * It never shows scores, winners or result text.
 */
import { addFavoriteTeam, removeFavoriteTeam, setGameWatched } from '@/lib/extension-storage';
import ProtectionControls from './ProtectionControls';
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

  return (
    <main className="popup">
      <header>
        <h1>StopSpoiling</h1>
        <p className="sites">Blocks NBA scores on ESPN</p>
      </header>

      {loading ? (
        <p className="empty">Loading...</p>
      ) : (
        <>
          <ProtectionControls settings={settings} hasSchedule={schedule !== null} />
          <RefreshStatus />
          {schedule === null && (
            <p className="warning" role="alert">
              <strong>Spoilers Ahead!</strong> No game schedule has loaded yet, so scores are not
              blurred.
            </p>
          )}
          {usingSample && <p className="note">Showing sample games (development only).</p>}

          <TeamPicker
            favoriteTeamIds={favoriteTeamIds}
            onAdd={(teamId) => void addFavoriteTeam(teamId)}
          />

          {favoriteTeamIds.length === 0 ? (
            <p className="empty">
              You have no teams yet. Add a team above to hide its scores on ESPN.
            </p>
          ) : (
            <ul className="team-list">
              {favoriteTeamIds.map((teamId) => (
                <TeamCard
                  key={teamId}
                  teamId={teamId}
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
        </>
      )}

      <footer>
        <p className="status" role="status">
          <span aria-hidden="true">✓</span> Extension loaded (v{version})
        </p>
      </footer>
    </main>
  );
}
