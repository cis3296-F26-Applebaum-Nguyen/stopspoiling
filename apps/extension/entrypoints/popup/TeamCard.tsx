import { formatGameTime } from '@/lib/format-time';
import { getPrevNextGame, homeOrAway, opponentId } from '@/lib/prev-next';
import { gameLabel } from '@/lib/protection';
import type { ScheduleGame } from '@/lib/schedule-types';
import { teamName } from '@/lib/teams';

interface Props {
  teamId: string;
  games: readonly ScheduleGame[];
  watchedGameIds: readonly string[];
  now: Date;
  onRemove: (teamId: string) => void;
}

/** One favorite team: its previous and next game. Never shows a score or result. */
export default function TeamCard({ teamId, games, watchedGameIds, now, onRemove }: Props) {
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
          <GameRow title="Previous" game={previous} teamId={teamId} watchedGameIds={watchedGameIds} now={now} />
          <GameRow title="Next" game={next} teamId={teamId} watchedGameIds={watchedGameIds} now={now} />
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
}

function GameRow({ title, game, teamId, watchedGameIds, now }: RowProps) {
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

  const label = gameLabel(game, now, watchedGameIds);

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
