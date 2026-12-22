/** The government's biologically important areas for humpbacks (CC BY 4.0). Run by hand. */
import { writeFileSync } from 'node:fs';
import { makeGetJson } from '../collector/http.ts';
import { unwrapLon } from '../shared/geo.ts';
import type { Area, Ring } from '../shared/types.ts';

const LAYER = 'https://services1.arcgis.com/gtRkYQyUQLMTM1uS/arcgis/rest/services/biologically_important_areas_for_protected_marine_species/FeatureServer/0/query';
// The layer's free-text fields, such as its season notes, name people. They are never asked for.
const query = new URLSearchParams({
  where: "SPECIES LIKE 'Megaptera%'", outFields: 'BEHAVIOUR_CAT,DATE_CREATED', outSR: '4326', maxAllowableOffset: '0.02', geometryPrecision: '2', f: 'json',
});
type Reply = { features?: { attributes: Record<'BEHAVIOUR_CAT' | 'DATE_CREATED', string | null>; geometry: { rings: [number, number][][] } }[] };

const size = (r: Ring) => Math.abs(r.reduce((sum, [x, y], i) => sum + x * r.at(i - 1)![1] - r.at(i - 1)![0] * y, 0)) / 2;
const tidy = (r: Ring): Ring => r.map(([x, y]): Ring[number] => [unwrapLon(x), y]).filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1]);

const { features } = (await makeGetJson()(`${LAYER}?${query}`)) as Reply;
if (!features?.length) throw new Error('no areas received');
const areas: Area[] = features.map(({ attributes: a, geometry }) => ({
  behaviour: a.BEHAVIOUR_CAT?.trim() ?? '',
  mapped: a.DATE_CREATED?.trim() ?? '',
  // Hundreds of specks, mostly holes for tiny islands, are too small to see on this map.
  rings: geometry.rings.map(tidy).filter((r) => r.length > 2 && size(r) > 0.01),
}));
writeFileSync('site/src/layers/areas.json', JSON.stringify(areas));
console.log(`${areas.length} areas`);
