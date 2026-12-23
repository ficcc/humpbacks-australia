import { countedWeeks, FIRST_LOCK, forecast, fromHash, PLACE_IDS, PLACES, says, score, toHash, weekDays, WEEKS, type Forecast, type Guess, type Locked, type PlaceId, type Weeks } from '../../../shared/forecast.ts';
import type { Status } from '../../../shared/types.ts';
import { byId, el } from '../dom.ts';
import { dayMonth, longDay, plural, shortMonth } from '../text.ts';
import { brightness, comingAnswer, howOften, tally } from './coming.ts';
import { mountFlags } from './flags.ts';
import { mountPlaceMap } from './place-map.ts';

export interface World {
  weeks: Weeks;
  locked: Locked;
  status: Status;
  today: string;
  /** Seasons to play, seasons over but still being counted, and the one to guess next. */
  seasons: { settled: number[]; counting: number[]; next: number };
}

const EVERY = Array<boolean>(WEEKS).fill(true);
const NOTHING = Array<number>(WEEKS).fill(0);
/** The second tap of a double tap was meant for Show, not for the button that took its place. */
const SETTLE_MS = 400;
/** Neither flag gives anything away. */
const START: [number, number] = [10, 19];
const near = (place: PlaceId): string => (place === 'gold-coast' ? 'the ' : '') + PLACES[place].name;
/** A locked forecast is never worked out again. */
const forecastFor = ({ weeks, locked }: Pick<World, 'weeks' | 'locked'>, season: number): Forecast => locked[season] ?? forecast(weeks, season);

export function mountGame(world: World): void {
  const { weeks, status, today, seasons: { settled, counting, next } } = world;
  const game = byId('game');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [bars, said, answer, verdict, more, kept] = [byId('bars'), byId('said'), byId('answer'), byId('verdict'), byId('outcome'), byId('kept')];
  const [show, keep] = [byId('show'), byId('keep')];
  const [onward, again] = [byId<HTMLButtonElement>('onward'), byId<HTMLButtonElement>('again')];
  const offered = [...settled, ...counting, next];
  let place: PlaceId = 'hervey-bay';
  let season = settled.includes(2024) ? 2024 : offered[0]!;

  const isSettled = () => settled.includes(season);
  const hasStarted = (year: number) => today >= weekDays(year, 0).from;

  const flags = mountFlags(() => { forget(); if (game.dataset.open === 'true') close(); });
  const map = mountPlaceMap(byId('places'), (to) => { place = to; fresh(); });
  const seasons = offered.map((year) => {
    const state = settled.includes(year) ? '' : counting.includes(year) ? ': still counting' : hasStarted(year) ? ': now!' : ': not yet!';
    const button = el('button', { type: 'button' }, `${year}${state}`);
    button.addEventListener('click', () => { season = year; fresh(); });
    return { year, button };
  });
  byId('seasons').append(...seasons.map((s) => s.button));
  byId('ticks').append(...['05', '06', '07', '08', '09', '10', '11'].map((m) => {
    const days = (Date.parse(`2025-${m}-15`) - Date.parse('2025-05-01')) / 86_400_000;
    return el('span', { style: `left: ${(days / (WEEKS * 7)) * 100}%` }, shortMonth(`2025-${m}-15`));
  }));
  said.append(...EVERY.map(() => el('i')));

  function question(): string {
    const now = isSettled() ? '' : counting.includes(season) ? 'This season is over, but late reports are still coming in. ' : hasStarted(season) ? 'This season is still going. ' : 'Nobody knows this one yet. ';
    return `${now}When ${season === next ? 'will' : 'did'} people report humpbacks near ${near(place)} in ${season}? Move the two flags to the first and last week.`;
  }
  function setOpen(open: boolean): void {
    game.dataset.open = String(open);
    flags.tappable(!open);
    bars.hidden = answer.hidden = onward.hidden = again.hidden = !open;
    show.hidden = open;
  }
  function close(): void {
    setOpen(false);
    bars.replaceChildren();
    byId('bars-title').textContent = 'Your guess';
  }
  /** The address stops holding a guess as soon as it is no longer the one on the page. */
  function forget(): void {
    kept.replaceChildren();
    byId('ask').textContent = question();
    if (location.hash.startsWith('#guess=')) history.replaceState(null, '', location.pathname + location.search);
  }
  function fresh(guess: [number, number] = START): void {
    map.choose(place);
    for (const s of seasons) s.button.setAttribute('aria-pressed', String(s.year === season));
    show.textContent = isSettled() ? 'Show what happened' : hasStarted(season) ? 'Show what we know so far' : 'Show our forecast';
    keep.hidden = isSettled();
    flags.set(...guess);
    forget();
    close();
  }

  function drawBars(reports: number[], f: Forecast, counted: boolean[]): void {
    const most = Math.max(1, ...reports);
    const ours = says(f, place);
    const started = hasStarted(season);
    bars.replaceChildren(...reports.map((n, w) => {
      const said = started ? `We said ${ours[w] ? 'yes' : 'no'}.` : `We say ${ours[w] ? 'yes' : 'no'}.`;
      const what = !started ? `a report comes ${howOften(f.chances[f.counts[place][w]!]!)}`
        : counted[w] ? (n ? plural(n, 'report') : 'no reports') : `${n ? plural(n, 'report') : 'no reports'} so far, not counted yet`;
      return el('li', { class: `${n ? 'some' : ''}${counted[w] ? '' : ' early'}`, style: `--tall: ${n ? Math.round(18 + 82 * Math.sqrt(n / most)) : 0}%` },
        el('span', { class: 'unseen' }, `${dayMonth(weekDays(season, w).from)}: ${what}. ${said}`));
    }));
    byId('bars-title').textContent = !started ? 'Your guess' : counted.every(Boolean) ? 'Real reports. A taller bar means more reports that week.' : 'Real reports so far. Paler weeks are not counted yet.';
  }
  function drawForecast(f: Forecast): void {
    const ours = says(f, place);
    for (const [w, cell] of ([...said.children] as HTMLElement[]).entries()) {
      cell.classList.toggle('yes', ours[w]!);
      cell.classList.toggle('odds', !isSettled());
      cell.style.opacity = isSettled() ? '' : brightness(f.chances[f.counts[place][w]!]!);
    }
    const title = f.locked ? `Our forecast, locked on ${longDay(f.locked)}`
      : isSettled() && season >= FIRST_LOCK ? `Our forecast, worked out afterwards from seasons before ${season}. It was not locked in time.`
        : isSettled() ? `Our forecast, made only from seasons before ${season}` : `Our forecast for ${season}`;
    byId('said-title').textContent = isSettled() ? title : `${title}. Brighter means more likely.`;
  }

  function open(): void {
    const reports = weeks[place][season] ?? NOTHING;
    const f = forecastFor(world, season);
    const [from, to] = flags.get();
    const guess = EVERY.map((_, w) => w >= from && w <= to);
    drawBars(reports, f, isSettled() ? EVERY : countedWeeks(season, status));
    drawForecast(f);
    if (isSettled()) {
      const [mine, theirs] = [score(guess, reports, EVERY), score(says(f, place), reports, EVERY)];
      verdict.textContent = mine > theirs ? 'You beat the forecast!' : mine === theirs ? 'It’s a tie!' : 'The forecast won this time.';
      more.replaceChildren(tally(mine, theirs, `out of ${WEEKS}`), el('p', { class: 'small' }, 'A week is right when it is between your flags and had a report, or outside them and had none.'));
    } else {
      const words = comingAnswer({ season, place, f, guess, reports, started: hasStarted(season), over: counting.includes(season), today, status });
      verdict.textContent = words.verdict;
      more.replaceChildren(...words.more);
    }
    setOpen(true);
  }
  function reveal(): void {
    open();
    onward.disabled = again.disabled = true;
    setTimeout(() => { onward.disabled = again.disabled = false; }, SETTLE_MS);
    verdict.focus({ preventScroll: true });
    // Everything new, or as much as fits from the top of it.
    const moves = byId('moves');
    const fits = moves.getBoundingClientRect().bottom - byId('weeks-box').getBoundingClientRect().top < innerHeight;
    (fits ? moves : answer).scrollIntoView({ block: fits ? 'nearest' : 'start', behavior: calm ? 'instant' : 'smooth' });
  }

  async function keepGuess(): Promise<void> {
    const [from, to] = flags.get();
    history.replaceState(null, '', toHash({ season, place, from, to }));
    try {
      await navigator.clipboard.writeText(location.href);
      kept.replaceChildren(el('p', {}, 'Link copied. Paste it somewhere safe, and open it again to see how you did. We do not keep it.'));
    } catch {
      const link = el('input', { type: 'text', readonly: '', 'aria-label': 'Link to your guess' });
      link.value = location.href;
      kept.replaceChildren(el('p', {}, 'Copy this link and paste it somewhere safe. We do not keep it.'), link);
      link.focus();
      link.select();
    }
  }
  function openKept(guess: Guess | null): boolean {
    if (!guess || !offered.includes(guess.season)) return false;
    const hash = location.hash;
    ({ season, place } = guess);
    fresh([guess.from, guess.to]);
    history.replaceState(null, '', hash);
    byId('ask').textContent = `This is the guess you kept for ${near(place)} in ${season}.`;
    open();
    return true;
  }

  show.addEventListener('click', reveal);
  keep.addEventListener('click', () => { void keepGuess(); });
  again.addEventListener('click', () => { forget(); close(); byId('first').focus(); });
  onward.addEventListener('click', () => {
    place = PLACE_IDS[(PLACE_IDS.indexOf(place) + 1) % PLACE_IDS.length]!;
    fresh();
    byId('ask').focus();
  });
  addEventListener('hashchange', () => { openKept(fromHash(location.hash)); });
  if (!openKept(fromHash(location.hash))) fresh();
}

const mean = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

/** Each place's average, next to simply repeating the season before. */
export function mountScores(world: World): void {
  const { weeks, seasons: { settled } } = world;
  if (settled.length === 0) return;
  const rows = PLACE_IDS.map((p) => {
    const each = settled.map((year) => {
      const reports = weeks[p][year]!;
      return { ours: score(says(forecastFor(world, year), p), reports, EVERY), copy: score((weeks[p][year - 1] ?? NOTHING).map((n) => n > 0), reports, EVERY) };
    });
    return { name: PLACES[p].name, ours: mean(each.map((e) => e.ours)), copy: mean(each.map((e) => e.copy)) };
  });
  const alike = Math.abs(mean(rows.map((r) => r.ours)) - mean(rows.map((r) => r.copy))) < 1;
  const cell = (n: number) => el('td', {}, String(Math.round(n * 10) / 10));
  byId('scores').replaceChildren(
    el('table', {},
      el('caption', {}, `Weeks right out of ${WEEKS}, on average, from ${settled[0]} to ${settled.at(-1)}`),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Place'), el('th', { scope: 'col' }, 'Our forecast'), el('th', { scope: 'col' }, 'Copying last year'))),
      el('tbody', {}, ...rows.map((r) => el('tr', {}, el('th', { scope: 'row' }, r.name), cell(r.ours), cell(r.copy))))),
    ...(alike ? [el('p', {}, 'Copying last year does about as well as our forecast. What ours adds is how sure to be.')] : []));
}
