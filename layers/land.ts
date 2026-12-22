/** Coastlines from Natural Earth (public domain), one and a bit turns of the world with the Pacific in the middle. Run by hand. */
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { clipRing, type Box } from '../shared/geo.ts';
import type { Ring } from '../shared/types.ts';

const BOX: Box = { west: -40, east: 400, north: 50, south: -90 };
const topology = JSON.parse(readFileSync('node_modules/world-atlas/land-50m.json', 'utf8')) as Topology<{ land: GeometryCollection }>;

const rings: Ring[] = feature(topology, topology.objects.land).features.flatMap(({ geometry }) => {
  const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : geometry.type === 'Polygon' ? [geometry.coordinates] : [];
  return polygons.map((p) => p[0]!.slice(0, -1) as Ring);
});

const area = (r: Ring) => Math.abs(r.reduce((sum, [x, y], i) => sum + x * r.at(i - 1)![1] - r.at(i - 1)![0] * y, 0)) / 2;

/** An island cut by the 180 degree line jumps from one side of the map to the other. This puts it back together. */
function mend(ring: Ring): Ring {
  let turn = 0;
  const whole = ring.map(([x, y], i): Ring[number] => {
    const step = i === 0 ? 0 : x - ring[i - 1]![0];
    if (Math.abs(step) > 180) turn -= Math.sign(step) * 360;
    return [x + turn, y];
  });
  // Antarctica goes all the way round, so it does not meet itself again and is left as it is.
  return Math.abs(whole.at(-1)![0] - whole[0]![0]) < 180 ? whole : ring;
}

// Fine detail is kept in the waters around Australia and the South Pacific only, to keep the file small.
const near = (r: Ring) => r.some(([x, y]) => x > 90 && x < 230 && y > -56 && y < 5);
function round(r: Ring): Ring {
  const step = near(r) ? 100 : 20;
  return r
    .map(([x, y]): Ring[number] => [Math.round(x * step) / step, Math.round(y * step) / step])
    .filter((p, i, all) => i === 0 || p[0] !== all[i - 1]![0] || p[1] !== all[i - 1]![1]);
}

// The source stops at 180 degrees, so a second copy one turn east covers the other side of the Pacific.
const land = [-360, 0, 360]
  .flatMap((turn) => rings.map((r) => clipRing(mend(r).map(([x, y]) => [x + turn, y]), BOX)))
  .map(round)
  .filter((r) => r.length > 2 && area(r) > (near(r) ? 0.004 : 0.2));

writeFileSync('site/src/layers/land.json', JSON.stringify(land));
console.log(`${land.length} shapes, ${land.flat().length} points`);
