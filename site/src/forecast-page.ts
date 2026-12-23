import { todayInSydney } from '../../shared/dates.ts';
import { seasons } from '../../shared/forecast.ts';
import './fonts.ts';
import './styles.css';
import './forecast.css';
import { loadIndex, loadLocked, loadWeeks } from './data.ts';
import { byId, el } from './dom.ts';
import { mountGame, mountScores } from './forecast/game.ts';

async function start(): Promise<void> {
  const [weeks, { status }, locked] = await Promise.all([loadWeeks(), loadIndex(), loadLocked()]);
  const today = todayInSydney(new Date());
  const world = { weeks, locked, status, today, seasons: seasons(today, status) };
  byId('trouble').hidden = true;
  byId('play').hidden = false;
  mountGame(world);
  mountScores(world);
  byId('game').dataset.ready = 'true';
}

byId('no-game').hidden = true;
const begin = (): void => {
  start().catch(() => {
    const again = el('button', { type: 'button' }, 'Try again');
    again.addEventListener('click', begin);
    byId('trouble').replaceChildren(el('p', {}, 'The reports did not load. Check your internet connection, then try again.'), again);
    byId('trouble').hidden = false;
  });
};
begin();
