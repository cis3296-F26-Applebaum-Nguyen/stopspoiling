# ESPN Score Protection

StopSpoiling currently supports NBA score areas on these ESPN page types:

- NBA scoreboard pages containing `Scoreboard` or `ScoreCell` game blocks.
- NBA team pages when games use the same scoreboard components.

## How matching works

The ESPN content script reads the two team names and the two score elements from each game block. Team names may be full names, nicknames, abbreviations, or known aliases.

The script then finds the matching game in the cached schedule and asks the shared engine whether that game is protected. The page layout already says which two elements are the scores, so no text matching is needed. This also covers the score strip at the top of ESPN pages, which shows abbreviations such as `MIA` and `GS`.

Only the score elements are blurred: the two final scores and, on the scoreboard, the quarter scores (`ScoreboardScoreCell__Value`), since those add up to the final score. Quarter scores are not used for matching. Every blurred score gets the same color, because ESPN grays out the loser's scores and that would show through the blur. The arrow ESPN puts next to the winner of a finished game (`ScoreboardScoreCell__WinnerIcon`, `ScoreCell__WinnerIcon`) is hidden too. Links, team names, buttons, headlines, and unrelated team mentions remain usable.

Scoreboard games carry ESPN's game id in the section `id`, and every layout has it in the game link (`/nba/game/_/gameId/<id>` or `?gameId=<id>`). If these disagree, the block has no id. When the schedule comes from ESPN's feed, its game ids are `espn:<id>`, so a block is matched by id only, as long as its teams agree. This tells repeated matchups apart even where the card shows no date, such as the score strip on `/nba/scoreboard`. A block whose id isn't in the schedule is not a scheduled game and is left alone.

With a TheSportsDB schedule (`tsdb:` ids) the ESPN id can't be used, so blocks are matched by team names. When the same teams play more than once, the displayed game date is used to select the correct schedule game. If there is not enough information to identify one game safely, StopSpoiling leaves the score unchanged instead of guessing.

NBA game pages (`/nba/game/_/gameId/...`) are not covered yet: ESPN uses different class names there. That is a follow-up.

## Live updates

The page is reevaluated when:

- ESPN adds or changes page content.
- The cached schedule changes.
- Favorite teams change.
- A game is marked watched or unwatched.
- Global or site pause settings change.
- The spoiler window changes.
- A game reaches its start time or the end of its protection window.

The observer ignores StopSpoiling's own blur attributes to prevent update loops. Multiple quick page changes are combined into one scan.

## Temporary reveal

Protected scores use the `data-ss-blurred` attribute. The temporary-reveal feature can remove that attribute and add `data-ss-revealed`. One confirm reveals every blurred score of that game on the page (final and quarter scores) and its winner arrow. A revealed score is not blurred again during the current page visit, unless ESPN reuses the element for a different game.

## Automated tests

The local fixtures in `tests/espn.test.ts` cover:

- Scoreboard layouts, including abbreviations such as `MIA` and `GS`.
- Quarter scores on the scoreboard.
- The winner arrow and the grayed-out loser's scores on finished games.
- Team names and scores in separate elements.
- Protected and watched games.
- Unselected teams and unrelated team mentions.
- Repeated matchups, by date and by ESPN game id.
- Setting changes.
- Temporary reveal.
- Content added after page load.
- Observer loop and duplicate-update prevention.

Run the tests with:

```bash
yarn workspace @stopspoiling/extension test -- espn.test.ts
```
