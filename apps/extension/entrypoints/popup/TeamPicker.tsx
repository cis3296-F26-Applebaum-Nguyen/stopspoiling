import { useState, type FormEvent } from 'react';
import { NBA_TEAMS } from '@stopspoiling/shared';

interface Props {
  hours: number;
  favoriteTeamIds: readonly string[];
  onAdd: (teamId: string) => void;
}

/** A dropdown of NBA teams the user has not picked yet, plus an Add button. */
export default function TeamPicker({ favoriteTeamIds, hours, onAdd }: Props) {
  const [selected, setSelected] = useState('');
  const choices = NBA_TEAMS.filter((team) => !favoriteTeamIds.includes(team.id));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    onAdd(selected);
    setSelected('');
  }

  if (!choices.length) return <p className="note">All NBA teams added.</p>;

  const firstRun = favoriteTeamIds.length === 0;
  return (
    <form className="team-picker" onSubmit={handleSubmit}>
      {firstRun && (
        <div className="intro">
          <h2>Whose scores should we hide?</h2>
          <p>
            Choose a team to blur its scores on ESPN for {hours} {hours === 1 ? 'hour' : 'hours'} after each game starts.
          </p>
        </div>
      )}
      <label htmlFor="team-select" className={firstRun ? 'sr-only' : undefined}>Add a team</label>
      <div className="team-picker-row">
        <select
          id="team-select"
          className="field"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Choose an NBA team</option>
          {choices.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <button type="submit" className="button button-primary" disabled={!selected}>
          Add
        </button>
      </div>
    </form>
  );
}
