import { exactDay } from '../shared/dates.ts';
import type { Encounter, Licence, Sighting } from '../shared/types.ts';
import type { GetJson } from './http.ts';
import { round2 } from './inaturalist.ts';

/** Happywhale's South Pacific, Indian Ocean and Southern Ocean humpback datasets on GBIF. */
const DATASETS = ['519461fd-3978-4f40-b73a-7dac4a50e21b', '2144434e-9e31-4558-8616-a2a301d02dc8', 'a1d3149a-899c-431b-b8f0-16df4eaaaa40'];
const HUMPBACK = '5220086';
const PAGE = 300;

function toLicence(url: unknown): Licence | null {
  if (typeof url !== 'string') return null;
  if (url.includes('/publicdomain/zero/')) return 'cc0';
  const kind = /\/licenses\/([a-z-]+)\//.exec(url)?.[1];
  return kind === 'by' || kind === 'by-sa' || kind === 'by-nc' || kind === 'by-nc-sa' ? `cc-${kind}` : null;
}

interface Parsed { encounter: Encounter; whale: string | null; inAustralia: boolean }

/** Copies the allowed fields one by one, so photographers' names never leave memory. */
function parse(raw: unknown, today: string): Parsed | null {
  const r = raw as Record<string, unknown>;
  const licence = toLicence(r.license);
  const date = typeof r.eventDate === 'string' ? exactDay(r.eventDate) : null;
  const lat = r.decimalLatitude;
  const lon = r.decimalLongitude;
  if (!licence || !date || date > today || typeof r.occurrenceID !== 'string' || typeof lat !== 'number' || typeof lon !== 'number') return null;
  const accuracy = r.coordinateUncertaintyInMeters;
  return {
    encounter: {
      id: r.occurrenceID, date, lat: round2(lat), lon: round2(lon),
      accuracyM: typeof accuracy === 'number' ? Math.round(accuracy) : null, blurred: false, licence,
    },
    whale: typeof r.organismID === 'string' ? (/\/individual\/(\d+)$/.exec(r.organismID)?.[1] ?? null) : null,
    inAustralia: r.countryCode === 'AU',
  };
}

export async function happywhaleVersion(get: GetJson): Promise<string> {
  const dates: string[] = [];
  for (const key of DATASETS) {
    const { pubDate } = (await get(`https://api.gbif.org/v1/dataset/${key}`)) as { pubDate?: string };
    if (typeof pubDate !== 'string') throw new Error('GBIF sent an unexpected reply');
    dates.push(pubDate.slice(0, 10));
  }
  return dates.join(',');
}

interface Reply { results?: unknown[]; endOfRecords?: boolean; facets?: { counts?: { name: string; count: number }[] }[] }

/** Every humpback record in a dataset. GBIF stalls on pages deep into a long list, so each year is its own list. */
async function* records(get: GetJson, datasetKey: string): AsyncGenerator<unknown> {
  const ask = async (extra: Record<string, string>): Promise<Reply> =>
    (await get(`https://api.gbif.org/v1/occurrence/search?${new URLSearchParams({ datasetKey, taxonKey: HUMPBACK, ...extra })}`)) as Reply;
  const years = (await ask({ facet: 'year', facetLimit: '300', limit: '0' })).facets?.[0]?.counts;
  if (!Array.isArray(years)) throw new Error('GBIF sent an unexpected reply');
  for (const { name: year, count } of years) {
    let received = 0;
    for (let offset = 0; ; offset += PAGE) {
      const page = await ask({ year, limit: String(PAGE), offset: String(offset) });
      if (!Array.isArray(page.results)) throw new Error('GBIF sent an unexpected reply');
      received += page.results.length;
      yield* page.results;
      if (page.endOfRecords !== false) break;
    }
    if (received < count) throw new Error(`GBIF sent ${received} of ${count} records for ${year}`);
  }
}

export async function collectHappywhale(get: GetJson, today: string): Promise<{ sightings: Sighting[]; whales: Record<string, Encounter[]> }> {
  const sightings = new Map<string, Sighting>();
  const histories = new Map<string, Map<string, Encounter>>();
  const australian = new Set<string>();

  for (const datasetKey of DATASETS) {
    for await (const raw of records(get, datasetKey)) {
      const p = parse(raw, today);
      if (!p) continue;
      if (p.whale) {
        const history = histories.get(p.whale) ?? new Map<string, Encounter>();
        histories.set(p.whale, history.set(p.encounter.id, p.encounter));
        if (p.inAustralia) australian.add(p.whale);
      }
      if (p.inAustralia) {
        sightings.set(`${p.encounter.id}/${p.whale ?? ''}`, { source: 'happywhale', ...p.encounter, ...(p.whale ? { whale: p.whale } : {}) });
      }
    }
  }

  const whales: Record<string, Encounter[]> = {};
  for (const id of australian) {
    whales[id] = [...histories.get(id)!.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }
  return { sightings: [...sightings.values()], whales };
}
