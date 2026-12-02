import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// WxtVitest sets up WXT's auto-imports, the @/ alias and an in-memory fake
// of the browser.* APIs. happy-dom gives tests a `document`.
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    environment: 'happy-dom',
  },
});
