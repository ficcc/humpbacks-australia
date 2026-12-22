import { appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { daysBetween, todayInSydney } from '../shared/dates.ts';
import type { Encounter, Sighting, Source, SourceStatus, Status } from '../shared/types.ts';
import { collectHappywhale, happywhaleVersion } from './happywhale.ts';
import { makeGetJson, type GetJson } from './http.ts';
import { collectInat } from './inaturalist.ts';
import { readStatus, readStored, writeStored } from './store.ts';
import { validate, validateWhales } from './validate.ts';

const REFETCH_DAYS = 30;

interface Deps { get: GetJson; dataDir: string; statusFile: string; now: Date; log?: (line: string) => void }
type Fresh = { sightings: Sighting[]; whales?: Record<string, Encounter[]>; published?: string };

export async function runCollector({ get, dataDir, statusFile, now, log = console.log }: Deps): Promise<{ failed: Source[] }> {
  const today = todayInSydney(now);
  const before = readStatus(statusFile);
  const stored = readStored(dataDir);
  if (!stored && Object.keys(before.sources).length > 0) throw new Error('stored data is missing although an earlier run succeeded');

  const status: Status = { sources: {} };
  const failed: Source[] = [];
  const sightings: Sighting[] = [];
  let whales = stored?.whales ?? {};

  /** `fetchFresh` returns null when the source has not changed since the last good copy. */
  async function collect(source: Source, fetchFresh: (last?: SourceStatus) => Promise<Fresh | null>): Promise<void> {
    const last = before.sources[source];
    const keep = () => sightings.push(...(stored?.sightings.filter((s) => s.source === source) ?? []));
    try {
      const fresh = await fetchFresh(last);
      if (!fresh) {
        keep();
        status.sources[source] = { ...last!, lastChecked: today, lastSuccess: today };
        log(`${source}: unchanged, ${last!.count} records`);
        return;
      }
      const problems = validate(fresh.sightings, last?.count ?? null, today);
      if (fresh.whales) problems.push(...validateWhales(fresh.whales, last?.whales ?? null, today));
      if (problems.length > 0) throw new Error(problems.join('; '));
      const newestRecord = fresh.sightings.reduce((max, s) => (s.date > max ? s.date : max), '');
      sightings.push(...fresh.sightings);
      if (fresh.whales) whales = fresh.whales;
      status.sources[source] = {
        lastChecked: today, lastSuccess: today, fetchedAt: today, newestRecord, count: fresh.sightings.length,
        ...(fresh.whales ? { whales: Object.keys(fresh.whales).length } : {}),
        ...(fresh.published ? { published: fresh.published } : {}),
      };
      log(`${source}: ok, ${fresh.sightings.length} records, newest ${newestRecord}`);
    } catch (error) {
      failed.push(source);
      keep();
      if (last) status.sources[source] = { ...last, lastChecked: today };
      log(`${source}: FAILED, keeping the last good copy. ${(error as Error).message}`);
    }
  }

  await collect('inat', async () => ({ sightings: await collectInat(get, today) }));
  await collect('happywhale', async (last) => {
    const published = await happywhaleVersion(get);
    if (last?.published === published && daysBetween(last.fetchedAt, today) < REFETCH_DAYS) return null;
    return { ...(await collectHappywhale(get, today)), published };
  });

  if (sightings.length === 0) throw new Error('no source could be collected');
  writeStored(dataDir, { sightings, whales }, status);
  writeFileSync(statusFile, `${JSON.stringify(status, null, 2)}\n`);
  return { failed };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The tracked status.json belongs to the daily run on GitHub, which has its own copy of the data.
  const statusFile = process.env.GITHUB_ACTIONS ? 'status.json' : 'status.local.json';
  const { failed } = await runCollector({ get: makeGetJson(), dataDir: 'site/public/data', statusFile, now: new Date() });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `failed=${failed.join(',')}\n`);
}
