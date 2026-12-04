import { useState, type FormEvent } from 'react';
import { NBA_TEAMS } from '@/lib/teams';
import { Button } from './ui/Button';
import { NativeSelect } from './ui/NativeSelect';

interface Props {
  favoriteTeamIds: readonly string[];
  onAdd: (teamId: string) => void;
}

/** A dropdown of NBA teams the user has not picked yet, plus an Add button. */
export default function TeamPicker({ favoriteTeamIds, onAdd }: Props) {
  const [selected, setSelected] = useState('');
  const choices = NBA_TEAMS.filter((team) => !favoriteTeamIds.includes(team.id));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    onAdd(selected);
    setSelected('');
  }

  return (
    <form className="team-picker" onSubmit={handleSubmit}>
      <label htmlFor="team-select">Add a team</label>
      <div className="team-picker-row">
        <NativeSelect
          id="team-select"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Choose an NBA team</option>
          {choices.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" disabled={!selected}>
          Add
        </Button>
      </div>
    </form>
  );
}
