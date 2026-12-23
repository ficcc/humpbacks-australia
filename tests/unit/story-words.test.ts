import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { kmBetween } from '../../shared/geo.ts';
import type { Track } from '../../shared/types.ts';
import { kmByDay } from '../../site/src/journey.ts';
import { dayMonth, longDay } from '../../site/src/text.ts';
import { isLeg, isScene, LEG_IDS, scrollFor, storyAt, weeksFrom, type LegId, type PartId, type Span } from '../../site/src/tale.ts';

/* Reads the page itself, so a changed sentence, height or bar is held against the whale's real track. */
const track = JSON.parse(readFileSync('site/src/layers/opening-track.json', 'utf8')) as Track;
const page = readFileSync('site/journey.html', 'utf8');
const km = kmByDay(track);
const days = track.days;
const on = (date: string) => days.findIndex(([d]) => d === date);

interface Beat { at: number; title: string; text: string }
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const parts = [...page.matchAll(/data-part="([a-z]+)" style="--tall: (\d+)"/g)].map((m) => ({ id: m[1] as PartId, tall: Number(m[2]), from: m.index }));
const beatsOf = (id: LegId): Beat[] => {
  const i = parts.findIndex((p) => p.id === id);
  return [...page.slice(parts[i]!.from, parts[i + 1]?.from).matchAll(/class="beat" data-at="([\d.]+)"><h3>(.*?)<\/h3>(?:<p>(.*?)<\/p>)?<\/div>/g)].map((m) => ({ at: Number(m[1]), title: plain(m[2]!), text: plain(m[3] ?? '') }));
};
const says = (id: LegId) => beatsOf(id).map((b) => `${b.title} ${b.text}`).join(' ');
const nearest = (lon: number, lat: number) => { const far = days.map(([, x, y]) => kmBetween(x, y, lon, lat)); return far.indexOf(Math.min(...far)); };

test('the page has every part once, in order', () => {
  expect(parts.map((p) => p.id)).toEqual(['tag', 'size', 'south', 'breath', 'eden', 'lunch', 'ocean', 'race', 'ice', 'song', 'silence', 'back', 'tails', 'up']);
  for (const id of LEG_IDS) expect(beatsOf(id)[0]!.at, id).toBe(0);
});

test('it is at most 33 screens long, and every sentence holds for at least half of one', () => {
  expect(parts.reduce((sum, p) => sum + p.tall, 0)).toBeLessThanOrEqual(3300);
  for (const { id, tall } of parts) if (isLeg(id)) [...beatsOf(id).map((b) => b.at), 1].slice(1).forEach((end, i) => expect((end - beatsOf(id)[i]!.at) * (tall - 100), id).toBeGreaterThanOrEqual(49.9));
});

test('with the page as it is, the water covers every game and no words', () => {
  let top = 0;
  const spans: Span[] = parts.map(({ id, tall }) => { const s = { id, top, height: tall * 8 }; top += s.height; return s; });
  for (const { id } of spans) if (id !== 'up') expect(storyAt(scrollFor({ part: id, p: 0 }, spans, 800), spans, 800).water, id).toBe(isScene(id) ? 1 : 0);
});

describe('every dated sentence is true of the track', () => {
  test('the first day and the last', () => {
    expect(beatsOf('tag')[0]!.title).toBe(longDay(days[0]![0]));
    expect(beatsOf('silence')[0]).toMatchObject({ title: longDay(days.at(-1)![0]), text: `Day ${days.length - 1}. The tag calls once more.` });
  });
  test('it passes each town on the day it was nearest', () => {
    expect(beatsOf('south')[1]).toMatchObject({ title: dayMonth(days[nearest(153.4, -28)]![0]), text: 'It passes the Gold Coast, five days after it got its tag.' });
    expect(nearest(153.4, -28)).toBe(5);
    expect(beatsOf('south')[2]!.title).toBe(dayMonth(days[nearest(151.2, -33.87)]![0]));
    expect(beatsOf('eden')[1]!.title).toBe(dayMonth(days[nearest(149.9, -37.07)]![0]));
  });
  test('the distances', () => {
    expect(says('south')).toContain(`About ${Math.round(km[on('2010-10-31')]! / 100) * 100} km so far.`);
    expect(says('ice')).toContain('more than 5,000 km');
    expect(km[on('2010-12-31')]).toBeGreaterThan(5000);
    expect(says('silence')).toContain('about 6,200 km');
    expect(Math.round(km.at(-1)! / 100) * 100).toBe(6200);
  });
  test('it goes south, first down the coast and then across the open sea', () => {
    for (const [i, [date, , lat]] of days.entries()) if (date.startsWith('2010-12')) expect(lat, date).toBeLessThan(days[i - 7]![2]);
    // More than a week near the top of Tasmania: within 150 km of its north-east corner, on days in a row.
    const near = days.flatMap(([, lon, lat], i) => (kmBetween(lon, lat, 148.2, -40.9) < 150 ? [i] : []));
    expect(near.length).toBeGreaterThan(8);
    expect(near.at(-1)! - near[0]!).toBe(near.length - 1);
  });
  test('Christmas Eve to New Year’s Eve was one of its fastest weeks', () => {
    const weeks = days.slice(0, -7).map((_, i) => km[i + 7]! - km[i]!);
    expect(weeks.toSorted((a, b) => b - a).indexOf(weeks[on('2010-12-24')]!)).toBeLessThan(3);
  });
  test('it had crossed into Antarctic waters by New Year’s Eve', () => {
    expect(days.find(([, , lat]) => lat < -60)![0] <= '2010-12-31').toBe(true);
  });
  test('Macquarie Island was about 155 km away on 16 December', () => {
    const i = nearest(158.9, -54.6);
    expect(days[i]![0]).toBe('2010-12-16');
    expect(kmBetween(days[i]![1], days[i]![2], 158.9, -54.6)).toBeCloseTo(155, -1);
  });
  test('the five bars', () => {
    const bars = [...page.matchAll(/<li style="--long: (\d+)%">(.*?): (\d+) km<\/li>/g)].map((m) => ({ long: Number(m[1]), from: m[2], km: Number(m[3]) }));
    const weeks = weeksFrom(track);
    expect(bars).toEqual(weeks.map((w) => ({ long: Math.round((w.km / weeks[0]!.km) * 100), from: dayMonth(w.from), km: w.km })));
  });
});

test('the page does not say what is not so', () => {
  for (const wrong of ['last land', 'asleep', 'south every day', 'near Antarctica in 2010']) expect(page).not.toContain(wrong);
});
