import nowRows from '../../../content/now.json' with { type: 'json' };
import { todayInSydney } from '../../../shared/dates.ts';
import { byId } from '../dom.ts';
import { nowFor, type NowRow } from '../now.ts';
import { tailSvg } from './tails.ts';

/** The map's door says what the whales are probably doing today. */
export function mountDoors(): void {
  byId('door-tail').innerHTML = tailSvg(11);
  const { sentence } = nowFor(todayInSydney(new Date()), nowRows as NowRow[]);
  if (!sentence) return;
  byId('door-now').textContent = sentence;
  byId('door-note').textContent = 'A general pattern from research, not live tracking.';
}
