import { forecast, PLACE_IDS, PLACES, says, score, weekDays, WEEKS, type Forecast, type PlaceId, type Weeks } from '../../../shared/forecast.ts';
import { byId, el } from '../dom.ts';
import { dayMonth, plural, shortMonth } from '../text.ts';
import { mountFlags } from './flags.ts';
import { mountPlaceMap } from './place-map.ts';

export interface World { weeks: Weeks; settled: number[] }

const EVERY = Array<boolean>(WEEKS).fill(true);
/** The second tap of a double tap was meant for Show, not for the button that took its place. */
const SETTLE_MS = 400;
/** Neither flag gives anything away. */
const START: [number, number] = [10, 19];
export const NEAR: Record<PlaceId, string> = { ...Object.fromEntries(PLACE_IDS.map((p) => [p, PLACES[p].name])) as Record<PlaceId, string>, 'gold-coast': 'the Gold Coast and Byron Bay' };

export function mountGame({ weeks, settled }: World): void {
  const game = byId('game');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [bars, said, answer, verdict, show, onward, again] = [byId('bars'), byId('said'), byId('answer'), byId('verdict'), byId('show'), byId<HTMLButtonElement>('onward'), byId<HTMLButtonElement>('again')];
  let place: PlaceId = 'hervey-bay';
  let season = settled.includes(2024) ? 2024 : settled.at(-1)!;

  const flags = mountFlags(() => { if (game.dataset.open === 'true') close(); });
  const map = mountPlaceMap(byId('places'), (to) => { place = to; fresh(); });
  const seasons = settled.map((year) => {
    const button = el('button', { type: 'button' }, String(year));
    button.addEventListener('click', () => { season = year; fresh(); });
    return { year, button };
  });
  byId('seasons').append(...seasons.map((s) => s.button));
  byId('ticks').append(...['05', '06', '07', '08', '09', '10', '11'].map((m) => {
    const days = (Date.parse(`2025-${m}-15`) - Date.parse('2025-05-01')) / 86_400_000;
    return el('span', { style: `left: ${(days / (WEEKS * 7)) * 100}%` }, shortMonth(`2025-${m}-15`));
  }));
  said.append(...EVERY.map(() => el('i')));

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
  function fresh(): void {
    map.choose(place);
    for (const s of seasons) s.button.setAttribute('aria-pressed', String(s.year === season));
    byId('ask').textContent = `When did people report humpbacks near ${NEAR[place]} in ${season}? Move the two flags to the first and last week.`;
    show.textContent = 'Show what happened';
    flags.set(...START);
    close();
  }

  function drawBars(reports: number[], ours: boolean[]): void {
    const most = Math.max(1, ...reports);
    bars.replaceChildren(...reports.map((n, w) => el('li', { style: `--tall: ${n ? Math.round(18 + 82 * Math.sqrt(n / most)) : 0}%` },
      el('span', { class: 'unseen' }, `${dayMonth(weekDays(season, w).from)}: ${n ? plural(n, 'report') : 'no reports'}. We said ${ours[w] ? 'yes' : 'no'}.`))));
    byId('bars-title').textContent = 'Real reports. A taller bar means more reports that week.';
  }

  function open(): void {
    const reports = weeks[place][season]!;
    const f: Forecast = forecast(weeks, season);
    const ours = says(f, place);
    const [from, to] = flags.get();
    const mine = score(EVERY.map((_, w) => w >= from && w <= to), reports, EVERY);
    const theirs = score(ours, reports, EVERY);
    drawBars(reports, ours);
    for (const [w, cell] of [...said.children].entries()) cell.classList.toggle('yes', ours[w]);
    byId('said-title').textContent = `Our forecast, made only from seasons before ${season}`;
    verdict.textContent = mine > theirs ? 'You beat the forecast!' : mine === theirs ? 'It’s a tie!' : 'The forecast won this time.';
    byId('more').replaceChildren(
      el('div', { class: 'tally' },
        el('p', { class: 'you' }, el('b', { id: 'my-weeks' }, String(mine)), 'weeks you got right'),
        el('p', { class: 'us' }, el('b', { id: 'our-weeks' }, String(theirs)), 'weeks we got right'),
        el('p', {}, `out of ${WEEKS}`)),
      el('p', { class: 'small' }, 'A week is right when it is between your flags and had a report, or outside them and had none.'));
    setOpen(true);
    onward.disabled = again.disabled = true;
    setTimeout(() => { onward.disabled = again.disabled = false; }, SETTLE_MS);
    verdict.focus({ preventScroll: true });
    byId('moves').scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
  }

  show.addEventListener('click', open);
  again.addEventListener('click', () => { close(); byId('first').focus(); });
  onward.addEventListener('click', () => {
    place = PLACE_IDS[(PLACE_IDS.indexOf(place) + 1) % PLACE_IDS.length]!;
    fresh();
    byId('ask').focus();
  });
  fresh();
}

const mean = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

/** Each place's average, next to simply repeating the season before. */
export function mountScores({ weeks, settled }: World): void {
  const rows = PLACE_IDS.map((p) => {
    const each = settled.map((year) => {
      const reports = weeks[p][year]!;
      return { ours: score(says(forecast(weeks, year), p), reports, EVERY), copy: score((weeks[p][year - 1] ?? []).map((n) => n > 0), reports, EVERY) };
    });
    return { name: PLACES[p].name, ours: mean(each.map((e) => e.ours)), copy: mean(each.map((e) => e.copy)) };
  });
  const near = Math.abs(mean(rows.map((r) => r.ours)) - mean(rows.map((r) => r.copy))) < 1;
  const cell = (n: number) => el('td', {}, String(Math.round(n * 10) / 10));
  byId('scores').replaceChildren(
    el('table', {},
      el('caption', {}, `Weeks right out of ${WEEKS}, on average, from ${settled[0]} to ${settled.at(-1)}`),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Place'), el('th', { scope: 'col' }, 'Our forecast'), el('th', { scope: 'col' }, 'Copying last year'))),
      el('tbody', {}, ...rows.map((r) => el('tr', {}, el('th', { scope: 'row' }, r.name), cell(r.ours), cell(r.copy))))),
    ...(near ? [el('p', {}, 'Copying last year does about as well as our forecast. What ours adds is how sure to be.')] : []));
}
