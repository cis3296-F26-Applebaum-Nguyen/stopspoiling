# Development setup

This is the one setup guide for StopSpoiling: how to go from a fresh clone to the
extension running in Chrome.

## What you need

| Need | Details |
| --- | --- |
| Git and a GitHub account | Access to `cis3296-F26-Applebaum-Nguyen/stopspoiling` |
| Node.js 22.12 or newer | See `.nvmrc`. CI uses Node 22. Check with `node -v` |
| Yarn Classic 1.22.22 | The only package manager we use. Never run `npm install` or commit a `package-lock.json` |
| Google Chrome (current stable) | Where the extension runs. Chrome only, Manifest V3 |
| TheSportsDB API key | Only if you run the schedule updater yourself. The extension never holds a key |

Everything runs on an ordinary laptop.

If `yarn` isn't installed, run `corepack enable`. Corepack comes with Node 22 and 24
but not with Node 25 or later; there, install Yarn with `npm install -g yarn@1.22.22`.

## Install and check

```sh
git clone https://github.com/cis3296-F26-Applebaum-Nguyen/stopspoiling.git
cd stopspoiling
yarn install --frozen-lockfile
yarn typecheck
yarn test
```

The root install links all four coding workspaces and installs their dependencies.
The package name is what you use in imports and Yarn commands.

| Folder | Package | Responsibility |
| --- | --- | --- |
| `apps/extension` | `@stopspoiling/extension` | Chrome popup, content script and background worker (WXT + React) |
| `packages/engine` | `@stopspoiling/engine` | Pure spoiler matching without browser APIs |
| `packages/shared` | `@stopspoiling/shared` | Shared game and storage contracts |
| `services/schedule-updater` | `@stopspoiling/schedule-updater` | Node script that fetches schedules |

### Root commands

| Command | What it does |
| --- | --- |
| `yarn build` | Builds the extension into `apps/extension/.output/chrome-mv3` |
| `yarn dev` | Builds in watch mode and opens a Chrome window with the extension loaded on the ESPN NBA scoreboard |
| `yarn zip` | Builds and zips the extension for sharing |
| `yarn test` | Runs `test` in every workspace that has one |
| `yarn typecheck` | Type-checks every workspace |

CI runs `yarn typecheck`, `yarn test` and `yarn build` on every pull request and
uploads the built extension as an artifact named `extension-chrome-mv3`.

## Load the extension in Chrome

1. Run `yarn build`.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose `apps/extension/.output/chrome-mv3`.
4. Open https://www.espn.com/nba/scoreboard.

### Run the saved-games demo

1. Open the StopSpoiling popup and click **Try with sample games**.
2. Click **Save for later** under the 76ers–Celtics game. Its score should disappear. The Knicks–Bulls score stays visible.
3. Reopen the popup. The saved game should be in the list. Reload the sample scoreboard and check that its score stays covered.
4. Click **Watched** in the popup or **Mark watched · reveal score** on the sample scoreboard. The score should return and the game should leave the list.

Try the same flow on the ESPN NBA scoreboard. For actual spoiler protection, save a matchup before its score is up. This preview covers score cells, quarter scores, and related details for saved games on the scoreboard, including matching cards in its header. ESPN articles, other pages, and video can still show results. The sample scoreboard uses fictional scores and a separate set of saved games, and is available without opening ESPN.

### After a code change

Run `yarn build` again, then click the reload (circular arrow) button on the
extension's card in `chrome://extensions`. If you changed the content script, also
refresh the ESPN tab. `yarn dev` does this for you in its own Chrome window.

## Settings and API keys

- **Extension settings** (favorite teams, paused sites, watched games) live in Chrome's
  extension storage in your own browser. Nothing is committed to the repository.
- **API keys are never committed and never go into the extension.**
- **Schedule updater, run locally:** copy `services/schedule-updater/.env.example` to
  `services/schedule-updater/.env` and set `THESPORTSDB_API_KEY`. That `.env` file is
  git-ignored. See `services/schedule-updater/README.md` for the command and other
  settings.
- **GitHub Actions:** the key is stored as the repository secret `THESPORTSDB_API_KEY`.

## Working on the code

Check one package with `yarn workspace @stopspoiling/extension typecheck`.
Add dependencies with `yarn workspace <package-name> add <dependency>`.
Use `add --dev` for development tools. Commit the root `yarn.lock` when it changes.

All packages extend `tsconfig.base.json`, except the extension, which extends the
config WXT generates in `apps/extension/.wxt/`. The updater enables Node types.
Shared code and the matching engine have neither browser nor Node globals so they
can stay portable. Export reusable types and functions from each library's
`src/index.ts`. Declare any new workspace dependency in the consuming package's
`package.json` using its matching version (`0.0.0`) and run `yarn install` to link it.

Extension tests use Vitest with happy-dom and WXT's fake `browser` APIs
(`apps/extension/tests/`). Engine tests use `node --test`.

## Documentation website

The course documentation stays a separate Yarn project with its own lockfile
and deployment workflow. The root install does not install its dependencies.

```sh
yarn --cwd documentation install --frozen-lockfile
yarn --cwd documentation build
yarn --cwd documentation start
```

Without `ORG_NAME` and `PROJECT_NAME` the site uses its existing Docs Dev Mode.
Use the address printed by the server. The published site updates when a pull
request is merged into `main`.

## Reference docs

- [WXT](https://wxt.dev/): the extension framework.
- [Load an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked): Chrome's own steps.
- [Chrome content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [TheSportsDB API documentation](https://www.thesportsdb.com/documentation)
