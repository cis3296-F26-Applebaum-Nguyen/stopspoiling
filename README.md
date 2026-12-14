<div align="center">

# StopSpoiling

A Chrome extension that hides NBA scores on ESPN.com.

</div>

## How it works

**Hide all unwatched scores** is on by default for the ESPN NBA scoreboard
and NBA score strips on the ESPN homepage and NBA landing page. It works for recognized games even
before the schedule downloads. Turn it off in the popup or on the NBA
scoreboard to protect only followed teams and games saved for later.

- **Follow a team** to hide its scores on supported ESPN layouts for 48 hours
  after tipoff by default. Change the window in the popup.
- **Save for later** on the NBA scoreboard to keep a game protected until
  you remove it from the list or mark it watched. Saved games also appear
  in the popup.
- **Reveal score** asks for confirmation and shows that game's scores in the
  current tab until reload. **Mark watched** shows the scores across tabs.
  **Mark unwatched** applies your protection settings again.
- **Pause on this site** and **Pause everywhere** temporarily show scores.
- **Try a practice game** opens Daniel's offline replay with fictional scores
  and separate practice saves.
- **Refresh** downloads the latest schedule. If the download fails, the
  extension uses its last good copy.

## ESPN coverage

| Where | Protection |
| --- | --- |
| NBA scoreboard, NBA score strips on the ESPN homepage and NBA landing page, and featured NBA matchups | All unwatched NBA scores by default |
| Team pages using supported scoreboard components, and the top score strip on other ESPN pages | Followed teams within the protection window and games saved for later, where the game can be identified |

Dedicated NBA game pages are outside the current coverage. Headlines, video
thumbnails, win-loss records and other result clues can still give a game away
outside protected score cards. See the [ESPN coverage notes](apps/extension/ESPN-SUPPORT.md).

## Run it locally

Use Node.js 22.12 or newer and Yarn Classic 1.22.22.

```sh
yarn install --frozen-lockfile
yarn build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, and choose
**Load unpacked**. Select `apps/extension/.output/chrome-mv3`, then open the
[ESPN NBA scoreboard](https://www.espn.com/nba/scoreboard) or the practice game
from the popup. See the [development setup guide](DEVELOPMENT.md) for details.

## Conceptual Design

StopSpoiling has two main parts.

- **Chrome extension** (TypeScript, Manifest V3)
  - Built with **WXT**, a framework for Chrome extensions.
  - A **React popup** with followed teams, current matchups, saved and watched games, protection settings, and manual refresh.
  - A **content script** that runs only on ESPN.com, blurs the scores of protected games, and keeps checking new content as the user scrolls.
  - A **matching engine** that applies the protection window and watched settings. The ESPN content script identifies game cards and reads their score elements directly.
  - A **background service worker** that downloads the game schedule every 3 hours and saves it in Chrome storage. If a download fails, it keeps the last good copy.
- **Schedule updater** (Node.js, TypeScript)
  - An hourly GitHub Actions job pulls the NBA schedule from ESPN by default. TheSportsDB is a configurable fallback. The published schedule covers seven days back and seven days ahead.
  - It puts every game into one shared format and publishes a `schedule.json` file on GitHub Pages.
  - API keys stay in GitHub Actions secrets and are never included in the extension, so no separate server is needed.

**Data flow:** ESPN schedule feed → GitHub Actions → `schedule.json` on GitHub Pages → Chrome extension → ESPN.com

**Testing:** Vitest unit and feature tests, plus a privacy and permissions check of the built extension (`yarn check:extension`). GitHub Actions type-checks, tests and builds every pull request. See the [MVP acceptance checklist](TESTING.md) for every check, including the ones done by hand.

See the [System Architecture page](https://cis3296-f26-applebaum-nguyen.github.io/stopspoiling/docs/requirements/system-block-diagram) for the full design.

## Background

Fans watching recorded NBA games can run into results before they watch.
The project looked at general spoiler filters such as SpoilerProtection,
ScoreBlur and Spoiler Slayer, as well as keyword muting on X. StopSpoiling
uses NBA game data and the ESPN scoreboard layout so fans can reveal a game
they have caught up on while keeping other games hidden.

The extension keeps its schedule and settings in Chrome storage. It downloads
the schedule from GitHub Pages and does not send ESPN page content or browsing
history. See the [privacy and permissions checks](TESTING.md).

## Required Resources

- [Chrome content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts): reading and modifying web pages for filtering.
- [TheSportsDB API documentation](https://www.thesportsdb.com/documentation): NBA schedule endpoints, authentication, and access limits.
- [Development setup guide](DEVELOPMENT.md): tools, install steps, and how to load the extension in Chrome.

## Contributors

- [Samuel Kritz](https://github.com/samuel-kritz)
- [Caleb Chung](https://github.com/Mythicalhoppa)
- [Daniel Bicalho](https://github.com/dbicalho1)
- [Davit Sagrishvili](https://github.com/davetehbuilder36)
- [Elison Koltraka](https://github.com/elisonkk)
- [Silas Carvalho](https://github.com/silas-c)
