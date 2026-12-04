import { formatGameTime } from '@/lib/format-time';
import { getPrevNextGame, homeOrAway, opponentId } from '@/lib/prev-next';
import { gameLabel } from '@/lib/protection';
import type { ScheduleGame } from '@/lib/schedule-types';
import { teamName } from '@/lib/teams';
import { scoreboardHref, type ScoreboardGame } from '@/lib/saved-games';
import { Button } from './ui/Button';

interface Props {
  teamId: string;
  games: readonly ScheduleGame[];
  currentGames: readonly ScoreboardGame[];
  connected: boolean;
  watchedGameIds: readonly string[];
  now: Date;
  onRemove: (teamId: string) => void;
}

/** One favorite team: its previous and next game. Never shows a score or result. */
export default function TeamCard({ teamId, games, currentGames, connected, watchedGameIds, now, onRemove }: Props) {
  const { previous, next } = getPrevNextGame(games, teamId, now);
  const name = teamName(teamId);

  return (
    <li className="team-card">
      <div className="team-card-header">
        <h2>{name}</h2>
        <Button
          type="button"
          variant="ghost"
          size="compact"
          onClick={() => onRemove(teamId)}
          aria-label={`Remove ${name}`}
        >
          Remove
        </Button>
      </div>

      {previous === null && next === null ? (
        currentGames.length > 0 ? <ul className="scoreboard-games">
          {currentGames.map((game) => (
            <li key={game.id}>
              <span>{game.upcoming ? 'Upcoming' : 'On scoreboard'}</span>
              <a href={scoreboardHref(game)} target="_blank" rel="noreferrer">{game.away} at {game.home}</a>
            </li>
          ))}
        </ul> : <p className="empty">{connected
          ? 'No games for this team on the current scoreboard.'
          : 'Connect to the ESPN scoreboard to see matchups.'}</p>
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
      </dd>
    </>
  );
}
