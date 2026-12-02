const MS_PER_HOUR = 60 * 60 * 1000;

export function isInsideProtectionWindow(
  startMs: number,
  nowMs: number,
  windowHours = 48,
): boolean {
  const endMs = startMs + windowHours * MS_PER_HOUR;
  return nowMs >= startMs && nowMs < endMs;
}

export function isGameProtected(
  startMs: number,
  nowMs: number,
  options: {
    watched: boolean;
    hasSelectedTeam: boolean;
    pausedGlobally?: boolean;
    pausedForSite?: boolean;
    windowHours?: number;
  },
): boolean {
  return (
    options.hasSelectedTeam &&
    !options.watched &&
    !options.pausedGlobally &&
    !options.pausedForSite &&
    isInsideProtectionWindow(startMs, nowMs, options.windowHours)
  );
}

export function getSpoilerReason(
  text: string,
  teamNames: readonly string[],
): "score" | "result" | null {
  const mentionsTeam = teamNames.some((name) => {
    const trimmed = name.trim();
    if (!trimmed) return false;

    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(text);
  });

  if (!mentionsTeam) return null;
  if (/\b\d{1,3}\s*[-–—]\s*\d{1,3}\b/.test(text)) return "score";
  if (/\b(wins?|won|beats?|defeats?|lost to|falls? to)\b/i.test(text)) {
    return "result";
  }
  return null;
}

export function matchSpoiler(
  text: string,
  games: readonly {
    id: string;
    teams: readonly (readonly string[])[];
    isProtected: boolean;
  }[],
  gameId?: string,
): { gameId: string; reason: "score" | "result" } | null {
  const candidates = gameId === undefined
    ? games.filter((game) =>
        game.teams.length === 2 &&
        game.teams.every((names) => getSpoilerReason(text, names) !== null),
      )
    : games.filter((game) => game.id === gameId);

  if (candidates.length !== 1) return null;

  const game = candidates[0]!;
  if (!game.isProtected) return null;

  const reason = getSpoilerReason(text, game.teams.flat());
  return reason === null ? null : { gameId: game.id, reason };
}

export function getNextProtectionChange(
  startMs: number,
  nowMs: number,
  options: Parameters<typeof isGameProtected>[2],
): number | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs)) return null;

  const endMs = startMs + (options.windowHours ?? 48) * MS_PER_HOUR;
  if (!Number.isFinite(endMs)) return null;

  if (nowMs < startMs) {
    return isGameProtected(startMs, startMs, options) ? startMs : null;
  }

  return isGameProtected(startMs, nowMs, options) ? endMs : null;
}