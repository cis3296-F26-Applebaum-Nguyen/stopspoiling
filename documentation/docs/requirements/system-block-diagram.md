---
sidebar_position: 2
---

# StopSpoiling System Architecture

StopSpoiling has two main parts: a schedule updater and a Chrome extension. The updater collects game schedules, and the extension uses them to find and hide possible spoilers on webpages.

The first version (MVP) blurs **NBA** scores on **ESPN.com**. Anything beyond that is listed under Out of Scope for MVP in [Features and Requirements](./features-and-requirements.md).

## System Block Diagram

```mermaid
flowchart TD
    API[ESPN scoreboard feed] --> UPDATER[Schedule Updater]
    FALLBACK[TheSportsDB, fallback] -.-> UPDATER
    UPDATER --> JSON[schedule.json on GitHub Pages]
    JSON --> WORKER[Background Service Worker]
    WORKER --> STORAGE[Chrome Storage]
    STORAGE --> POPUP[React Popup]
    STORAGE --> CONTENT[Content Script]
    CONTENT --> ENGINE[Matching Engine]
    ENGINE --> CONTENT
    CONTENT --> WEB[ESPN.com]
```

## Main Components

| Component | Responsibility | Technology |
|---|---|---|
| Schedule Updater | Downloads the NBA schedule, converts it into one format, and publishes `schedule.json` | Node.js, TypeScript and GitHub Actions |
| GitHub Pages | Hosts the schedule file used by the extension | GitHub Pages |
| Background Service Worker | Downloads the schedule every three hours, keeps the last good copy, and handles manual refresh | Manifest V3, TypeScript and `chrome.alarms` |
| React Popup | Shows the watch-list dashboard and lets users manage teams, watched games, the no-spoiler window and pausing | React and TypeScript |
| Content Script | Runs on ESPN.com, finds scores, blurs them, and handles click-to-reveal | TypeScript, CSS and `MutationObserver` |
| Matching Engine | Decides whether a game is protected right now, and can check whether a piece of text is a spoiler | Pure TypeScript |
| Shared Types | Keeps the game and storage formats consistent across the project | TypeScript |

## React Popup

The popup is what the user sees when opening the extension. For each watch-list team, it shows the previous and next game and whether that game is blurred or watched.

From the popup, the user can:

- add or remove NBA teams from the watch-list
- mark a game as watched or unwatched
- change the no-spoiler window (48 hours by default)
- pause protection on the current site or on all sites
- refresh the schedule manually

If no schedule has ever loaded, the popup shows a **"Spoilers Ahead!"** warning instead of the dashboard.

The popup reads and updates settings in Chrome storage. It does not scan webpages or download schedules directly.

## Content Script

The content script runs only on ESPN.com pages. It starts at `document_start` and hides every ESPN score element (final scores, quarter scores and the winner arrow) with CSS before the page is drawn. This prevents a flash of an unblurred score. Then it checks each game block on the page. ESPN's layout already says which elements are the scores, so the script reads the two team names and ESPN's game id from the block, finds that game in the schedule, and asks the matching engine whether it is protected. Protected scores are blurred, and the rest are shown.

The script finds the game by ESPN's game id first, which ESPN puts in the scoreboard section and in every game link. This tells apart two games between the same teams. If a block has no id, it falls back to the team names and the date shown on the page. If it still can't tell which game it is, it leaves the score alone instead of guessing.

A `MutationObserver` checks new content as it appears, so scores stay hidden during fast or infinite scrolling.

Clicking a blurred score asks for confirmation and then reveals that game's scores on the page (final and quarter scores). The reveal is kept in page memory only. It is not saved, does not mark the game as watched, and the scores are blurred again on reload.

ESPN-specific details, such as which elements contain scores, live in a site file (`apps/extension/lib/sites/espn.ts`). The rest of the content script does not depend on ESPN.

## Matching Engine

The matching engine decides whether a game is protected. It can also compare page text with team names, aliases and score patterns and return the reason for a match. On ESPN this text matching isn't needed, because the page layout already shows which elements are scores.

A game is protected when all of these are true:

1. One of its teams is on the watch-list.
2. It is not marked as watched.
3. It started less than the no-spoiler window ago (48 hours by default).
4. Protection is not paused for the current site.

It is written as pure TypeScript and does not directly use the DOM or Chrome APIs. This keeps it separate from the content script and makes it easier to unit test.

## Background Service Worker

The background service worker downloads `schedule.json` from GitHub Pages every three hours using `chrome.alarms`. It validates the schedule and stores it in `chrome.storage.local`. It also refreshes on demand when the user presses the refresh button in the popup.

If a download fails or the file is invalid, the worker keeps the last good copy, and the extension continues to work from that cache. Downloading `schedule.json` is the extension's only network request.

## Schedule Flow

1. GitHub Actions runs the Node.js schedule updater.
2. The updater requests NBA games from ESPN's public scoreboard feed, one request per calendar day. The GitHub Actions variables `SCHEDULE_RECENT_DAYS` and `SCHEDULE_UPCOMING_DAYS` currently set the window to 7 days before today through 7 days after today. It keeps only each game's id, teams, start time and status, never the score.
3. Each game is converted into the shared game format.
4. The updater validates and publishes `schedule.json` through GitHub Pages.
5. The background service worker downloads the schedule every three hours.
6. The popup shows the previous and next game for each watch-list team.
7. The content script and matching engine use the schedule to identify spoilers.

This runs every hour. ESPN's feed needs no key. If the team switches to TheSportsDB, its API key stays in GitHub Actions secrets and is never included in the extension.

## Shared Game Format

The updater converts every game into the same structure:

```ts
interface Game {
  id: string;                 // "espn:401910092"
  league: 'NBA';
  homeTeamId: string;         // "nba-phi"
  awayTeamId: string;         // "nba-orl"
  startTimeUtc: string | null;
  status: 'scheduled' | 'postponed' | 'canceled';
}
```

There is no "final" status and no score, so the schedule itself can't give away a result.

For the MVP, `league` is always `"NBA"`.

Each game has a stable ID created from the provider name and its event ID. With ESPN, this is the same number ESPN uses in its page links (`gameId=401910092`):

```text
espn:401910092
```

Teams are stored by ID. A shared team list maps each ID to its names, so the extension can recognize different names for the same team, such as `Philadelphia 76ers`, `76ers` and `PHI`.

## Chrome Storage

The extension separates settings from larger local data:

| Storage | Data |
|---|---|
| `chrome.storage.sync` | Watch-list teams, no-spoiler window, and pause settings (all sites, or a list of paused sites) |
| `chrome.storage.local` | Cached schedule and watched game IDs |

Watched games are stored by their stable IDs:

```json
{
  "watchedGameIds": ["espn:401910092"]
}
```

Pausing or stopping protection only changes the pause settings. The watch-list and watched games stay intact.

No browsing history or page content is stored.

## Project Layout

The code is a Yarn workspaces monorepo (issue #13). See `DEVELOPMENT.md` for setup.

```text
apps/extension/               @stopspoiling/extension
├── entrypoints/
│   ├── popup/                 React popup
│   ├── background.ts          Service worker
│   └── espn.content/          Content script for ESPN.com
└── lib/                       Blurring, early hide, reveal, storage
    └── sites/espn.ts          ESPN-specific rules

packages/engine/src/           @stopspoiling/engine: spoiler matching, no DOM or Chrome APIs
packages/shared/src/           @stopspoiling/shared: game types, storage types and messages

services/schedule-updater/src/ @stopspoiling/schedule-updater
├── espn.ts                    ESPN scoreboard feed (default)
├── provider.ts                Requests; TheSportsDB (fallback)
├── normalize.ts               Converts provider data
└── index.ts                   Runs the updater
```

Keeping the matching engine and shared types in their own packages means the extension and the updater use the same game format. It also lets team members work on the popup, content script, matching engine and schedule updater without editing the same files.
