import type { Track } from '../../shared/types.ts';
import { byId } from './dom.ts';
import { raceAt, raceSays, WEEK_HOURS, type By } from './race.ts';
import type { Story } from './story.ts';

/** A week goes by in this many seconds. */
const SECONDS = 12;

/** Race the whale for a week. It draws nothing itself: `story` moves the two along the map. */
export function mountRace(story: Story, calm: boolean): { active(on: boolean): void } {
  const go = byId<HTMLButtonElement>('off');
  const clock = byId('clock');
  const winner = byId('winner');
  const ways = [...document.querySelectorAll<HTMLButtonElement>('[data-by]')];
  let track: Track | null = null;
  let by: By = 'walk';
  let hours: number | null = null;
  let running = 0;
  let before = 0;

  function show(): void {
    if (!track || hours === null) return;
    const now = raceAt(hours, by, track);
    const words = raceSays(now, hours);
    if (clock.textContent !== words) clock.textContent = words;
    // The clock ticks silently. Only the start and the result are read out.
    if (now.over) winner.textContent = words;
    story.race(now);
  }
  function stop(): void { cancelAnimationFrame(running); running = 0; }
  function reset(): void {
    stop();
    hours = null;
    clock.textContent = winner.textContent = '';
    go.textContent = 'Start the race';
    story.race(null);
  }
  function frame(at: number): void {
    hours = Math.min(WEEK_HOURS, hours! + (Math.min(100, at - before) / 1000) * (WEEK_HOURS / SECONDS));
    before = at;
    show();
    running = hours < WEEK_HOURS ? requestAnimationFrame(frame) : 0;
  }

  for (const way of ways) {
    way.addEventListener('click', () => {
      by = way.dataset.by as By;
      for (const w of ways) w.setAttribute('aria-pressed', String(w === way));
      reset();
    });
  }
  go.addEventListener('click', () => {
    stop();
    go.textContent = 'Race again';
    winner.textContent = 'The race has started.';
    hours = calm ? WEEK_HOURS : 0;
    show();
    if (!calm) { before = performance.now(); running = requestAnimationFrame(frame); }
  });
  void story.track.then((t) => { track = t; });

  // A race left midway is over. A finished one keeps its answer.
  return { active(on) { if (!on && running) reset(); } };
}
