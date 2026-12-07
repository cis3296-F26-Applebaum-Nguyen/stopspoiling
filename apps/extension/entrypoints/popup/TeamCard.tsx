import { formatGameTime } from '@/lib/format-time';
import { getPrevNextGame, homeOrAway, opponentId } from '@/lib/prev-next';
import { gameLabel } from '@/lib/protection';
import { teamName, type ScheduleGame } from '@stopspoiling/shared';

interface Props {
  teamId: string;
  games: readonly ScheduleGame[];
  watchedGameIds: readonly string[];
  now: Date;
  /** Spoiler window from settings (REQ-1.5). */
  windowHours: number;
  onRemove: (teamId: string) => void;
}

/** One favorite team: its previous and next game. Never shows a score or result. */
export default function TeamCard({ teamId, games, watchedGameIds, now, windowHours, onRemove }: Props) {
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
          <GameRow title="Previous" game={previous} teamId={teamId} watchedGameIds={watchedGameIds} now={now} windowHours={windowHours} />
          <GameRow title="Next" game={next} teamId={teamId} watchedGameIds={watchedGameIds} now={now} windowHours={windowHours} />
        </dl>
      )}
    </li>
  );
}

interface RowProps {
  title: string;
  game: ScheduleGame | null;
  teamId: string;
  watchedGameIds: readonly string[];
  now: Date;
  windowHours: number;
}

function GameRow({ title, game, teamId, watchedGameIds, now, windowHours }: RowProps) {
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

  const label = gameLabel(game, now, watchedGameIds, windowHours);

  return (
    <>
      <dt>{title}</dt>
      <dd className="game" data-game-id={game.id}>
        <span className="matchup">
          {homeOrAway(game, teamId)} {teamName(opponentId(game, teamId))}
        </span>
        <span className="when">
          {game.startTimeUtc ? formatGameTime(game.startTimeUtc, now) : 'Time not set'}
          {game.status === 'postponed' ? ' (postponed)' : ''}
        </span>
        <span className={`badge badge-${label.toLowerCase().replace(' ', '-')}`}>{label}</span>
        {/* #31 puts the Watched / Unwatched button here. */}
        <span className="game-actions" />
      </dd>
    </>
  );
}
