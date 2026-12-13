---
sidebar_position: 3
---

# General Requirements

This page documents the general requirements for the StopSpoiling project.

## Technology Stack

| Area | Technology |
| --- | --- |
| Language | TypeScript for the extension, the schedule updater, and shared types |
| Extension platform | Chrome Extensions, Manifest V3 (content scripts, background service worker, `chrome.storage`, `chrome.alarms`) |
| Extension framework | WXT, which builds the popup, content script and background worker |
| Popup | React |
| Package manager | Yarn Classic 1.22.22, using workspaces |
| Runtime | Node.js (see [DEVELOPMENT.md](https://github.com/cis3296-F26-Applebaum-Nguyen/stopspoiling/blob/main/DEVELOPMENT.md) for the required version) |
| Schedule updater | Node.js, run on a schedule by GitHub Actions |
| Schedule hosting | GitHub Pages (`schedule.json`) |
| Data checks | Hand-written checks in `@stopspoiling/shared` for the schedule and saved settings |
| Sports data | ESPN's public NBA scoreboard feed (unofficial, no key). TheSportsDB API as a fallback |
| Testing | Vitest (unit and feature tests), `yarn check:extension` (privacy and permissions check of the built extension), GitHub Actions (type-checks, tests and builds every pull request) |
| Documentation | Docusaurus, published to GitHub Pages |

## Platform Compatibility

- **Browser:** Google Chrome on desktop, using Manifest V3. Other Chromium-based browsers are not a target for the first version.
- **Operating systems:** any desktop system that runs Chrome, such as Windows, macOS, Linux, and ChromeOS.
- **Mobile:** not supported. Chrome on phones does not run extensions.
- **Supported website:** ESPN.com only. Other sites, such as YouTube, Google, Reddit, and X, are out of scope for the first version.
- **Supported league:** NBA only. Other leagues and esports are out of scope for the first version.

## Legal and Regulatory Standards

- **Privacy:** pages are checked inside the user's browser. The extension must not collect or send browsing history, page content, or personal data to the team or anyone else. The only network request is downloading `schedule.json` from GitHub Pages. `yarn check:extension` checks this on every pull request: the built extension may only use the `storage` and `alarms` permissions and may only reach the GitHub Pages schedule.
- **Data provider terms:** ESPN's scoreboard feed is public but unofficial and undocumented. The team uses it lightly: one request per day in the schedule window, spaced a few seconds apart, and only the schedule fields are kept, never scores. If the team switches to TheSportsDB, it must follow TheSportsDB's terms of use and rate limits, and give credit to it if its terms ask for it.
- **API keys:** ESPN's feed needs no key. TheSportsDB's key, if used, is stored only in GitHub Actions secrets. They must never be committed to the repo or included in the extension.
- **Chrome Web Store:** a Chrome Web Store developer account is only needed if the team publishes the extension. If it is published, it must follow the Chrome Web Store developer program policies, including asking only for the permissions it needs.
- **Open source:** the team will respect the licenses of any libraries it uses. No code from closed-source products will be used, and code from open-source projects such as Spoiler Slayer will not be copied.

## Other Operational Constraints

- **Budget:** no paid services. The project uses ESPN's free public feed (with TheSportsDB's free plan as a fallback), free GitHub Actions and Pages, and free development tools.
- **Hardware:** any laptop works. Nothing outside the standard Computer Science Department lab resources is needed.
- **API limits:** ESPN's feed has no published limits, but because it is unofficial, ESPN could change or block it without notice. If an update fails, the last published schedule stays live. TheSportsDB's free key returns only a few games per day and allows 30 requests per minute, so a paid key would likely be needed if the team switched back. Only the schedule updater calls either source. The extension never calls them directly.
- **Schedule updates:** the background service worker downloads the schedule every three hours. If a download fails, the extension keeps using the last saved schedule.
- **Network:** the user needs an internet connection to get new schedules.
- **Team and time:** a team of five building during one semester, so the first version is limited to NBA scores on ESPN.com.