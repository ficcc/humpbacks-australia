import { todayInSydney } from '../../shared/dates.ts';
import { seasons } from '../../shared/forecast.ts';
import './fonts.ts';
import './styles.css';
import './forecast.css';
import { loadIndex, loadLocked, loadWeeks } from './data.ts';
import { byId, el } from './dom.ts';
import { mountGame, mountScores } from './forecast/game.ts';

/** Whether the visitor has gone somewhere by themselves. */
let moved = false;
for (const by of ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const) addEventListener(by, () => { moved = true; }, { once: true, passive: true });

async function start(): Promise<void> {
  const [weeks, { status }, locked] = await Promise.all([loadWeeks(), loadIndex(), loadLocked()]);
  const today = todayInSydney(new Date());
  const world = { weeks, locked, status, today, seasons: seasons(today, status) };
  byId('trouble').hidden = true;
  byId('play').hidden = false;
  mountGame(world);
  mountScores(world);
  byId('game').dataset.ready = 'true';
  // The game has just pushed the findings down the page, and the lettering may do so once more.
  const back = (): void => { if (location.hash === '#found' && !moved) byId('found').scrollIntoView({ behavior: 'instant' }); };
  back();
  document.fonts.ready.then(back, () => {});
}

byId('no-game').hidden = true;
const begin = (): void => {
  byId('trouble').replaceChildren(el('p', {}, 'Getting the reports…'));
  byId('trouble').hidden = false;
  start().catch(() => {
    const again = el('button', { type: 'button' }, 'Try again');
    again.addEventListener('click', begin);
    byId('trouble').replaceChildren(el('p', {}, 'The reports did not load. Check your internet connection, then try again.'), again);
    byId('trouble').hidden = false;
  });
};
begin();
