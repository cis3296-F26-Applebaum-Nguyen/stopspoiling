import assert from "node:assert/strict";
import test from "node:test";
import {
  isInsideProtectionWindow,
  isGameProtected,
  getSpoilerReason,
  matchSpoiler,
  getNextProtectionChange,
} from "../src/index.ts";


const start = Date.parse("2026-12-01T00:00:00Z");

test("does not protect a game one millisecond before start", () => {
  assert.equal(isInsideProtectionWindow(start, start - 1), false);
});

test("protects a game exactly at its scheduled start", () => {
  assert.equal(isInsideProtectionWindow(start, start), true);
});

const hour = 60 * 60 * 1000;

test("is inside the default window one millisecond before expiry", () => {
  assert.equal(isInsideProtectionWindow(start, start + 48 * hour - 1), true);
});

test("is outside the default window exactly at expiry", () => {
  assert.equal(isInsideProtectionWindow(start, start + 48 * hour), false);
});

test("uses a custom window when one is supplied", () => {
  assert.equal(isInsideProtectionWindow(start, start + 12 * hour - 1, 12), true);
  assert.equal(isInsideProtectionWindow(start, start + 12 * hour, 12), false);
});

test("protects an unwatched game with a selected team inside the window", () => {
  assert.equal(
    isGameProtected(start, start + hour, {
      watched: false,
      hasSelectedTeam: true,
    }),
    true,
  );
});

test("does not protect a watched game even if a team is selected", () => {
  assert.equal(
    isGameProtected(start, start + hour, {
      watched: true,
      hasSelectedTeam: true,
    }),
    false,
  );
});

test("does not protect an unwatched game if neither team is selected", () => {
  assert.equal(
    isGameProtected(start, start + hour, {
      watched: false,
      hasSelectedTeam: false,
    }),
    false,
  );
});

test("does not protect an eligible game when protection is paused globally", () => {
  assert.equal(
    isGameProtected(start, start + hour, {
      watched: false,
      hasSelectedTeam: true,
      pausedGlobally: true,
      pausedForSite: false,
    }),
    false,
  );
});

test("does not protect an eligible game when protection is paused on this site", () => {
  assert.equal(
    isGameProtected(start, start + hour, {
      watched: false,
      hasSelectedTeam: true,
      pausedGlobally: false,
      pausedForSite: true,
    }),
    false,
  );
});

const teamNames = ["Philadelphia 76ers", "Sixers"];

test("does not flag a normal team mention", () => {
  assert.equal(getSpoilerReason("Sixers tickets go on sale Friday", teamNames), null);
});

test("detects a score alongside a team alias", () => {
  assert.equal(getSpoilerReason("Sixers 112–105 Celtics", teamNames), "score");
});

test("detects a result phrase alongside a team alias", () => {
  assert.equal(getSpoilerReason("Sixers beat the Celtics", teamNames), "result");
});

test("ignores a score without a matching team", () => {
  assert.equal(getSpoilerReason("Lakers 112–105 Suns", teamNames), null);
});

const matchup = [["Philadelphia 76ers", "Sixers"], ["Boston Celtics", "Celtics"]];
const earlierGame = { id: "game-1", teams: matchup, isProtected: false };
const laterGame = { id: "game-2", teams: matchup, isProtected: true };
const scoreText = "Sixers 112–105 Celtics";

test("leaves a repeated matchup visible without game context", () => {
  assert.equal(matchSpoiler(scoreText, [earlierGame, laterGame]), null);
});

test("returns the matching game ID and reason when context identifies it", () => {
  assert.deepEqual(matchSpoiler(scoreText, [earlierGame, laterGame], "game-2"), {
    gameId: "game-2",
    reason: "score",
  });
});

const eligible = { watched: false, hasSelectedTeam: true };

test("reevaluates an upcoming eligible game at its scheduled start", () => {
  assert.equal(getNextProtectionChange(start, start - 1, eligible), start);
});

test("reevaluates a protected game at the end of its configured window", () => {
  const end = start + 12 * hour;
  const options = { ...eligible, windowHours: 12 };

  assert.equal(getNextProtectionChange(start, start, options), end);
  assert.equal(getNextProtectionChange(start, end, options), null);
});

test("does not schedule a time check for a game paused on this site", () => {
  assert.equal(
    getNextProtectionChange(start, start - 1, {
      ...eligible,
      pausedForSite: true,
    }),
    null,
  );
});