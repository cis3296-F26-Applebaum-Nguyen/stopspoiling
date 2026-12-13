import { collectEvents, type CollectDeps } from "./collect.js";
import type { Config } from "./config.js";
import { collectEspnEvents, normalizeEspnEvents } from "./espn.js";
import { normalizeEvents, type NormalizeResult, type Skipped } from "./normalize.js";
import type { Schedule } from "./schedule-types.js";
import { ValidationError } from "./validate-output.js";
import { writeScheduleAtomically } from "./write.js";

export type RunDeps = CollectDeps;

export interface RunSummary {
  fetched: number;
  written: number;
  skipped: Skipped[];
  warnings: string[];
  outputPath: string;
}

async function collectGames(cfg: Config, deps: RunDeps): Promise<NormalizeResult & { fetched: number; warnings: string[] }> {
  if (cfg.provider === "espn") {
    const { events, warnings } = await collectEspnEvents(cfg, deps);
    return { ...normalizeEspnEvents(events), fetched: events.length, warnings };
  }
  const { events, warnings } = await collectEvents(cfg, deps);
  return { ...normalizeEvents(events), fetched: events.length, warnings };
}

export async function runUpdate(cfg: Config, deps: RunDeps = {}): Promise<RunSummary> {
  const { games, skipped, fetched, warnings } = await collectGames(cfg, deps);
  if (games.length === 0) {
    throw new ValidationError([
      `no usable games found (provider returned ${fetched} events); refusing to replace the previous file`,
    ]);
  }
  const now = deps.now?.() ?? new Date();
  const schedule: Schedule = {
    schemaVersion: 1,
    league: "NBA",
    generatedAt: `${now.toISOString().slice(0, 19)}Z`,
    games,
  };
  await writeScheduleAtomically(cfg.outputPath, schedule);
  return { fetched, written: games.length, skipped, warnings, outputPath: cfg.outputPath };
}