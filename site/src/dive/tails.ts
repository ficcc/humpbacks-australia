import { byId, el } from '../dom.ts';
import { scatter } from './canvas.ts';

const STYLES = ['Mostly dark, with # pale marks', 'Pale, with a dark middle and # dark marks', 'Pale, with a dark top and # dark marks'] as const;
const styleOf = (seed: number) => seed % 3;
const marksOf = (seed: number) => 3 + (Math.floor(seed / 3) % 5);
/** The same tail in words, so the game can be played without seeing it. */
export const describeTail = (seed: number): string => STYLES[styleOf(seed)]!.replace('#', String(marksOf(seed)));

const HALF = 'M100 27C109 14 128 13 148 17C168 21 184 15 197 3C194 30 173 50 143 59C122 65 109 74 107 91L100 91';
let drawn = 0;

/** An invented tail. The same seed always has the same pattern. */
export function tailSvg(seed: number, tilt = 0): string {
  const random = scatter(seed * 7919 + 13);
  const [dark, pale] = ['#22404f', '#e9f1ec'];
  const [base, mark] = styleOf(seed) === 0 ? [dark, pale] : [pale, dark];
  const marks = Array.from({ length: marksOf(seed) }, (_, i) => {
    const [x, y] = [118 + random() * 58, 22 + random() * 24];
    const shape = random() < 0.6
      ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(5 + random() * 8).toFixed(1)}" ry="${(3 + random() * 4).toFixed(1)}" fill="${mark}"/>`
      : `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l${(9 + random() * 14).toFixed(1)} ${(-6 + random() * 12).toFixed(1)}" stroke="${mark}" stroke-width="${(2 + random() * 2).toFixed(1)}" stroke-linecap="round"/>`;
    return { left: i % 2 === 0, shape };
  });
  const patch = [
    '',
    `<path d="M100 10L122 12C118 34 130 48 150 56L120 92L100 92Z" fill="${dark}"/>`,
    `<path d="M100 10L200 0L196 14C160 32 126 32 116 92L100 92Z" fill="${dark}"/>`,
  ][styleOf(seed)]!;
  const id = `tail-${++drawn}`;
  const half = (left: boolean) => `<g${left ? ' transform="translate(200 0) scale(-1 1)"' : ''}><path d="${HALF}Z" fill="${base}"/><g clip-path="url(#${id})">${patch}${marks.filter((m) => m.left === left).map((m) => m.shape).join('')}</g><path d="${HALF}" fill="none" stroke="#7fa6a8" stroke-width="1.6" stroke-linejoin="round"/></g>`;
  return `<svg viewBox="-4 -6 208 102" aria-hidden="true"><clipPath id="${id}"><path d="${HALF}Z"/></clipPath><g transform="rotate(${tilt} 100 50)">${half(true)}${half(false)}</g></svg>`;
}

/** Each set of three starts easy and ends with three tails of the same kind. */
export const ROUNDS: { answer: number; choices: number[] }[] = [
  { answer: 4, choices: [2, 4, 9] },
  { answer: 6, choices: [6, 12, 10] },
  { answer: 5, choices: [8, 11, 5] },
  { answer: 7, choices: [3, 14, 7] },
  { answer: 20, choices: [20, 13, 17] },
  { answer: 22, choices: [19, 22, 25] },
];
const SET = 3;

export function mountTails(): void {
  const target = byId('target');
  const picks = byId('picks');
  const verdict = byId('verdict');
  const next = byId<HTMLButtonElement>('next-tail');
  target.setAttribute('role', 'img');
  let round = 0;

  function deal(): void {
    const { answer, choices } = ROUNDS[round % ROUNDS.length]!;
    let found = false;
    target.innerHTML = tailSvg(answer, -6);
    target.setAttribute('aria-label', `The tail you saw. ${describeTail(answer)}`);
    verdict.textContent = '';
    next.hidden = true;
    picks.replaceChildren(...choices.map((seed, i) => {
      const button = el('button', { type: 'button', 'aria-label': `Tail ${i + 1}. ${describeTail(seed)}` });
      button.innerHTML = tailSvg(seed, i * 3 - 2);
      button.addEventListener('click', () => {
        if (found) return;
        if (seed !== answer) {
          button.classList.add('no');
          verdict.textContent = 'Not that one. Look at the pattern again.';
          return;
        }
        found = true;
        button.classList.add('yes');
        const done = round % SET === SET - 1;
        verdict.textContent = done ? 'You found all three!' : 'Yes! Same whale.';
        next.textContent = done ? 'Play again' : 'Next tail';
        next.hidden = false;
      });
      return button;
    }));
  }
  next.addEventListener('click', () => {
    round++;
    deal();
    picks.querySelector('button')!.focus({ preventScroll: true });
  });
  deal();
}
