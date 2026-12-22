/** Coastlines from Natural Earth (public domain), cut to the Indian, Southern and Pacific Oceans. Run by hand. */
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { clipRing, type Box } from '../shared/geo.ts';
import type { Ring } from '../shared/types.ts';

const BOX: Box = { west: 40, east: 300, north: 25, south: -85 };
const topology = JSON.parse(readFileSync('node_modules/world-atlas/land-50m.json', 'utf8')) as Topology<{ land: GeometryCollection }>;

const rings: Ring[] = feature(topology, topology.objects.land).features.flatMap(({ geometry }) => {
  const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : geometry.type === 'Polygon' ? [geometry.coordinates] : [];
  return polygons.map((p) => p[0]!.slice(0, -1) as Ring);
});

const area = (r: Ring) => Math.abs(r.reduce((sum, [x, y], i) => sum + x * r.at(i - 1)![1] - r.at(i - 1)![0] * y, 0)) / 2;
const round = (r: Ring): Ring => r
  .map(([x, y]): Ring[number] => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  .filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1]);

// The source stops at 180 degrees, so a second copy one turn east covers the other side of the Pacific.
const land = [0, 360]
  .flatMap((turn) => rings.map((r) => clipRing(r.map(([x, y]) => [x + turn, y]), BOX)))
  .map(round)
  .filter((r) => r.length > 2 && area(r) > 0.004);

writeFileSync('site/src/layers/land.json', JSON.stringify(land));
console.log(`${land.length} shapes, ${land.flat().length} points`);
