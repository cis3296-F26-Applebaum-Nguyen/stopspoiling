<div align="center">

# StopSpoiling

A Google Chrome extension that hides NBA scores on ESPN.com until the user has watched the game.

</div>

## Project Abstract

StopSpoiling is for NBA fans who want to watch games after they happen without
seeing the score first. Pick your teams and the extension blurs protected
scores on supported ESPN NBA layouts for 48 hours after each game starts.
You can change the window, mark a game watched, or temporarily reveal it on
the current page.

> **Project status**
>
> The extension protects scores on the ESPN NBA scoreboard, on team pages
> that use the same scoreboard components, in the score strip at the top of
> ESPN pages, and in NBA cards in the ESPN homepage and NBA landing-page
> score strip. Dedicated NBA game pages are not covered yet.
>
> Some things can still give a result away: each team's win-loss record
> (for example `(5-20)`), which changes after a game, and video thumbnails,
> Top Performers, and Last Play text.
> See the [ESPN coverage notes](apps/extension/ESPN-SUPPORT.md) and
> [development setup guide](DEVELOPMENT.md).

## High-Level Requirements

In the first version, a user will be able to:

- Pick NBA teams to add to their **Watch List**.
- Open the popup to see each team's previous and next game, and whether that game is blurred or watched.
- Browse supported ESPN NBA layouts with scores for unwatched games blurred.
- Click a blurred score and confirm to reveal just that game's score. It is blurred again when the page reloads.
- The ESPN NBA scoreboard and the NBA scores on the ESPN homepage hide unwatched scores by default. Use **Hide all unwatched scores** on the scoreboard or in the popup to switch back to followed teams and saved games.
- Use **Save for later** on a game card to keep that game protected until you mark it watched or remove it from the list. **Reveal score** asks for confirmation and shows the score for the current tab until reload.
- Use **Try a practice game** in the popup to run Daniel's offline replay with fictional scores and separate practice saves.
- Click **Mark watched** to show a game's scores again, or **Mark unwatched** to blur them again.
- Keep scores blurred for 48 hours after a game starts, and change that window if needed.
- Pause blocking on the current site or on all sites.
- Refresh the schedule by hand with a refresh button.
- See a **"Spoilers Ahead!"** warning if no schedule can be loaded.

For example:

1. Jordan follows the Philadelphia 76ers. She opens the StopSpoiling popup and adds the 76ers to her Watch List.
2. On game night, the popup shows tonight's 76ers game as their next game. She's at work, so she plans to watch the replay later.
3. On her break she opens ESPN.com. The score for that game is blurred.
4. At home she watches the replay. When it ends, she opens the popup and clicks **Mark watched** next to the game.
5. Scores for that 76ers game now show normally. Any other game she follows that she hasn't watched yet stays hidden.

## Conceptual Design

StopSpoiling has two main parts.

- **Chrome extension** (TypeScript, Manifest V3)
  - Built with **WXT**, a framework for Chrome extensions.
  - A **React popup** where the user manages teams, watched games, the no-spoiler window, pausing, and manual refresh.
  - A **content script** that runs only on ESPN.com, blurs the scores of protected games, and keeps checking new content as the user scrolls.
  - A **matching engine** that decides what counts as a spoiler. It looks for team names and nicknames ("Sixers," "PHI"), scores ("112-108"), and result words ("wins," "beats").
  - A **background service worker** that downloads the game schedule every 3 hours and saves it in Chrome storage. If a download fails, it keeps the last good copy.
- **Schedule updater** (Node.js, TypeScript)
  - A scheduled GitHub Actions job pulls the NBA schedule from ESPN by default. TheSportsDB is a configurable fallback.
  - It puts every game into one shared format and publishes a `schedule.json` file on GitHub Pages.
  - API keys stay in GitHub Actions secrets and are never included in the extension, so no separate server is needed.

**Data flow:** ESPN schedule feed → GitHub Actions → `schedule.json` on GitHub Pages → Chrome extension → ESPN.com

**Testing:** Vitest unit and feature tests, plus a privacy and permissions check of the built extension (`yarn check:extension`). GitHub Actions type-checks, tests and builds every pull request. See the [MVP acceptance checklist](TESTING.md) for every check, including the ones done by hand.

See the [System Architecture page](https://cis3296-f26-applebaum-nguyen.github.io/stopspoiling/docs/requirements/system-block-diagram) for the full design.

## Background

Fans watching recorded NBA games can run into results before they watch. Existing tools offer several approaches. SpoilerProtection advertises spoiler hiding across social, video, search, and news sites. ScoreBlur advertises automatic soccer and basketball score and thumbnail blurring; its listing describes a paid extension with a free trial. Spoiler Slayer is an open-source TV/movie blocker supporting shared lists, customizable filters, and reveal controls. X’s keyword muting provides filtering within X, but its documentation warns that muted content can still appear in search.

StopSpoiling uses the NBA schedule and the user's selected teams to build a watch list, reducing repeated keyword setup. Per-game “Watched” controls let someone reveal a game they have finished while keeping other unwatched games protected. This describes StopSpoiling's approach, not a claim that existing blockers cannot provide similar features.

Privacy claims require care: SpoilerProtection’s listing mentions anonymous analytics but also declares no data collection. ScoreBlur’s developer states that detection runs locally while licensing exchanges limited data. Spoiler Slayer’s README describes it as tracking-free. StopSpoiling’s proposal targets a free, open-source extension without browsing-history collection; implementation must support that goal.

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
