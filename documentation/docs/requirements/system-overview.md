---
sidebar_position: 1
---

# System Overview

StopSpoiling can blur out NBA scores on ESPN.com. Many fans wait until they get home from work to watch a game, and there's nothing worse than accidentally ruining the result when you've waited all day to watch your team. It's also useful for fans in different time zones who don't watch games live, or for people who simply wait until the end of a game to skip commercials and don't want spoilers.

## Purpose

StopSpoiling lets fans watch NBA games on their own schedule without seeing the result first. The user picks the teams they follow. The extension uses the real NBA schedule to know which games to protect, and it hides scores for those games on ESPN.com for 48 hours after each game starts. When the user finishes a game, they click **Mark watched**, and only that game's results come back.

Other ways to avoid spoilers have gaps. Staying offline is hard to do for a whole day. Muting words on one social site does not help on other sites. Most spoiler blocker extensions make the user type and update every keyword by hand. StopSpoiling builds its list from the schedule, unlocks one game at a time, and is free and open source with no browsing-history collection.

## Project Abstract

StopSpoiling is a free, open-source Chrome extension for NBA fans who watch games after they happen. Before they press play, the final score often finds them first on ESPN.com, in a headline, on the scoreboard, or in a game recap. The user picks their teams. A schedule updater collects the NBA schedule from ESPN's public scoreboard feed, and the extension uses that schedule to blur scores for those games on ESPN.com. Clicking **Mark watched** reveals one game's results while other unwatched games stay protected. Unlike blockers that rely on typed keywords, StopSpoiling only hides the games the user cares about, for 48 hours after each game starts. The user can change this window.

## Top-Level Requirements

- Pick NBA teams to add to a **Watch List**.
- See each team's previous and next game in the popup, and whether that game is blurred or watched.
- Browse supported ESPN NBA pages with scores for unwatched games blurred.
- Click a blurred score and confirm to reveal that game's scores. It is blurred again when the page reloads.
- Click **Mark watched** to unlock one game at a time, or **Mark unwatched** to blur it again.
- Keep scores blurred for 48 hours after a game starts, and change that window if needed.
- Pause blocking on the current site or on all sites.
- Refresh the schedule by hand with a refresh button.
- See a **"Spoilers Ahead!"** warning if no schedule can be loaded.

The system will:

- Update the game schedule every 3 hours, and keep the last good copy if an update fails.
- Hide scores before they appear on screen.
- Keep working on pages that load more content as the user scrolls.
- Never collect browsing history. The only network request is downloading `schedule.json`.
- Be tested on ESPN.com.

## Conceptual Design

StopSpoiling has two main parts: a **schedule updater** and a **Chrome extension**.

**Data flow:** ESPN scoreboard feed → GitHub Actions → `schedule.json` on GitHub Pages → Chrome extension → ESPN.com

- **Schedule updater (Node.js, TypeScript):** a scheduled GitHub Actions job pulls the NBA schedule from ESPN's public scoreboard feed [2] every hour, keeps only each game's id, teams, start time and status (never scores), and publishes a `schedule.json` file to GitHub Pages. Each game id is ESPN's own game id (for example `espn:401910092`), the same number ESPN puts in its page links, so the extension can tell apart two games between the same teams. Each data source follows the same interface, so TheSportsDB [7] still works as a fallback. ESPN's feed needs no key, TheSportsDB's key stays in GitHub Actions secrets, and no separate server is needed.
- **Chrome extension (TypeScript, Manifest V3, built with WXT):** a React popup for managing teams, watched games, the no-spoiler window, pausing, and manual refresh; a content script that runs only on ESPN.com and blurs the scores of protected games with CSS [1], using `MutationObserver` to catch new content while scrolling; and a background service worker that downloads the schedule every 3 hours and saves it in Chrome storage.
- **Matching engine (TypeScript):** finds team names and nicknames ("76ers," "Sixers," "PHI"), score patterns ("112-108"), and result words ("wins," "beats"), only for protected games. A game is protected when one of its teams is on the Watch List, it is not marked watched, it is inside the no-spoiler window, and protection is not paused.

**Testing:** Vitest for unit and feature tests, and a privacy and permissions check of the built extension (`yarn check:extension`). GitHub Actions type-checks, tests and builds every pull request.

**Already exists:** Chrome Extension APIs, WXT, React, Node.js, Yarn, Vitest, GitHub Actions and Pages, ESPN's scoreboard feed, and the TheSportsDB API (fallback). **Built by this project:** the matching engine, page blurring, schedule updater, team nickname data, popup, and all tests.

**Known limitations:** the extension covers the ESPN NBA scoreboard, team pages that use the same parts, and the score strips at the top of ESPN pages. NBA game pages (`/nba/game/...`) are not covered yet. Some things can still give a result away: each team's win-loss record next to the score, which changes after a game, and video thumbnails, Top Performers, and Last Play text. Games marked watched before the switch from TheSportsDB to ESPN were forgotten, because their ids changed.

See the [System Architecture](./system-block-diagram.md) page for the block diagram and component details.

## Required Resources

**Background knowledge:** TypeScript, Chrome extensions, React, REST APIs, regular expressions, and testing.

**Software:** Chrome, Node.js, Yarn, any code editor, Git, and GitHub. All are free.

**Hardware:** any laptop works. No special hardware is needed.

**Outside accounts:** none for the schedule. ESPN's scoreboard feed needs no account or key [2]. It is unofficial and undocumented, so ESPN could change it without notice. If that happens, the last good schedule stays live, and the team can switch to TheSportsDB [7], which needs a free account. Its free key returns only a few games per day, so a paid key would likely be needed. API keys are stored in GitHub Actions secrets. A Chrome Web Store developer account is only needed if the team publishes the extension. No paid services are planned, and nothing outside the standard Computer Science Department lab resources is required.

## Background & References

Many fans watch games later because of work, school, or time zones. Today, their main options are to stay offline or mute words on a single site. X's keyword muting only filters content inside X, and its help page notes that muted content can still appear in search [6].

Similar products:

- **SpoilerProtection [3]:** advertises spoiler hiding across social, video, search, and news sites. The user sets up the words to block.
- **ScoreBlur [4]:** advertises automatic soccer and basketball score and thumbnail blurring. Its listing describes a paid extension with a free trial.
- **Spoiler Slayer [5]:** an open-source TV and movie spoiler blocker with shared lists, custom filters, and reveal controls. The team may study how it hides content but will not reuse its code.

StopSpoiling is different because it is schedule-aware, unlocks one game at a time, is free and open source, and collects no browsing data. A check on every pull request makes sure the built extension can only reach the schedule file. This describes StopSpoiling's approach, not a claim that other blockers could never do the same. No code from closed-source products will be used.

**References**

1. Chrome for Developers, "Content scripts." https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
2. ESPN, NBA scoreboard feed (public, unofficial). https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard
3. Chrome Web Store, "SpoilerProtection." https://chromewebstore.google.com/detail/spoilerprotection/eelacikjiplnmdingehjfdjcfegclmkg
4. Chrome Web Store, "ScoreBlur - Hide Football Score Spoilers." https://chromewebstore.google.com/detail/scoreblur-hide-football-s/blkbooepcilfejmilklgpejkdedallii
5. GitHub, "brettp/spoiler-slayer." https://github.com/brettp/spoiler-slayer
6. X Help Center, "How to use advanced muting options." https://help.x.com/en/using-x/advanced-x-mute-options
7. TheSportsDB, "Free Sports API Documentation." https://www.thesportsdb.com/documentation