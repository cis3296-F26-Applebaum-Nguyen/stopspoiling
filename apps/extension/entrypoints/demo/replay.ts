import { updateBoard, watchBoard } from '@/lib/extension-storage';

const PHASES = [
  { status: 'Scheduled · 7:30 PM', score: ['', ''] },
  { status: '1st quarter · 12:00', score: ['0', '0'] },
  { status: 'Halftime', score: ['53', '49'] },
  { status: '4th quarter · 4:18', score: ['91', '88'] },
  { status: 'Final', score: ['109', '103'] },
] as const;

const STEP_MS = 2200;
const PHASE_KEY = 'stopspoiling-demo-phase';
const FEATURED_ID = 'demo:900000001';

export function startReplay(onUpdate: () => void) {
  const board = document.querySelector<HTMLElement>('#replay-score')!;
  const period = document.querySelector<HTMLElement>('#replay-period')!;
  const scores = board.querySelectorAll<HTMLElement>('.ScoreCell__Score');
  const guide = document.querySelector<HTMLElement>('#replay-guide')!;
  const error = document.querySelector<HTMLElement>('#replay-error')!;
  const play = document.querySelector<HTMLButtonElement>('#replay-play')!;
  const next = document.querySelector<HTMLButtonElement>('#replay-next')!;
  const reset = document.querySelector<HTMLButtonElement>('#replay-reset')!;
  const fullscreen = document.querySelector<HTMLButtonElement>('#replay-fullscreen')!;
  const timeline = document.querySelectorAll<HTMLElement>('.replay-timeline li');

  const storedPhase = Number(sessionStorage.getItem(PHASE_KEY));
  let phase = Number.isInteger(storedPhase) && storedPhase >= 0 && storedPhase < PHASES.length ? storedPhase : 0;
  let choice: 'saved' | 'watched' | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let resetting = false;

  function render() {
    const step = PHASES[phase]!;
    const final = phase === PHASES.length - 1;

    board.classList.toggle('ScoreboardScoreCell--pre', phase === 0);
    period.classList.toggle('state-live', phase > 0 && !final);
    if (period.textContent !== step.status) period.textContent = step.status;
    scores.forEach((score, index) => {
      const value = step.score[index] ?? '';
      if (score.textContent !== value) score.textContent = value;
    });
    timeline.forEach((item, index) => {
      if (index === phase) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.toggleAttribute('data-complete', index < phase);
    });

    if (phase === 0 && choice !== 'saved') guide.textContent = 'Save the 76ers game, then reveal the Knicks score for a side-by-side comparison.';
    else if (phase === 0) guide.textContent = 'The game is saved. Play the replay to see how its score stays covered.';
    else if (!final) guide.textContent = timer ? 'The scoreboard is updating. Pause to walk through an update.'
      : 'Replay paused. Use Next update to advance at your own pace.';
    else if (choice === 'saved') guide.textContent = 'The game is final. Mark it watched to reveal the score.';
    else if (choice === 'watched') guide.textContent = 'The final is visible. Reset the demo to run it again.';
    else guide.textContent = 'The game is final. Reveal the score whenever you’re ready.';

    play.textContent = timer ? 'Pause replay' : phase === 0 ? 'Play replay' : final ? 'Replay complete' : 'Resume replay';
    play.disabled = final || resetting;
    next.disabled = final || resetting;
    reset.disabled = resetting;
    onUpdate();
  }

  function stopPlayback() {
    if (timer === undefined) return;
    clearInterval(timer);
    timer = undefined;
  }

  function advance() {
    if (phase < PHASES.length - 1) phase += 1;
    if (phase === PHASES.length - 1) stopPlayback();
    sessionStorage.setItem(PHASE_KEY, String(phase));
    render();
  }

  play.addEventListener('click', () => {
    if (timer !== undefined) {
      stopPlayback();
      render();
      return;
    }
    timer = setInterval(advance, STEP_MS);
    if (phase === 0) advance();
    else render();
  });

  next.addEventListener('click', () => {
    stopPlayback();
    advance();
  });

  reset.addEventListener('click', async () => {
    resetting = true;
    error.hidden = true;
    stopPlayback();
    // Return the replay to pregame before clearing demo storage.
    phase = 0;
    sessionStorage.removeItem(PHASE_KEY);
    for (const element of document.querySelectorAll('[data-ss-revealed]')) {
      element.removeAttribute('data-ss-revealed');
    }
    render();
    try {
      await updateBoard('demo', { action: 'reset' });
    } catch {
      error.textContent = 'Could not reset saved sample games. Try again.';
      error.hidden = false;
    } finally {
      resetting = false;
      render();
    }
  });

  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      error.textContent = 'Full screen is unavailable in this window.';
      error.hidden = false;
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });

  watchBoard('demo', (list) => {
    choice = list.watched.includes(FEATURED_ID) ? 'watched'
      : list.saved.some((game) => game.id === FEATURED_ID) ? 'saved' : undefined;
    render();
  }, () => {});
  render();
}
