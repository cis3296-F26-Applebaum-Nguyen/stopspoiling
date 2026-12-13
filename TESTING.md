# MVP acceptance checklist

Every requirement in [Features and Requirements](documentation/docs/requirements/features-and-requirements.md),
turned into a check. The MVP is ready when every row passes on a release build
loaded in a clean Chrome profile (#37).

- **Owner** is the issue that builds the behavior. Its owner supplies feature tests and fixes defects.
- **How** says whether the check is automated in CI or done by hand.
- Use a real ESPN NBA page for manual checks, plus the saved ESPN pages from #33 where noted.

## Automated in CI

CI runs these on every pull request (`.github/workflows/typecheck.yml`):

| Check | Command |
| --- | --- |
| Types | `yarn typecheck` |
| Unit and feature tests | `yarn test` |
| Production build | `yarn build` |
| Privacy and permissions of the built extension | `yarn check:extension` |

`yarn check:extension` fails if the built extension:

- asks for a permission other than `storage` or `alarms`
- can reach a host other than the GitHub Pages schedule
- runs its content script outside `espn.com`
- exposes packaged files through `web_accessible_resources`
- contains a TheSportsDB API URL or key, a `.env` file or a source map
- mentions a URL host that isn't on the allowlist in `scripts/check-extension.mjs`

Changing those allowlists should be a deliberate part of the PR that needs it.

## Watch-list (FEAT-1)

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| REQ-1.1 | Add an NBA team in the popup. Close and reopen the popup: the team is still there. | #30, #26 | Manual |
| REQ-1.2 | Remove that team. Its games stop being protected on an open ESPN tab. | #30, #33 | Manual |
| REQ-1.3 | With a followed team's game inside the window, its scores blur on the ESPN NBA scoreboard, team pages that use the same components, and the NBA cards in the homepage and NBA landing-page score strip. Other teams' scores and page links stay usable. | #33, #62 | Manual + saved pages |
| REQ-1.4 | A game is protected from its start time until 48 hours later, unless marked watched. At 48 hours the score shows without a reload. | #32, #33 | Unit tests + manual |
| REQ-1.5 | Change the no-spoiler window. Protection on open tabs follows the new window. | #26 (setting); UI owner not assigned | Manual |
| REQ-1.6 | The popup shows each followed team's previous and next game and whether it's blurred or watched. No score or result text appears anywhere in the popup. | #30 | Feature tests + manual |

Dedicated NBA game pages are a follow-up from [PR #53](https://github.com/cis3296-F26-Applebaum-Nguyen/stopspoiling/pull/53). They use different layouts. See [ESPN support](apps/extension/ESPN-SUPPORT.md) for the covered layouts.

## Watched games (FEAT-2)

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| REQ-2.1 | Mark a game watched, then unwatched, from the popup. The choice survives closing the popup and restarting Chrome. | #31 | `dashboard.test.tsx`, then by hand for the Chrome restart |
| REQ-2.2 | With two ESPN tabs open, mark a game watched. Its score shows in both tabs without a reload. Other protected games stay blurred. | #31, #33 | Manual |
| REQ-2.3 | Mark it unwatched. Both tabs blur it again without a reload. | #31, #33 | Manual |

## Schedule (FEAT-3)

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| REQ-3.1 | The popup lists previous and next games for followed teams from the published schedule. | #30, #27 | Manual |
| REQ-3.2 | A refresh alarm runs every 3 hours and still exists after the service worker restarts. | #27 | Feature tests + manual |
| REQ-3.3 | The Refresh button loads the latest schedule and shows a loading, done or failed state. | #27 | Manual |

## Reveal one score (FEAT-4)

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| REQ-4.1 | Clicking a blurred score asks for confirmation. Confirming reveals only that game's scores (final and quarter scores) on this page. Cancelling reveals nothing. Works with the keyboard. | #29 | Feature tests + manual |
| REQ-4.2 | After a reveal, the game is not marked watched and other tabs stay blurred. Reloading the page blurs it again. | #29 | Manual |

## Pause (FEAT-5)

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| REQ-5.1 | Pause on the current site, then on all sites. Scores show on open ESPN tabs without a reload. Resume blurs them again. | #29 | Manual |
| REQ-5.2 | After pausing and resuming, followed teams, the window setting and watched games are unchanged. | #29 | Feature tests + manual |

## Non-functional

| ID | Check | Owner | How |
| --- | --- | --- | --- |
| NFR-1 | On a cold load of each supported ESPN page, no protected score is visible at any point. Check with a screen recording or DevTools performance screenshots. Timing numbers alone don't count. | #36 | Manual + saved pages |
| NFR-2 | Scroll fast through a long ESPN page and let it load new content. No protected score becomes visible. | #36 | Manual + saved pages |
| NFR-3 | No browsing history is collected: no `history` or `tabs` permission, and nothing about visited pages is sent anywhere. | #37 | `yarn check:extension` + manual |
| NFR-4 | With DevTools Network open on the service worker, popup and an ESPN tab, the only request the extension makes is for `schedule.json`. | #27, #37 | `yarn check:extension` + manual |
| NFR-5 | `chrome.storage` holds only settings, watched game IDs and the cached schedule. No URLs or page text. Check in the service worker console with `chrome.storage.local.get()` and `chrome.storage.sync.get()`. | #26, #37 | Manual |
| NFR-6 | With a good cached schedule, go offline and refresh. The cached schedule stays and protection keeps working. | #27 | Feature tests + manual |
| NFR-7 | In a fresh profile with the schedule URL unreachable, the popup shows **"Spoilers Ahead!"** and doesn't claim protection is on. | #27 | Feature tests + manual |
| NFR-8 | The API key exists only as a GitHub Actions secret. It isn't in the extension, the repository, the published `schedule.json` or workflow logs. | #35, #37 | `yarn check:extension` + manual |

## Release

| Check | Owner | How |
| --- | --- | --- |
| `yarn zip` from a clean clone produces the release zip. Its contents match `apps/extension/.output/chrome-mv3`, with no settings, keys or dependencies. | #37 | Manual |
| Unzip into a new folder, load it in a clean Chrome profile, and run every manual check above against the published schedule. | #37 | Manual |
| Record the tested commit, Chrome version, results and known limitations in the release notes. | #37 | Manual |

### Repeatable browser integration check

Build with the Node version in `.nvmrc` and the Yarn version in `package.json`.
From a clean checkout, run:

```sh
yarn install --frozen-lockfile
yarn typecheck
yarn test
yarn build
yarn check:extension
yarn zip

verify_dir="$(mktemp -d)"
unzip -q apps/extension/.output/*-chrome.zip -d "$verify_dir/extension"
diff -r apps/extension/.output/chrome-mv3 "$verify_dir/extension"
yarn check:extension "$verify_dir/extension"
shasum -a 256 apps/extension/.output/*-chrome.zip

npm install --prefix "$verify_dir/tools" playwright@1.58.2
export PLAYWRIGHT_BROWSERS_PATH="$verify_dir/browsers"
"$verify_dir/tools/node_modules/.bin/playwright" install chromium --no-shell
node scripts/verify-mvp-browser.mjs \
  "$verify_dir/extension" "$verify_dir/tools/node_modules/playwright/index.mjs"
```

The script installs the extracted extension in a temporary Chrome for Testing
profile. It serves a controlled schedule and ESPN scoreboard, exercises the
popup across two tabs, samples score styles on load and when scrolling to
newly inserted scores, simulates an unreachable feed, and restarts the browser
with the same profile. It checks the storage keys and the extension's observed
HTTP requests. Playwright is installed outside the repository, and the script
removes its disposable profile after the run.

Rerun the checklist with the published schedule and real ESPN layouts before
release. For the live check, use a team with a recent game present in both the
schedule and the page. A working popup or a synthetic fixture cannot establish
coverage of today's games or prove that a score never flashed.

### Demo

1. Extract the ZIP and choose **Load unpacked** in `chrome://extensions`.
2. Open two tabs on the NBA scoreboard. In the popup, refresh the schedule and
   add a team with a recent game visible on the scoreboard.
3. Show that the game is blurred in both tabs. Mark it watched in the popup,
   then unwatched, and show both tabs restore protection.
4. Reveal the game's scores after confirming. Reload the tab to restore
   protection, and show that the other tab stayed blurred.
