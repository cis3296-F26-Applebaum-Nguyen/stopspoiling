import { applyEspnProtection } from '@/lib/sites/espn';
import { addEarlyHideStyle, markScoresChecked } from '@/lib/early-hide';
import { installReveal, prepareBlurred, PROVISIONAL_BLUR_CSS } from '@/lib/reveal';
import { updateBoard, watchBoard, type BoardState } from '@/lib/extension-storage';
import { boardGames, renderBoardControls } from '@/lib/scoreboard';
import { isSiteMessage } from '@/lib/page-state';
import { DEFAULT_SETTINGS } from '@stopspoiling/shared';
import { startReplay } from './replay';
import '@/assets/scoreboard.css';
import './style.css';

let state: BoardState | undefined;
addEarlyHideStyle();
const style = document.createElement('style');
style.textContent = PROVISIONAL_BLUR_CSS;
document.head.append(style);

function update() {
  if (!state) return;
  const games = boardGames(document, 'demo', null);
  applyEspnProtection(document, {
    schedule: null, settings: DEFAULT_SETTINGS, hostname: '',
    watchedGameIds: state.watched, hideAllOnBoard: state.hideAll, saved: state.saved,
    source: 'demo',
  });
  prepareBlurred();
  markScoresChecked();
  renderBoardControls(document, games, state, (change) => updateBoard('demo', change), update);
}

installReveal(document, { onReveal: update });
startReplay(update);
watchBoard('demo', (board) => { state = board; update(); }, () => {
  const error = document.querySelector<HTMLElement>('#replay-error')!;
  error.textContent = 'Practice settings could not load. Reload to try again.';
  error.hidden = false;
});
browser.runtime.onMessage.addListener((message, _sender, respond) => {
  if (isSiteMessage(message)) respond({ practice: true, ready: Boolean(state) });
});
