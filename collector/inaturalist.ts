import { exactDay } from '../shared/dates.ts';
import type { Licence, Sighting } from '../shared/types.ts';
import type { GetJson } from './http.ts';

const LICENCES: Licence[] = ['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'];
const HUMPBACK = '41566';
const AUSTRALIA = '6744';
const PAGE = 200;
/** Asking for these alone keeps names and photos out of the reply, and makes it hundreds of times smaller. */
const FIELDS = 'id,observed_on,license_code,location,public_positional_accuracy,obscured,geoprivacy,taxon_geoprivacy,captive';

export const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Copies the allowed fields one by one, so names, notes and photos never leave memory. */
export function toSighting(raw: unknown, today: string): Sighting | null {
  const r = raw as Record<string, unknown>;
  const licence = LICENCES.find((l) => l === r.license_code);
  const date = typeof r.observed_on === 'string' ? exactDay(r.observed_on) : null;
  const [lat = NaN, lon = NaN] = typeof r.location === 'string' ? r.location.split(',').map(Number) : [];
  if (!licence || !date || date > today || r.captive === true || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const accuracy = r.public_positional_accuracy;
  return {
    source: 'inat',
    id: String(r.id),
    date,
    lat: round2(lat),
    lon: round2(lon),
    accuracyM: typeof accuracy === 'number' ? Math.round(accuracy) : null,
    blurred: r.obscured === true || r.geoprivacy === 'obscured' || r.taxon_geoprivacy === 'obscured',
    licence,
  };
}

/** Every open-licensed, research-grade humpback sighting in Australia. A full refresh, so deleted records disappear. */
export async function collectInat(get: GetJson, today: string): Promise<Sighting[]> {
  const kept: Sighting[] = [];
  let above = 0;
  for (;;) {
    const query = new URLSearchParams({
      taxon_id: HUMPBACK, place_id: AUSTRALIA, quality_grade: 'research', license: LICENCES.join(','),
      per_page: String(PAGE), order_by: 'id', order: 'asc', id_above: String(above), fields: FIELDS,
    });
    const { results } = (await get(`https://api.inaturalist.org/v2/observations?${query}`)) as { results?: { id: number }[] };
    if (!Array.isArray(results)) throw new Error('iNaturalist sent an unexpected reply');
    for (const raw of results) {
      const sighting = toSighting(raw, today);
      if (sighting) kept.push(sighting);
    }
    const last = results.at(-1);
    if (results.length < PAGE || !last) return kept;
    above = last.id;
  }
}
