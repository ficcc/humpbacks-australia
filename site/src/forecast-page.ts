import { todayInSydney } from '../../shared/dates.ts';
import { seasons } from '../../shared/forecast.ts';
import './fonts.ts';
import './styles.css';
import './forecast.css';
import { loadIndex, loadWeeks } from './data.ts';
import { byId, el } from './dom.ts';
import { mountGame, mountScores } from './forecast/game.ts';

async function start(): Promise<void> {
  const [weeks, { status }] = await Promise.all([loadWeeks(), loadIndex()]);
  const { settled } = seasons(todayInSydney(new Date()), status);
  byId('trouble').hidden = true;
  byId('play').hidden = false;
  mountGame({ weeks, settled });
  mountScores({ weeks, settled });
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
