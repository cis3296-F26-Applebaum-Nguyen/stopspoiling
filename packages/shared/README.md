# @stopspoiling/shared

One format for games, teams and settings, used by every package (#26). Pure TypeScript: no DOM or Chrome APIs. The Chrome storage code is in `apps/extension/lib/extension-storage.ts`.

| File | What's in it |
| --- | --- |
| `src/schedule.ts` | `Schedule`, `ScheduleGame` (alias `Game`), `GameStatus`, `validateSchedule()`, `findScheduleProblems()`, `toUtcTime()` |
| `src/teams.ts` | `NBA_TEAMS` (all 30, IDs like `nba-phi`), `getTeam()`, `teamName()`, `teamIdFromName()`, `teamIdFromLabel()`, `teamNamesFor()` |
| `src/settings.ts` | `Settings`, `LocalState`, `DEFAULT_SETTINGS`, `STORAGE_KEYS`, `withSettingsDefaults()`, `cleanSettingsPatch()`, `isPaused()` |
| `src/samples.ts` | `makeSampleSchedule(now)` and the matching favorites and watched IDs, for offline work and tests |

## The rules

- **Game IDs** are provider-based (`tsdb:2601914`), so they stay the same if the start time moves.
- **Team IDs** are `nba-` plus the abbreviation (`nba-phi`). Settings save team IDs only.
- **Times** are UTC and written exactly like `2026-11-24T00:30:00Z` (no milliseconds). Use `toUtcTime(date)`.
- **The schedule never has scores or results.** The validator rejects any game field that isn't in `ScheduleGame`.
- **An empty `games` array is a valid schedule.** It means "no games", not "download failed".
- **Settings** (`favoriteTeamIds`, `spoilerWindowHours`, `pausedGlobally`, `pausedSites`) go in `chrome.storage.sync`. The schedule, refresh status and `watchedGameIds` go in `chrome.storage.local`. Each value has its own key (`STORAGE_KEYS`).
- The spoiler window is a whole number of hours from 1 to 168 (default 48). 168 is the 7 days of past games the updater keeps.

## Examples

### Schedule updater (`services/schedule-updater`)

The updater's three temporary files map straight onto these exports:

```ts
// was ./schedule-types.js
import type { Schedule, ScheduleGame, GameStatus } from '@stopspoiling/shared';
// was ./team-ids.temp.js
import { teamIdFromName } from '@stopspoiling/shared';
// was ./validate-output.js (findProblems / assertValidSchedule / ValidationError)
import { findScheduleProblems, validateSchedule, ScheduleValidationError } from '@stopspoiling/shared';

const schedule = validateSchedule(candidate); // throws ScheduleValidationError listing every problem
```

### ESPN scoreboard (#33)

```ts
import { teamIdFromLabel } from '@stopspoiling/shared';

// One team label read off a game card. Full names, nicknames, aliases and
// abbreviations (NBA "GSW" or ESPN "GS") all work. The whole label must match.
teamIdFromLabel('76ers'); // 'nba-phi'
teamIdFromLabel('LAL'); // 'nba-lal'
teamIdFromLabel('LA'); // undefined: could be either LA team
```

Use `teamIdFromName()` only for the schedule provider's full names, and `teamNamesFor()` for searching headlines.

### Engine (`packages/engine`)

```ts
import { teamNamesFor, type ScheduleGame } from '@stopspoiling/shared';
import { getSpoilerReason, isGameProtected } from '@stopspoiling/engine';

const names = [...teamNamesFor(game.homeTeamId), ...teamNamesFor(game.awayTeamId)];
const reason = getSpoilerReason(headline, names); // "Sixers" and "76ers" both count
```

### Extension (popup, background worker, ESPN script)

Use the helpers in `@/lib/extension-storage`. They read and write the keys above and never throw on bad saved data.

```ts
import { isGameProtected } from '@stopspoiling/engine';
import { isPaused } from '@stopspoiling/shared';
import {
  getCachedSchedule,
  getSettings,
  getWatchedGameIds,
  saveSchedule,
  setGameWatched,
  updateSettings,
  watchSettings,
} from '@/lib/extension-storage';

// Popup: change one setting; the others are left alone.
await updateSettings({ pausedGlobally: true });
await setGameWatched('tsdb:2601914', true);

// Background worker (#27): validates, then saves the schedule and refresh time together.
await saveSchedule(await response.json());

// ESPN script (#33): decide, and update when settings change.
const settings = await getSettings();
const protectedNow =
  !isPaused(settings, location.hostname) &&
  isGameProtected(Date.parse(game.startTimeUtc!), Date.now(), {
    watched: (await getWatchedGameIds()).includes(game.id),
    hasSelectedTeam: settings.favoriteTeamIds.some((id) => id === game.homeTeamId || id === game.awayTeamId),
    windowHours: settings.spoilerWindowHours,
  });
const stop = watchSettings((next) => reapplyProtection(next));
```

### Sample data

```ts
import { makeSampleSchedule, SAMPLE_FAVORITE_TEAM_IDS, SAMPLE_WATCHED_GAME_IDS } from '@stopspoiling/shared';

const schedule = makeSampleSchedule(new Date());
// With favorites ["nba-phi"] and the sample watched IDs, only SAMPLE_GAME_IDS.recent is protected.
// It also covers an expired game, an upcoming game, a postponed game, another team's game,
// and a watched game between the same two teams as the protected one.
```

## Changing a format

Change it here, in its own PR, and update the tests in `packages/shared/test/`. Every package builds against these types, so tag the owners of the updater, engine and extension.
