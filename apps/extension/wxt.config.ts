import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'StopSpoiling',
    description: 'Save NBA games for later and hide their scores on the ESPN scoreboard.',
    // Keep permissions minimal. #27 adds "alarms" and the schedule host.
    permissions: ['storage'],
  },
  webExt: {
    // `yarn dev` opens Chrome with the extension loaded, on this page.
    startUrls: ['https://www.espn.com/nba/scoreboard'],
  },
});
