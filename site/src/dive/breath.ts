import { byId } from '../dom.ts';

const TAPS = 6;
const DIVE_S = 12 * 60;
/** Nobody breathes in this often, or this rarely, while sitting still. */
const FASTEST_S = 1.2;
const SLOWEST_S = 15;
/** The answer stays at least this long, however fast the tapping. */
const ANSWER_MS = 1000;

/** How many breaths fit into one whale dive, from the times (in ms) of six breaths in. */
export function breathsSay(taps: number[]): string {
  const gaps = taps.slice(1).map((t, i) => (t - taps[i]!) / 1000);
  if (gaps.some((g) => g < FASTEST_S)) return 'That was very fast! Try again, and just breathe normally.';
  if (gaps.some((g) => g > SLOWEST_S)) return 'Did you stop for a rest? Try again, and tap at every breath in.';
  const each = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return `You would take about ${Math.round(DIVE_S / each / 10) * 10} breaths. In that time, a diving whale takes none.`;
}

export function mountBreath(): void {
  const button = byId('lungs');
  const words = byId('breaths');
  let taps: number[] = [];
  button.addEventListener('click', () => {
    if (taps.length === TAPS && performance.now() - taps.at(-1)! < ANSWER_MS) return;
    if (taps.length === TAPS) { taps = []; words.textContent = ''; }
    taps.push(performance.now());
    button.classList.add('in');
    setTimeout(() => button.classList.remove('in'), 700);
    const left = TAPS - taps.length;
    button.textContent = left > 0 ? `${left} more` : 'Try again';
    if (taps.length === 1) words.textContent = 'Tap again next time you breathe in.';
    if (left === 0) words.textContent = breathsSay(taps);
  });
}
