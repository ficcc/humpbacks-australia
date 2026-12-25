import { weekDays, WEEKS } from '../../../shared/forecast.ts';
import { byId } from '../dom.ts';
import { dayMonth, shortDayMonth } from '../text.ts';

export interface Flags {
  get(): [from: number, to: number];
  set(from: number, to: number): void;
  /** While false, tapping the weeks does nothing. The flags can always be moved. */
  tappable(on: boolean): void;
}

/** Two flags that mark the first and the last week of a guess. */
export function mountFlags(onMove: () => void): Flags {
  const [strip, band, first, last] = [byId('strip'), byId('band'), byId('first'), byId('last')];
  // Every year's weeks fall on the same days.
  const days = Array.from({ length: WEEKS }, (_, w) => weekDays(2025, w));
  let [from, to] = [0, WEEKS - 1];
  let taps = true;

  function draw(): void {
    band.style.cssText = `left: ${(from / WEEKS) * 100}%; width: ${((to - from + 1) / WEEKS) * 100}%`;
    for (const [flag, week, edge, word, day] of [[first, from, from, 'From', days[from]!.from], [last, to, to + 1, 'To', days[to]!.to]] as const) {
      // Moving the flag back by the same share of its own width keeps it inside the strip.
      const share = (edge / WEEKS) * 100;
      flag.style.cssText = `left: ${share}%; transform: translateX(${-share}%)`;
      flag.textContent = `${word} ${shortDayMonth(day)}`;
      flag.setAttribute('aria-valuemin', flag === first ? '0' : String(from));
      flag.setAttribute('aria-valuemax', flag === first ? String(to) : String(WEEKS - 1));
      flag.setAttribute('aria-valuenow', String(week));
      flag.setAttribute('aria-valuetext', `${word} ${dayMonth(day)}`);
    }
  }
  function move(flag: HTMLElement, week: number): void {
    const next = flag === first ? Math.max(0, Math.min(to, week)) : Math.max(from, Math.min(WEEKS - 1, week));
    if (next === (flag === first ? from : to)) return;
    if (flag === first) from = next; else to = next;
    draw();
    onMove();
  }

  for (const flag of [first, last]) {
    const at = () => (flag === first ? from : to);
    let grip: { x: number; week: number } | null = null;
    flag.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      grip = { x: e.clientX, week: at() };
      flag.setPointerCapture(e.pointerId);
    });
    flag.addEventListener('pointermove', (e) => {
      if (grip) move(flag, grip.week + Math.round(((e.clientX - grip.x) / strip.clientWidth) * WEEKS));
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) flag.addEventListener(end, () => { grip = null; });
    flag.addEventListener('keydown', (e) => {
      const to = { ArrowLeft: at() - 1, ArrowDown: at() - 1, ArrowRight: at() + 1, ArrowUp: at() + 1, PageDown: at() - 4, PageUp: at() + 4, Home: 0, End: WEEKS - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      move(flag, to);
    });
  }
  strip.addEventListener('click', (e) => {
    if (!taps) return;
    const box = strip.getBoundingClientRect();
    const week = Math.max(0, Math.min(WEEKS - 1, Math.floor(((e.clientX - box.left) / box.width) * WEEKS)));
    // Outside the flags only one of them can get there. Between them, the nearer one comes.
    const nearer = week > to ? last : week < from ? first : Math.abs(week - from) <= Math.abs(week - to) ? first : last;
    move(nearer, week);
  });
  draw();
  return {
    get: () => [from, to],
    set(a, b) { [from, to] = [a, b]; draw(); },
    tappable(on) { taps = on; strip.classList.toggle('tappable', on); },
  };
}
