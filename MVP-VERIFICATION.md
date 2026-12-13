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

## December 13 verification with the published ESPN feed

Tested source commit `76ecf8a72f290b4632d3243164f805c7fce006f4` with Node
22.22.3, Yarn 1.22.22 and Chrome for Testing 145.0.7632.6 on macOS arm64.

- Typecheck, 279 tests, the production build and the archive privacy check
  passed. One extension test was skipped. The extracted archive matched the
  production build. Rebuilding produced the same SHA-256,
  `bf5da6ff0c850623b24b9d2702d28f309318a082adf0db26ae042b1302f4ed6d`.
- The clean-profile browser suite passed on the extracted ZIP, including
  two-tab watched changes, pause and resume, one-confirmation reveal, cached
  protection with an unreachable feed, and restart.
- The live extension refreshed 83 ESPN games from the published feed generated
  at `2026-12-13T21:25:56Z`. In two live scoreboard tabs, marking
  `espn:401910090` watched removed blur and marking it unwatched restored blur.
- A recording captured cold navigation to the December 12 NBA scoreboard,
  scrolling 995 px and returning to the top. Protected scores were hidden or
  blurred in the 8 sampled cold-load frames and all 20 sampled frames through
  the scroll and return. The fixture check separately covered dynamically
  inserted scores. A separate fixture test inserted 100 cards, checked all 200
  score cells in one observer callback, and verified that disconnecting the
  observer stopped further callbacks.

[Live scoreboard recording](test-evidence/scoreboard-76ecf8a-cold-load-scroll.webm)

## Verification after the homepage score strip merged

- The ZIP contains the extension from `main` at `1e9bb77`. Typecheck, build,
  archive privacy, and clean-profile browser checks passed. The combined
  suite with this PR's observer test had 294 passing tests and one skip.
- Rebuilding the ZIP under Node 22.22.3 produced the same SHA-256,
  `183610e3ea88143e641d322c0685d433b563984f955df179f579609bc99096fa`.
- With the live 83-game ESPN schedule and saved homepage markup, NBA scores
  blurred, winner hints were hidden, one confirmation revealed the selected
  game, and the college card stayed unchanged. The PR author separately
  confirmed live homepage and NBA-page coverage in #63.
- On the live NBA scoreboard, no protected score was unblurred in the
  19 sampled cold-load frames or the 31 total frames sampled through a
  995 px scroll and return. Watched and unwatched changes worked across two
  live tabs.

## Before release

- [PR #53](https://github.com/cis3296-F26-Applebaum-Nguyen/stopspoiling/pull/53)
  deferred dedicated NBA game pages. The acceptance checklist now reflects
  that decision. Game-page protection remains follow-up work.
- Review the release evidence and note that ESPN may serve different layouts.
  The live cold-load recording covers the NBA scoreboard. The homepage test
  uses the captured ESPN markup.
- Document the known limitations. Video thumbnails, Top Performers, and Last
  Play text can still reveal results. Switching from TheSportsDB to ESPN
  uses new game IDs, so previously saved watched marks do not carry over.
- Record the final source commit, test results, and verified ZIP location.
