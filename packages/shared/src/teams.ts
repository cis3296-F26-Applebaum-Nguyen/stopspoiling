// The 30 NBA teams. Favorites, schedules and the engine all use these IDs.
// IDs match #38's team-ids.temp.ts. Fields match #43's temporary teams.ts.

export interface Team {
  /** Stable ID saved in settings and schedules, e.g. "nba-phi". */
  id: string;
  /** Full name, e.g. "Philadelphia 76ers". */
  name: string;
  /** Nickname, e.g. "76ers". */
  shortName: string;
  /** NBA abbreviation, e.g. "PHI". */
  abbr: string;
  /** Other abbreviations ESPN shows, when they differ from abbr, e.g. ["GS"] for "GSW". */
  otherAbbrs?: readonly string[];
  /** Other names fans and headlines use, e.g. ["Sixers"]. Can be empty. */
  aliases: readonly string[];
  /**
   * Other full names the schedule provider may send, for name → ID lookup.
   * e.g. "Los Angeles Clippers" for "LA Clippers".
   */
  providerNames?: readonly string[];
}

export const NBA_TEAMS: readonly Team[] = [
  { id: 'nba-atl', name: 'Atlanta Hawks', shortName: 'Hawks', abbr: 'ATL', aliases: [] },
  { id: 'nba-bos', name: 'Boston Celtics', shortName: 'Celtics', abbr: 'BOS', aliases: ['Celts'] },
  { id: 'nba-bkn', name: 'Brooklyn Nets', shortName: 'Nets', abbr: 'BKN', aliases: [] },
  { id: 'nba-cha', name: 'Charlotte Hornets', shortName: 'Hornets', abbr: 'CHA', aliases: [] },
  { id: 'nba-chi', name: 'Chicago Bulls', shortName: 'Bulls', abbr: 'CHI', aliases: [] },
  { id: 'nba-cle', name: 'Cleveland Cavaliers', shortName: 'Cavaliers', abbr: 'CLE', aliases: ['Cavs'] },
  { id: 'nba-dal', name: 'Dallas Mavericks', shortName: 'Mavericks', abbr: 'DAL', aliases: ['Mavs'] },
  { id: 'nba-den', name: 'Denver Nuggets', shortName: 'Nuggets', abbr: 'DEN', aliases: [] },
  { id: 'nba-det', name: 'Detroit Pistons', shortName: 'Pistons', abbr: 'DET', aliases: [] },
  { id: 'nba-gsw', name: 'Golden State Warriors', shortName: 'Warriors', abbr: 'GSW', otherAbbrs: ['GS'], aliases: ['Dubs'] },
  { id: 'nba-hou', name: 'Houston Rockets', shortName: 'Rockets', abbr: 'HOU', aliases: [] },
  { id: 'nba-ind', name: 'Indiana Pacers', shortName: 'Pacers', abbr: 'IND', aliases: [] },
  {
    id: 'nba-lac',
    name: 'LA Clippers',
    shortName: 'Clippers',
    abbr: 'LAC',
    aliases: ['Clips'],
    providerNames: ['Los Angeles Clippers'],
  },
  { id: 'nba-lal', name: 'Los Angeles Lakers', shortName: 'Lakers', abbr: 'LAL', aliases: ['LA Lakers'] },
  { id: 'nba-mem', name: 'Memphis Grizzlies', shortName: 'Grizzlies', abbr: 'MEM', aliases: ['Grizz'] },
  { id: 'nba-mia', name: 'Miami Heat', shortName: 'Heat', abbr: 'MIA', aliases: [] },
  { id: 'nba-mil', name: 'Milwaukee Bucks', shortName: 'Bucks', abbr: 'MIL', aliases: [] },
  { id: 'nba-min', name: 'Minnesota Timberwolves', shortName: 'Timberwolves', abbr: 'MIN', aliases: ['Wolves'] },
  { id: 'nba-nop', name: 'New Orleans Pelicans', shortName: 'Pelicans', abbr: 'NOP', otherAbbrs: ['NO'], aliases: ['Pels'] },
  { id: 'nba-nyk', name: 'New York Knicks', shortName: 'Knicks', abbr: 'NYK', otherAbbrs: ['NY'], aliases: [] },
  { id: 'nba-okc', name: 'Oklahoma City Thunder', shortName: 'Thunder', abbr: 'OKC', aliases: [] },
  { id: 'nba-orl', name: 'Orlando Magic', shortName: 'Magic', abbr: 'ORL', aliases: [] },
  { id: 'nba-phi', name: 'Philadelphia 76ers', shortName: '76ers', abbr: 'PHI', aliases: ['Sixers'] },
  { id: 'nba-phx', name: 'Phoenix Suns', shortName: 'Suns', abbr: 'PHX', aliases: [] },
  { id: 'nba-por', name: 'Portland Trail Blazers', shortName: 'Trail Blazers', abbr: 'POR', aliases: ['Blazers'] },
  { id: 'nba-sac', name: 'Sacramento Kings', shortName: 'Kings', abbr: 'SAC', aliases: [] },
  { id: 'nba-sas', name: 'San Antonio Spurs', shortName: 'Spurs', abbr: 'SAS', otherAbbrs: ['SA'], aliases: [] },
  { id: 'nba-tor', name: 'Toronto Raptors', shortName: 'Raptors', abbr: 'TOR', aliases: ['Raps'] },
  { id: 'nba-uta', name: 'Utah Jazz', shortName: 'Jazz', abbr: 'UTA', otherAbbrs: ['UTAH'], aliases: [] },
  { id: 'nba-was', name: 'Washington Wizards', shortName: 'Wizards', abbr: 'WAS', otherAbbrs: ['WSH'], aliases: ['Wiz'] },
];

const BY_ID = new Map(NBA_TEAMS.map((team) => [team.id, team]));

const BY_FULL_NAME = new Map(
  NBA_TEAMS.flatMap((team) =>
    [team.name, ...(team.providerNames ?? [])].map((name) => [name.toLowerCase(), team.id] as const),
  ),
);

/** Lowercase, trimmed, with runs of spaces (including non-breaking ones) made single. */
function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Every label a page may show for one team, in one list. */
export function teamLabelsFor(team: Team): string[] {
  return [
    team.name,
    ...(team.providerNames ?? []),
    team.shortName,
    ...team.aliases,
    team.abbr,
    ...(team.otherAbbrs ?? []),
  ];
}

// Label → ID. A label two teams share would be dropped (none do today; a test checks).
const BY_LABEL = (() => {
  const map = new Map<string, string | null>();
  for (const team of NBA_TEAMS) {
    for (const label of teamLabelsFor(team)) {
      const key = normalizeLabel(label);
      const seen = map.get(key);
      map.set(key, seen === undefined || seen === team.id ? team.id : null);
    }
  }
  return map;
})();

export function getTeam(id: string): Team | undefined {
  return BY_ID.get(id);
}

/** True if the ID is one of the 30 NBA teams. */
export function isTeamId(id: unknown): id is string {
  return typeof id === 'string' && BY_ID.has(id);
}

/** Shows the team name, or the raw ID if the team is unknown. */
export function teamName(id: string): string {
  return getTeam(id)?.name ?? id;
}

/**
 * Looks up a team ID from a full team name, ignoring case and outer spaces.
 * Drop-in for #38's teamIdFromName() in team-ids.temp.ts.
 */
export function teamIdFromName(name: string | null | undefined): string | undefined {
  if (!name) return undefined;
  return BY_FULL_NAME.get(name.trim().toLowerCase());
}

/**
 * Looks up a team ID from one team label as ESPN shows it: full name, nickname,
 * alias or abbreviation (NBA or ESPN style). Ignores case and extra spaces.
 * The whole label must match, so "LA", "Los" or "Celtics win" return undefined.
 * For reading team names off page elements (#33), not for searching free text.
 */
export function teamIdFromLabel(label: string | null | undefined): string | undefined {
  if (!label) return undefined;
  return BY_LABEL.get(normalizeLabel(label)) ?? undefined;
}

/**
 * Every name a page might use for a team: full name, nickname and aliases.
 * Pass this to the engine's getSpoilerReason(text, teamNames).
 * Abbreviations are left out because they match too much on their own.
 */
export function teamNamesFor(id: string): string[] {
  const team = getTeam(id);
  if (!team) return [];
  return [team.name, team.shortName, ...team.aliases];
}
