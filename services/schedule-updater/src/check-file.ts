import { readFile } from "node:fs/promises";
import { findProblems } from "./validate-output.js";

/** Shorter secrets (like the public test key "123") would match ordinary game IDs, so they are not searched for. */
const MIN_SECRET_LENGTH = 8;

/**
 * Checks a schedule file before it is published (#35): valid JSON, the same rules the updater
 * uses, and no secret anywhere in the text. Returns a list of problems; empty means OK.
 * Problems never include a secret's value.
 */
export async function checkScheduleFile(path: string, secrets: string[] = []): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    return [`cannot read ${path}: ${(err as NodeJS.ErrnoException).code ?? "unknown error"}`];
  }
  const problems: string[] = [];
  for (const secret of secrets) {
    if (secret.length >= MIN_SECRET_LENGTH && text.includes(secret)) {
      problems.push("the file contains a secret value (the API key); refusing to publish it");
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [...problems, "the file is not valid JSON"];
  }
  return [...problems, ...findProblems(parsed)];
}

// Command: tsx src/check-file.ts <path>. Exit 0 when valid, 4 when not (same code as a validation failure).
if (process.argv[1]?.endsWith("check-file.ts")) {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: yarn workspace @stopspoiling/schedule-updater run validate-file <path-to-schedule.json>");
    process.exitCode = 2;
  } else {
    const secrets = [process.env.THESPORTSDB_API_KEY?.trim() ?? ""];
    const problems = await checkScheduleFile(path, secrets);
    if (problems.length === 0) {
      const { games } = JSON.parse(await readFile(path, "utf8")) as { games: unknown[] };
      console.log(`OK: ${path} is a valid schedule with ${games.length} games.`);
    } else {
      console.error(`FAILED: ${path} must not be published:\n - ${problems.slice(0, 20).join("\n - ")}`);
      process.exitCode = 4;
    }
  }
}
