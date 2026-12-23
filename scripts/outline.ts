/** Draws the small outline of Australia for the forecast page from the site's own coastlines. Run by hand: npx tsx scripts/outline.ts */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Ring } from '../shared/types.ts';
import { onOutline, OUTLINE } from '../site/src/forecast/place-map.ts';

const land = JSON.parse(readFileSync('site/src/layers/land.json', 'utf8')) as Ring[];
const near = land.filter((ring) => ring.length > 8 && ring.every(([lon, lat]) => lon > 110 && lon < 156 && lat > -44.5 && lat < (lon > 146 ? -12 : -10.5)));
const path = near.map((ring) => `M${ring.filter((_, i) => i % 2 === 0).map(([lon, lat]) => { const p = onOutline(lon, lat); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join('L')}Z`).join('');
writeFileSync('site/src/forecast/outline.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${OUTLINE.width} ${OUTLINE.height}"><path fill="#d8cda6" d="${path}"/></svg>\n`);
console.log(`${near.length} pieces of land, ${path.length} characters`);
