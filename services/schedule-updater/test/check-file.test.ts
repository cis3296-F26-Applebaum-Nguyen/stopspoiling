import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkScheduleFile } from "../src/check-file.js";

const valid = {
  schemaVersion: 1,
  league: "NBA",
  generatedAt: "2026-12-11T20:00:00Z",
  games: [
    {
      id: "tsdb:2601914",
      league: "NBA",
      homeTeamId: "nba-phi",
      awayTeamId: "nba-por",
      startTimeUtc: "2026-12-12T00:00:00Z",
      status: "scheduled",
    },
  ],
};

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "check-file-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function fileWith(text: string): Promise<string> {
  const path = join(dir, "schedule.json");
  await writeFile(path, text, "utf8");
  return path;
}

describe("checkScheduleFile", () => {
  it("accepts a valid schedule", async () => {
    expect(await checkScheduleFile(await fileWith(JSON.stringify(valid)))).toEqual([]);
  });

  it("reports a missing file", async () => {
    const problems = await checkScheduleFile(join(dir, "nope.json"));
    expect(problems[0]).toMatch(/cannot read/);
  });

  it("rejects text that is not JSON", async () => {
    expect(await checkScheduleFile(await fileWith("<html>404</html>"))).toEqual(["the file is not valid JSON"]);
  });

  it("applies the updater's validation rules", async () => {
    const withScore = { ...valid, games: [{ ...valid.games[0], homeScore: 101 }] };
    const problems = await checkScheduleFile(await fileWith(JSON.stringify(withScore)));
    expect(problems.join(" ")).toMatch(/not an allowed field/);
  });

  it("rejects a file that contains the API key, without printing the key", async () => {
    const secret = "sk-very-secret-key";
    const leaked = { ...valid, note: secret };
    const problems = await checkScheduleFile(await fileWith(JSON.stringify(leaked)), [secret]);
    expect(problems.some((p) => p.includes("secret value"))).toBe(true);
    expect(problems.join(" ")).not.toContain(secret);
  });

  it("does not search for short keys that would match game IDs", async () => {
    expect(await checkScheduleFile(await fileWith(JSON.stringify(valid)), ["2601"])).toEqual([]);
  });
});
