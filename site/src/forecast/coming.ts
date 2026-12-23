import { addDays } from '../../../shared/dates.ts';
import { countedWeeks, says, score, WAIT_DAYS, weekDays, WEEKS, type Forecast, type PlaceId } from '../../../shared/forecast.ts';
import type { Status } from '../../../shared/types.ts';
import { el } from '../dom.ts';
import { joined, longDay, plural, SOURCE_NAME } from '../text.ts';

/** "about 8 times in 10", never quite certain. */
export function howOften(chance: number): string {
  if (chance >= 0.95) return 'almost every time';
  if (chance < 0.05) return 'almost never';
  return `about ${plural(Math.round(chance * 10), 'time')} in 10`;
}

export function tally(mine: number, ours: number, outOf: string): HTMLElement {
  return el('div', { class: 'tally' },
    el('p', { class: 'you' }, el('b', { id: 'my-weeks' }, String(mine)), 'weeks you got right'),
    el('p', { class: 'us' }, el('b', { id: 'our-weeks' }, String(ours)), 'weeks we got right'),
    el('p', {}, outOf));
}

/** How sure each count makes us, which is also the whole of how the forecast works. */
function key({ chances }: Forecast): HTMLElement {
  const [none, one, two, all] = chances.map(howOften);
  const line = (chance: number, words: string) => el('li', {}, el('i', { style: `opacity: ${brightness(chance)}` }), el('span', {}, `${words} We say ${chance > 0.5 ? 'yes' : 'no'}.`));
  return el('ul', { id: 'key' },
    line(chances[3], `All of the last three seasons had a report: another comes ${all}.`), line(chances[2], `Two did: ${two}.`), line(chances[1], `One did: ${one}.`), line(chances[0], `None did: ${none}.`));
}
/** Stretched, so 7 and 9 times in 10 look different. */
export const brightness = (chance: number): string => (0.12 + 0.88 * chance ** 3).toFixed(2);

/** Says when the next week will count, or which source is keeping us waiting. */
function waiting(season: number, counted: boolean[], today: string, status: Status): string {
  const due = addDays(weekDays(season, counted.indexOf(false)).to, WAIT_DAYS);
  const rule = `A week counts ${WAIT_DAYS} days after it ends, so late reports can come in. A very late report can still change a week.`;
  if (today <= due) return rule;
  const { inat, happywhale } = status.sources;
  const have = { inat: inat?.lastSuccess, happywhale: happywhale?.published?.split(',').sort()[0] };
  const late = (['inat', 'happywhale'] as const).filter((s) => !have[s] || have[s] <= due);
  return `${rule} We are waiting for newer reports from ${joined(late.map((s) => SOURCE_NAME[s]))}.`;
}

export interface Coming { season: number; place: PlaceId; f: Forecast; guess: boolean[]; reports: number[]; started: boolean; over: boolean; today: string; status: Status }

/** What to say about a season that is not settled yet. */
export function comingAnswer({ season, place, f, guess, reports, started, over, today, status }: Coming): { verdict: string; more: HTMLElement[] } {
  const ours = says(f, place);
  const yes = `We say yes to ${ours.filter(Boolean).length} of the ${WEEKS} weeks.`;
  if (started && f.locked) {
    const counted = countedWeeks(season, status);
    const n = counted.filter(Boolean).length;
    const [mine, theirs] = [score(guess, reports, counted), score(ours, reports, counted)];
    return {
      verdict: n === 0 ? 'No weeks are counted yet.' : mine > theirs ? 'You are ahead so far!' : mine === theirs ? 'It’s a tie so far!' : 'The forecast is ahead so far.',
      more: [
        ...(n ? [tally(mine, theirs, `out of ${n} so far`), el('p', {}, `${n} of the ${WEEKS} weeks ${n === 1 ? 'is' : 'are'} counted.`)] : [el('p', {}, yes)]),
        el('p', {}, waiting(season, counted, today, status)),
        key(f),
      ],
    };
  }
  const same = guess.filter((g, w) => g === ours[w]).length;
  return {
    verdict: yes,
    more: [
      el('p', {}, `You and the forecast agree on ${same === WEEKS ? 'all ' : ''}${same} weeks.`),
      key(f),
      el('p', {}, f.locked ? `We locked this forecast on ${longDay(f.locked)}, so nobody can change it.`
        : over ? 'This forecast was not locked in time, so it is not marked.' : `This is a first version. It may still change until ${started ? 'we lock it' : '1 May, when we lock it'}.`),
    ],
  };
}
