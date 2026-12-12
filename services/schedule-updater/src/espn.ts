// ESPN's public NBA scoreboard feed (#56). No key, every game of the day.
// It is unofficial and undocumented, and it includes scores: only the fields
// copied in buildGame() ever reach the schedule.
import { teamIdFromLabel } from "@stopspoiling/shared";
import { windowDates } from "./collect.js";
import type { Config } from "./config.js";
import { buildGame, dedupeAndSort, parseUtc, type Mapped, type NormalizeResult } from "./normalize.js";
import { getJson, ProviderError, type FetchDeps } from "./provider.js";
import type { GameStatus } from "./schedule-types.js";

export const ESPN_SCOREBOARD_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

export interface EspnTeam {
  abbreviation?: string | null;
  displayName?: string | null;
  [key: string]: unknown;
}

export interface EspnCompetitor {
  homeAway?: string | null;
  team?: EspnTeam | null;
  [key: string]: unknown; // score, winner, etc. are never read
}

export interface EspnEvent {
  id?: string | null;
  date?: string | null;
  status?: { type?: { name?: string | null } | null } | null;
  competitions?: Array<{
    date?: string | null;
    timeValid?: boolean | null;
    competitors?: EspnCompetitor[] | null;
    [key: string]: unknown;
  }> | null;
  [key: string]: unknown;
}

export interface EspnCollectDeps extends FetchDeps {
  now?: () => Date;
}

/** One day of games. `date` is YYYY-MM-DD; ESPN wants YYYYMMDD and takes one day per request. */
export async function fetchEspnDay(date: string, deps: FetchDeps = {}): Promise<EspnEvent[]> {
  const day = date.replaceAll("-", "");
  const label = `ESPN scoreboard ?dates=${day}`;
  const body = await getJson(`${ESPN_SCOREBOARD_URL}?dates=${day}`, label, "", deps);
  const events = (body as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) {
    throw new ProviderError(`${label} returned an unexpected shape (no "events" array)`);
  }
  return events as EspnEvent[];
}

/** Every day in the window, one request each. A game can show up on two days; dedupeAndSort drops the repeat. */
export async function collectEspnEvents(
  cfg: Config,
  deps: EspnCollectDeps = {},
): Promise<{ events: EspnEvent[]; warnings: string[] }> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const dates = windowDates(deps.now?.() ?? new Date(), cfg.recentDays, cfg.upcomingDays);
  const events: EspnEvent[] = [];
  for (const [i, date] of dates.entries()) {
    if (i > 0 && cfg.requestDelayMs > 0) await sleep(cfg.requestDelayMs);
    events.push(...(await fetchEspnDay(date, deps)));
  }
  return { events, warnings: [] };
}

export function espnStatusOf(ev: EspnEvent): GameStatus {
  const name = (ev.status?.type?.name ?? "").toUpperCase();
  if (name.includes("POSTPONED")) return "postponed";
  if (name.includes("CANCELED") || name.includes("CANCELLED")) return "canceled";
  return "scheduled"; // in progress and final too: the schedule must not hint at results
}

/** A team from its ESPN abbreviation (GS, NY, UTAH, ...), or its full name if that fails. */
function espnTeamId(team: EspnTeam | null | undefined): string | undefined {
  return teamIdFromLabel(team?.abbreviation) ?? teamIdFromLabel(team?.displayName);
}

function mapEspnEvent(ev: EspnEvent): Mapped {
  const eventId = typeof ev.id === "string" && /^\d+$/.test(ev.id) ? ev.id : null;
  if (!eventId) return { eventId: null, reason: "missing or invalid event id" };

  const competition = ev.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home")?.team;
  const away = competitors.find((c) => c.homeAway === "away")?.team;
  // timeValid false means "time to be decided": no start time rather than a made-up one.
  const startTimeUtc = competition?.timeValid === false ? null : parseUtc(ev.date ?? competition?.date);

  return buildGame(
    `espn:${eventId}`,
    eventId,
    espnTeamId(home),
    espnTeamId(away),
    `${home?.abbreviation ?? "?"} / ${away?.abbreviation ?? "?"}`,
    espnStatusOf(ev),
    startTimeUtc,
  );
}

/** ESPN events → schedule games, with no scores. */
export function normalizeEspnEvents(events: EspnEvent[]): NormalizeResult {
  return dedupeAndSort(events.map(mapEspnEvent));
}
