# MVP verification for #37

## December 12 baseline

- Source commit `924dc423d945f523215870e06107216273b9bde6` from `main`.
- macOS arm64, Node 22.22.3, Yarn 1.22.22, Chrome for Testing 145.0.7632.6.
- Typecheck, workspace tests, production build, and extension privacy check
  passed. The workspace suite ran 231 passing tests and skipped one extension test.
- `yarn zip` produced `apps/extension/.output/stopspoilingextension-0.0.0-chrome.zip`.
  The extracted files matched the production build, passed the extension
  privacy check, and loaded in a clean browser profile. Rebuilding produced
  the same archive SHA-256 under Node 22.22.3,
  `09d025ad321421c2c2eea39922096242d9b3bea59352d43c9a816f6aa0933e95`.
  Node 26 produced different ZIP bytes with identical extracted files.

## Browser checks

| Check | Result |
| --- | --- |
| Controlled scoreboard and schedule | Selecting a team hid both scores. Mark watched and mark unwatched updated both tabs. New scoreboard content was picked up. No fixture scores appeared in the popup. |
| Pause, reveal, and protection window | Site and global pause/resume updated both tabs. Keyboard reveal required confirmation, stayed local to one score and tab, and cleared after reload. Changing the window updated existing tabs. |
| Unreachable schedule and restart | An empty cache showed **Spoilers Ahead!**. Failed refresh with a good cache preserved protection. Team selection, watched state, and the three-hour alarm survived a browser restart. |
| Permissions, storage, and requests | The build requested `storage` and `alarms`, used ESPN-only content scripts, and allowed the GitHub Pages schedule host. The exercised flows stored only schedule data, refresh metadata, settings, and watched game IDs. Observed extension HTTP requests were for `schedule.json` and carried no cookies or referrer. |
| Published feed and live ESPN | The real extension refreshed 23 games from the published feed generated at `2026-12-12T23:25:26Z`. Two matching score elements blurred on the live NBA scoreboard. Watched and unwatched changes updated both live tabs. |

## Integrated score-flash build

- Rebuilt after #54 merged into `main` at `777120c`. Typecheck, 239 tests
  with one skip, the production build, and the extracted archive privacy
  check passed.
- Two builds under Node 22.22.3 produced the same archive SHA-256,
  `a005f595346ff85ea31d047ef5effdb882c5f394e8fc769d5483b3db0db8b8bc`.
- The clean-profile integration check passed. It sampled the computed styles
  of scores visible in the viewport during the first fixture navigation and
  after scrolling to a newly inserted score block. In both cases the scores
  were hidden or blurred in all three sampled frames.
- With the still-published TheSportsDB schedule, four matching score elements
  blurred on the live NBA scoreboard. Watched and unwatched changes passed
  across two live tabs.

## Before release

- After #61 lands, verify quarter scores on the live scoreboard and update the
  browser test to expect confirmation to reveal all scores for the selected game.
  The same review identifies video thumbnails, Top Performers, and Last Play
  text as remaining spoiler surfaces.
- Confirm no visible flash with a live ESPN recording during a cold load and
  fast scrolling. The fixture frame samples cover the tested DOM and timings.
- Recheck live scoreboard coverage after the ESPN schedule source in #58 is
  published. The observed TheSportsDB feed contained 23 games, and the dated
  December 11 scoreboard probe did not demonstrate a protected match. Avoid
  inferring broader coverage from the single successful live match.
- The ESPN adapter documentation identifies NBA game pages as a follow-up to
  #53. The current checklist includes game pages in REQ-1.3. Confirm launch
  scope with the feature owner before marking that row complete.
- Record the final commit, browser version, live test results, known limitations,
  and verified ZIP location. The baseline archive is for integration testing.
