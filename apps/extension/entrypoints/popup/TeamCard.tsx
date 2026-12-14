import { scoreboardHref, type BoardGame } from '@/lib/scoreboard';
import { formatGameTime } from '@/lib/format-time';
import { getPrevNextGame, homeOrAway, opponentId } from '@/lib/prev-next';
import { gameLabel } from '@/lib/protection';
import { teamName, type ScheduleGame } from '@stopspoiling/shared';
import { useState } from 'react';

/** Saves a game as watched (true) or unwatched (false). Rejects if it could not be saved. */
export type SetGameWatched = (gameId: string, watched: boolean) => Promise<void>;

interface Props {
  teamId: string;
  paused: boolean;
  savedGameIds?: readonly string[];
  games: readonly ScheduleGame[];
  currentGames?: readonly BoardGame[];
  watchedGameIds: readonly string[];
  now: Date;
  /** Spoiler window from settings (REQ-1.5). */
  windowHours: number;
  onRemove: (teamId: string) => void;
  onSetWatched: SetGameWatched;
}

/** One favorite team: its previous and next game. Never shows a score or result. */
export default function TeamCard({ teamId, paused, games, currentGames, savedGameIds, watchedGameIds, now, windowHours, onRemove, onSetWatched }: Props) {
  const { previous, next } = getPrevNextGame(games, teamId, now);
  const name = teamName(teamId);

  return (
    <li className="team-card">
      <div className="team-card-header">
        <h2>{name}</h2>
        <button
          type="button"
          className="link-button"
          onClick={() => onRemove(teamId)}
          aria-label={`Remove ${name}`}
        >
          Remove
        </button>
      </div>

      {previous === null && next === null ? (
        <p className="empty">No games for this team in the current schedule.</p>
      ) : (
        <dl className="games">
          <GameRow savedGameIds={savedGameIds} paused={paused} title="Previous" game={previous} teamId={teamId} watchedGameIds={watchedGameIds} now={now} windowHours={windowHours} onSetWatched={onSetWatched} />
          <GameRow savedGameIds={savedGameIds} paused={paused} title="Next" game={next} teamId={teamId} watchedGameIds={watchedGameIds} now={now} windowHours={windowHours} onSetWatched={onSetWatched} />
        </dl>
      )}
      {currentGames && currentGames.length > 0 && (
        <ul className="saved-list current-games" aria-label="On this scoreboard">
          {currentGames.map((game) => (
            <li key={game.id}>
              <a href={scoreboardHref(game)} target="_blank" rel="noreferrer">
                {teamName(game.away)} at {teamName(game.home)}
              </a>
              <span className="note">{game.upcoming ? 'Upcoming' : 'On scoreboard'}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

interface RowProps {
  title: string;
  game: ScheduleGame | null;
  teamId: string;
  paused: boolean;
  savedGameIds?: readonly string[];
  watchedGameIds: readonly string[];
  now: Date;
  windowHours: number;
  onSetWatched: SetGameWatched;
}

function GameRow({ paused, title, game, teamId, watchedGameIds, now, windowHours, savedGameIds, onSetWatched }: RowProps) {
  if (game === null) {
    return (
      <>
        <dt>{title}</dt>
        <dd className="game">
          <span className="empty">None scheduled</span>
        </dd>
      </>
    );
  }

  const scheduledState = gameLabel(game, now, watchedGameIds, windowHours);
  const gameState = scheduledState === 'Not blurred' && savedGameIds?.includes(game.id) && game.status === 'scheduled'
    ? 'Blurred' : scheduledState;
  const label = paused && gameState === 'Blurred' ? 'Not blurred' : gameState;
  const watched = watchedGameIds.includes(game.id);
  const matchup = `${homeOrAway(game, teamId)} ${teamName(opponentId(game, teamId))}`;
  // A game that hasn't started can't have been watched, so it gets no button.
  // A game already marked watched always keeps one, so it can be undone.
  const started = game.startTimeUtc !== null && Date.parse(game.startTimeUtc) <= now.getTime();

  return (
    <>
      <dt>{title}</dt>
      <dd className="game" data-game-id={game.id}>
        <span className="matchup">{matchup}</span>
        <span className="when">
          {game.startTimeUtc ? formatGameTime(game.startTimeUtc, now) : 'Time not set'}
          {game.status === 'postponed' ? ' (postponed)' : ''}
        </span>
        <span className={`badge badge-${label.toLowerCase().replace(' ', '-')}`}>
          {label}
        </span>
        {(started || watched) && (
          <WatchedButton gameId={game.id} matchup={matchup} watched={watched} onSetWatched={onSetWatched} />
        )}
      </dd>
    </>
  );
}

interface WatchedButtonProps {
  gameId: string;
  matchup: string;
  watched: boolean;
  onSetWatched: SetGameWatched;
}

/**
 * Marks one game watched or unwatched for good (#31). This is separate from the
 * one-score reveal (#29): it saves to the watched list and nothing else.
 * Unwatched games follow the normal rules again (team, window, pause).
 */
function WatchedButton({ gameId, matchup, watched, onSetWatched }: WatchedButtonProps) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    setSaving(true);
    setFailed(false);
    try {
      await onSetWatched(gameId, !watched);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="game-actions">
      <button
        type="button"
        className="button button-small watched-button"
        onClick={() => void toggle()}
        disabled={saving}
        title={watched ? 'Apply your score protection settings again' : 'Show this game’s score on ESPN'}
        aria-label={watched ? `Mark ${matchup} as unwatched` : `Mark ${matchup} as watched`}
      >
        {watched ? 'Mark unwatched' : 'Mark watched'}
      </button>
      {failed && (
        <span className="watched-error" role="alert">
          Couldn't save. Try again.
        </span>
      )}
    </span>
  );
}
