/** Works out our own findings from one day's data and saves only the sums. Run by hand: npx tsx scripts/findings.ts <data folder> */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CalendarFinding, Findings, TripFinding } from '../content/schema.ts';
import { readStored } from '../collector/store.ts';
import { daysBetween } from '../shared/dates.ts';
import { isNear, type PlaceId } from '../shared/forecast.ts';
import { isVague } from '../shared/places.ts';
import type { DataIndex, Sighting } from '../shared/types.ts';

const SWAPS = 2000;
const LONGEST_TRIP = 60;

const middle = (values: number[]): number => {
  const s = values.toSorted((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};
const yearOf = (day: string): number => Number(day.slice(0, 4));
const dayOfYear = (day: string): number => daysBetween(`${day.slice(0, 4)}-01-01`, day);

/** Each recognised whale's well placed reports, oldest first. */
function histories(sightings: Sighting[]): Map<string, Sighting[]> {
  const whales = new Map<string, Sighting[]>();
  const usable = sightings.filter((s) => s.whale && !isVague(s)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const s of usable) {
    if (!whales.has(s.whale!)) whales.set(s.whale!, []);
    whales.get(s.whale!)!.push(s);
  }
  return whales;
}

/** The same numbers every time, so anyone can repeat the sums. */
function dice(): () => number {
  let a = 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Is a whale's first day at a place closer to its own first day in another year than to other whales' first days? */
export function findCalendar(sightings: Sighting[], place: PlaceId): CalendarFinding {
  const pairs: { from: number; year: number; to: number }[] = [];
  const whales = new Set<string>();
  for (const [whale, history] of [...histories(sightings)].sort(([a], [b]) => a.localeCompare(b))) {
    const first = new Map<number, number>();
    for (const s of history) if (isNear(s, place) && !first.has(yearOf(s.date))) first.set(yearOf(s.date), dayOfYear(s.date));
    const years = [...first.keys()];
    for (const [i, year] of years.entries()) {
      if (i === 0) continue;
      pairs.push({ from: first.get(years[i - 1]!)!, year, to: first.get(year)! });
      whales.add(whale);
    }
  }
  // Swapping the later days among whales seen that same year shows how close any two whales are.
  const byYear = new Map<number, typeof pairs>();
  for (const p of pairs) byYear.set(p.year, [...(byYear.get(p.year) ?? []), p]);
  const roll = dice();
  const swapped = Array.from({ length: pairs.length ? SWAPS : 0 }, () => middle([...byYear.values()].flatMap((list) => {
    const days = list.map((p) => p.to);
    for (let i = days.length - 1; i > 0; i--) {
      const j = Math.floor(roll() * (i + 1));
      [days[i], days[j]] = [days[j]!, days[i]!];
    }
    return list.map((p, i) => Math.abs(p.from - days[i]!));
  })));
  return { whales: whales.size, pairs: pairs.length, same: middle(pairs.map((p) => Math.abs(p.from - p.to))), others: middle(swapped) };
}

/** How long after a report near one place a whale's next report was near another, in the same season. */
export function findTrips(sightings: Sighting[], from: PlaceId, to: PlaceId): TripFinding {
  const days: number[] = [];
  for (const history of histories(sightings).values()) {
    for (const [i, next] of history.entries()) {
      const last = history[i - 1];
      if (!last || yearOf(last.date) !== yearOf(next.date) || !isNear(last, from) || !isNear(next, to)) continue;
      const took = daysBetween(last.date, next.date);
      if (took >= 1 && took <= LONGEST_TRIP) days.push(took);
    }
  }
  days.sort((a, b) => a - b);
  const last = Math.max(0, days.length - 1);
  return { trips: days.length, days: middle(days), low: days[Math.floor(last * 0.25)] ?? 0, high: days[Math.ceil(last * 0.75)] ?? 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stored = readStored(process.argv[2]!);
  if (!stored) throw new Error('no data in that folder');
  const { sightings } = stored;
  const found: Findings = {
    date: (JSON.parse(readFileSync(`${process.argv[2]}/index.json`, 'utf8')) as DataIndex).status.sources.happywhale!.lastSuccess,
    calendar: { 'hervey-bay': findCalendar(sightings, 'hervey-bay'), 'gold-coast': findCalendar(sightings, 'gold-coast') },
    trips: { 'gold-coast': findTrips(sightings, 'hervey-bay', 'gold-coast'), sydney: findTrips(sightings, 'hervey-bay', 'sydney'), eden: findTrips(sightings, 'hervey-bay', 'eden') },
  };
  writeFileSync('content/findings.json', `${JSON.stringify(found, null, 2)}\n`);
  console.log(JSON.stringify(found, null, 1));
}
