import { defineConfig } from 'wxt';

// https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'StopSpoiling',
    description: "Blurs NBA scores on ESPN until you've watched the game.",
    // Keep permissions minimal, and inside scripts/check-extension.mjs's allowlist.
    // "alarms" is the three-hour schedule refresh (#27).
    permissions: ['storage', 'alarms'],
    // The only host the extension contacts: schedule.json on GitHub Pages (NFR-4).
    host_permissions: ['https://cis3296-f26-applebaum-nguyen.github.io/*'],
  },
  webExt: {
    // `yarn dev` opens Chrome with the extension loaded, on this page.
    startUrls: ['https://www.espn.com/nba/scoreboard'],
  },
});
