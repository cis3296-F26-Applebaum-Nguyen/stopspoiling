import { startScoreboard } from '@/lib/scoreboard';
import './scoreboard.css';
import './font.css';

export const LOADED_ATTRIBUTE = 'data-stopspoiling';

export function markPageLoaded(doc: Document = document): void {
  doc.documentElement.setAttribute(LOADED_ATTRIBUTE, 'loaded');
}

export default defineContentScript({
  matches: ['*://*.espn.com/nba/scoreboard*'],
  runAt: 'document_start',
  cssInjectionMode: 'manifest',

  main() {
    markPageLoaded();
    startScoreboard(document, 'espn');
  },
});
