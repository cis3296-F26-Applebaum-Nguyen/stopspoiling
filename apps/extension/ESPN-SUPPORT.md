# ESPN Score Protection

StopSpoiling currently supports NBA score areas on these ESPN page types:

- NBA scoreboard pages containing `Scoreboard` or `ScoreCell` game blocks.
- NBA game pages containing `Gamestrip` or competitor blocks.
- NBA team pages when games use the same scoreboard components.

## How matching works

The ESPN content script reads the two team names and the two score elements from each game block. Team names may be full names, nicknames, abbreviations, or known aliases.

The script then finds the matching game in the cached schedule and sends normalized text such as `76ers 112-108 Celtics` to the shared matching engine.

Only the score elements are blurred. Links, team names, buttons, headlines, and unrelated team mentions remain usable.

When the same teams play more than once, the displayed game date is used to select the correct schedule game. If there is not enough information to identify one game safely, StopSpoiling leaves the score unchanged instead of guessing.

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

Protected scores use the `data-ss-blurred` attribute. The temporary-reveal feature can remove that attribute and add `data-ss-revealed`. A revealed score is not blurred again during the current page visit.

## Automated tests

The local fixtures in `tests/espn.test.ts` cover:

- Scoreboard and game-page layouts.
- Team names and scores in separate elements.
- Protected and watched games.
- Unselected teams and unrelated team mentions.
- Repeated matchups.
- Setting changes.
- Temporary reveal.
- Content added after page load.
- Observer loop and duplicate-update prevention.

Run the tests with:

```bash
yarn workspace @stopspoiling/extension test -- espn.test.ts