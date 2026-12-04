// TEMPORARY: the shared NBA team list belongs in @stopspoiling/shared (#26).
// IDs match services/schedule-updater/src/team-ids.temp.ts.

export interface Team {
  id: string; // e.g. "nba-phi"
  name: string; // full name, e.g. "Philadelphia 76ers"
  shortName: string; // e.g. "76ers"
  abbr: string; // e.g. "PHI"
}

export const NBA_TEAMS: readonly Team[] = [
  { id: 'nba-atl', name: 'Atlanta Hawks', shortName: 'Hawks', abbr: 'ATL' },
  { id: 'nba-bos', name: 'Boston Celtics', shortName: 'Celtics', abbr: 'BOS' },
  { id: 'nba-bkn', name: 'Brooklyn Nets', shortName: 'Nets', abbr: 'BKN' },
  { id: 'nba-cha', name: 'Charlotte Hornets', shortName: 'Hornets', abbr: 'CHA' },
  { id: 'nba-chi', name: 'Chicago Bulls', shortName: 'Bulls', abbr: 'CHI' },
  { id: 'nba-cle', name: 'Cleveland Cavaliers', shortName: 'Cavaliers', abbr: 'CLE' },
  { id: 'nba-dal', name: 'Dallas Mavericks', shortName: 'Mavericks', abbr: 'DAL' },
  { id: 'nba-den', name: 'Denver Nuggets', shortName: 'Nuggets', abbr: 'DEN' },
  { id: 'nba-det', name: 'Detroit Pistons', shortName: 'Pistons', abbr: 'DET' },
  { id: 'nba-gsw', name: 'Golden State Warriors', shortName: 'Warriors', abbr: 'GSW' },
  { id: 'nba-hou', name: 'Houston Rockets', shortName: 'Rockets', abbr: 'HOU' },
  { id: 'nba-ind', name: 'Indiana Pacers', shortName: 'Pacers', abbr: 'IND' },
  { id: 'nba-lac', name: 'LA Clippers', shortName: 'Clippers', abbr: 'LAC' },
  { id: 'nba-lal', name: 'Los Angeles Lakers', shortName: 'Lakers', abbr: 'LAL' },
  { id: 'nba-mem', name: 'Memphis Grizzlies', shortName: 'Grizzlies', abbr: 'MEM' },
  { id: 'nba-mia', name: 'Miami Heat', shortName: 'Heat', abbr: 'MIA' },
  { id: 'nba-mil', name: 'Milwaukee Bucks', shortName: 'Bucks', abbr: 'MIL' },
  { id: 'nba-min', name: 'Minnesota Timberwolves', shortName: 'Timberwolves', abbr: 'MIN' },
  { id: 'nba-nop', name: 'New Orleans Pelicans', shortName: 'Pelicans', abbr: 'NOP' },
  { id: 'nba-nyk', name: 'New York Knicks', shortName: 'Knicks', abbr: 'NYK' },
  { id: 'nba-okc', name: 'Oklahoma City Thunder', shortName: 'Thunder', abbr: 'OKC' },
  { id: 'nba-orl', name: 'Orlando Magic', shortName: 'Magic', abbr: 'ORL' },
  { id: 'nba-phi', name: 'Philadelphia 76ers', shortName: '76ers', abbr: 'PHI' },
  { id: 'nba-phx', name: 'Phoenix Suns', shortName: 'Suns', abbr: 'PHX' },
  { id: 'nba-por', name: 'Portland Trail Blazers', shortName: 'Trail Blazers', abbr: 'POR' },
  { id: 'nba-sac', name: 'Sacramento Kings', shortName: 'Kings', abbr: 'SAC' },
  { id: 'nba-sas', name: 'San Antonio Spurs', shortName: 'Spurs', abbr: 'SAS' },
  { id: 'nba-tor', name: 'Toronto Raptors', shortName: 'Raptors', abbr: 'TOR' },
  { id: 'nba-uta', name: 'Utah Jazz', shortName: 'Jazz', abbr: 'UTA' },
  { id: 'nba-was', name: 'Washington Wizards', shortName: 'Wizards', abbr: 'WAS' },
];

const BY_ID = new Map(NBA_TEAMS.map((team) => [team.id, team]));

export function getTeam(id: string): Team | undefined {
  return BY_ID.get(id);
}

/** Shows the team name, or the raw ID if the team is unknown. */
export function teamName(id: string): string {
  return getTeam(id)?.name ?? id;
}

export function teamIdFromName(name: string): string | undefined {
  const normalized = name.trim().toLowerCase();
  if (normalized === 'los angeles clippers') return 'nba-lac';
  return NBA_TEAMS.find((team) => [team.name, team.shortName, team.abbr].some((alias) => alias.toLowerCase() === normalized))?.id;
}
