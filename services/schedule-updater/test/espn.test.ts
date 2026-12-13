import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";
import {
  collectEspnEvents,
  ESPN_SCOREBOARD_URL,
  espnStatusOf,
  fetchEspnDay,
  normalizeEspnEvents,
  type EspnEvent,
} from "../src/espn.js";
import { ProviderError } from "../src/provider.js";
import { runUpdate } from "../src/run.js";
import { findProblems } from "../src/validate-output.js";
import { failure, json, recordSleeps, sequence, testConfig, thrown, withTempDir } from "./helpers.js";

/** A real ESPN response for Dec 10, 2026 (13 final games, with scores), trimmed. */
async function savedDay(): Promise<{ events: EspnEvent[] }> {
  const text = await readFile(new URL("./fixtures/espn-scoreboard-2026-12-10.json", import.meta.url), "utf8");
  return JSON.parse(text);
}

/** An ESPN event with made-up scores, so tests can check the scores never leak. */
function espnEvent(over: Partial<EspnEvent> = {}, home = "PHI", away = "BOS"): EspnEvent {
  return {
    id: "401900001",
    date: "2026-12-13T00:30Z",
    status: { type: { name: "STATUS_FINAL" } },
    competitions: [
      {
        date: "2026-12-13T00:30Z",
        timeValid: true,
        competitors: [
          { homeAway: "home", score: "777", winner: true, team: { abbreviation: home, displayName: "x" } },
          { homeAway: "away", score: "888", winner: false, team: { abbreviation: away, displayName: "y" } },
        ],
      },
    ],
    ...over,
  };
}

describe("normalizeEspnEvents", () => {
  it("turns a real ESPN day into games with no scores", async () => {
    const { events } = await savedDay();
    const { games, skipped } = normalizeEspnEvents(events);
    expect(skipped).toEqual([]);
    expect(games).toHaveLength(13);
    expect(games[0]).toEqual({
      id: "espn:401937107",
      league: "NBA",
      homeTeamId: "nba-cha",
      awayTeamId: "nba-nyk",
      startTimeUtc: "2026-12-11T00:00:00Z",
      status: "scheduled",
    });
    const schedule = { schemaVersion: 1, league: "NBA", generatedAt: "2026-12-12T00:00:00Z", games };
    expect(findProblems(schedule)).toEqual([]);
    const text = JSON.stringify(schedule);
    expect(text).not.toMatch(/score|winner|final/i);
  });

  it("maps ESPN's own abbreviations (GS, NY, NO, UTAH, WSH)", async () => {
    const { games } = normalizeEspnEvents((await savedDay()).events);
    const teams = new Set(games.flatMap((g) => [g.homeTeamId, g.awayTeamId]));
    for (const id of ["nba-gsw", "nba-nyk", "nba-nop", "nba-uta", "nba-was", "nba-lac"]) {
      expect(teams).toContain(id);
    }
  });

  it("falls back to the full team name when the abbreviation is unknown", () => {
    const ev = espnEvent();
    ev.competitions![0].competitors![0].team = { abbreviation: "???", displayName: "Philadelphia 76ers" };
    expect(normalizeEspnEvents([ev]).games[0].homeTeamId).toBe("nba-phi");
  });

  it("never copies scores, even made-up ones", () => {
    const text = JSON.stringify(normalizeEspnEvents([espnEvent()]));
    expect(text).not.toContain("777");
    expect(text).not.toContain("888");
  });

  it("keeps postponed and canceled games, with no start time when it is to be decided", () => {
    const tbd = (id: string, name: string) =>
      espnEvent({
        id,
        status: { type: { name } },
        competitions: [{ ...espnEvent().competitions![0], timeValid: false }],
      });
    const { games } = normalizeEspnEvents([tbd("1", "STATUS_POSTPONED"), tbd("2", "STATUS_CANCELED")]);
    expect(games.map((g) => [g.id, g.status, g.startTimeUtc])).toEqual([
      ["espn:1", "postponed", null],
      ["espn:2", "canceled", null],
    ]);
  });

  it("skips a scheduled game whose time is to be decided", () => {
    const ev = espnEvent({ competitions: [{ ...espnEvent().competitions![0], timeValid: false }] });
    expect(normalizeEspnEvents([ev]).skipped).toEqual([{ eventId: "401900001", reason: "no usable start time" }]);
  });

  it("skips unknown teams (e.g. the All-Star game) and bad IDs", () => {
    const { games, skipped } = normalizeEspnEvents([
      espnEvent({}, "LEB", "GIA"),
      espnEvent({ id: "abc" }),
      espnEvent({ id: null }),
    ]);
    expect(games).toEqual([]);
    expect(skipped.map((s) => s.reason)).toEqual([
      "unknown team: LEB / GIA",
      "missing or invalid event id",
      "missing or invalid event id",
    ]);
  });

  it("drops a game ESPN lists on two days", () => {
    const { games, skipped } = normalizeEspnEvents([espnEvent(), espnEvent()]);
    expect(games).toHaveLength(1);
    expect(skipped).toEqual([{ eventId: "401900001", reason: "duplicate event id" }]);
  });
});

describe("espnStatusOf", () => {
  it("only reports postponed and canceled, never results", () => {
    const of = (name: string) => espnStatusOf({ status: { type: { name } } });
    expect(of("STATUS_POSTPONED")).toBe("postponed");
    expect(of("STATUS_CANCELED")).toBe("canceled");
    expect(of("STATUS_CANCELLED")).toBe("canceled");
    expect(of("STATUS_FINAL")).toBe("scheduled");
    expect(of("STATUS_IN_PROGRESS")).toBe("scheduled");
    expect(espnStatusOf({})).toBe("scheduled");
  });
});

describe("fetchEspnDay", () => {
  it("asks for one day as YYYYMMDD with no key", async () => {
    const { fetchFn, urls } = sequence(json({ events: [] }));
    expect(await fetchEspnDay("2026-12-10", { fetchFn })).toEqual([]);
    expect(urls).toEqual([`${ESPN_SCOREBOARD_URL}?dates=20261210`]);
  });

  it("fails on an unexpected shape", async () => {
    const { fetchFn } = sequence(json({ leagues: [] }));
    const error = await failure(fetchEspnDay("2026-12-10", { fetchFn }));
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.message).toContain('no "events" array');
  });

  it("retries server errors like the other provider", async () => {
    const { fetchFn, urls } = sequence(json({}, 503), json({ events: [] }));
    const { sleep, waits } = recordSleeps();
    await fetchEspnDay("2026-12-10", { fetchFn, sleep });
    expect(urls).toHaveLength(2);
    expect(waits).toEqual([2000]);
  });
});

describe("collectEspnEvents", () => {
  it("makes one request per day in the window, spaced out", async () => {
    const { fetchFn, urls } = sequence(json({ events: [espnEvent()] }));
    const { sleep, waits } = recordSleeps();
    const cfg = testConfig({ provider: "espn", apiKey: "", requestDelayMs: 500 });
    const { events } = await collectEspnEvents(cfg, { fetchFn, sleep, now: () => new Date("2026-12-12T15:00:00Z") });
    expect(urls.map((u) => u.split("dates=")[1])).toEqual(["20261211", "20261212", "20261213"]);
    expect(waits).toEqual([500, 500]);
    expect(events).toHaveLength(3);
  });
});

describe("runUpdate with ESPN", () => {
  it("writes a valid schedule from the saved day, with no scores", async () => {
    const day = await savedDay();
    await withTempDir(async (dir) => {
      const cfg = testConfig({ provider: "espn", apiKey: "", outputPath: join(dir, "schedule.json") });
      const { fetchFn } = sequence(json(day));
      const summary = await runUpdate(cfg, { fetchFn, sleep: recordSleeps().sleep, now: () => new Date("2026-12-11T12:00:00Z") });
      const text = await readFile(cfg.outputPath, "utf8");
      expect(summary.fetched).toBe(39); // 3 days x 13; the repeats are dropped
      expect(summary.written).toBe(13);
      expect(findProblems(JSON.parse(text))).toEqual([]);
      expect(text).not.toMatch(/score|winner/i);
      for (const event of day.events) {
        for (const c of event.competitions![0].competitors!) {
          expect(text).not.toContain(`"${c.score}"`);
        }
      }
    });
  });
});

describe("loadConfig with SCHEDULE_PROVIDER", () => {
  it("needs no key for ESPN and does not keep one", () => {
    expect(loadConfig({ SCHEDULE_PROVIDER: "espn" })).toMatchObject({ provider: "espn", apiKey: "" });
    expect(loadConfig({ SCHEDULE_PROVIDER: " ESPN ", THESPORTSDB_API_KEY: "k" }).apiKey).toBe("");
  });

  it("defaults to TheSportsDB", () => {
    expect(loadConfig({ THESPORTSDB_API_KEY: "k" }).provider).toBe("thesportsdb");
  });

  it("rejects an unknown provider", () => {
    const error = thrown(() => loadConfig({ SCHEDULE_PROVIDER: "nba.com" }));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as Error).message).toContain("SCHEDULE_PROVIDER");
  });
});
