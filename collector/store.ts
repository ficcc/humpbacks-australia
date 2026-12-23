import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { countWeeks } from '../shared/forecast.ts';
import type { DataIndex, Encounter, Sighting, Status } from '../shared/types.ts';

export interface Stored {
  sightings: Sighting[];
  whales: Record<string, Encounter[]>;
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

export function readStatus(file: string): Status {
  return existsSync(file) ? readJson<Status>(file) : { sources: {} };
}

/** The last good copy, or null when there is none. */
export function readStored(dir: string): Stored | null {
  if (!existsSync(join(dir, 'index.json'))) return null;
  // Git does not keep empty folders, so one may be missing after a run without that source.
  const all = (sub: string) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)).map((f) => join(dir, sub, f)) : []);
  return {
    sightings: all('sightings').flatMap((f) => readJson<Sighting[]>(f)),
    whales: Object.assign({}, ...all('whales').map((f) => readJson<Record<string, Encounter[]>>(f))) as Record<string, Encounter[]>,
  };
}

function group<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

/** Writes a complete new copy beside the old one, then swaps them, so a crash never leaves half a dataset. */
export function writeStored(dir: string, stored: Stored, status: Status, today: string): void {
  const next = `${dir}.next`;
  const old = `${dir}.old`;
  rmSync(next, { recursive: true, force: true });
  rmSync(old, { recursive: true, force: true });
  mkdirSync(join(next, 'sightings'), { recursive: true });
  mkdirSync(join(next, 'whales'), { recursive: true });
  const write = (path: string, value: unknown) => writeFileSync(join(next, path), JSON.stringify(value));

  const byYear: Record<string, Sighting[]> = {};
  for (const s of stored.sightings) (byYear[s.date.slice(0, 4)] ??= []).push(s);
  const years: DataIndex['years'] = {};
  for (const [year, list] of Object.entries(byYear)) {
    years[year] = list.length;
    write(`sightings/${year}.json`, list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)));
  }
  for (const [shard, entries] of group(Object.entries(stored.whales), ([id]) => id.slice(-2).padStart(2, '0'))) {
    write(`whales/${shard}.json`, Object.fromEntries(entries));
  }
  write('weeks.json', countWeeks(stored.sightings, today));
  write('index.json', { years, status } satisfies DataIndex);

  mkdirSync(dirname(dir), { recursive: true });
  if (existsSync(dir)) renameSync(dir, old);
  renameSync(next, dir);
  rmSync(old, { recursive: true, force: true });
}
