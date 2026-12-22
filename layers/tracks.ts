/** Satellite tracks of humpbacks tagged off eastern Australia, from the Antarctic tracking dataset (CC BY 4.0). Run by hand. */
import { writeFileSync } from 'node:fs';
import { makeGetJson } from '../collector/http.ts';
import { dailyMedians } from '../shared/geo.ts';
import type { Track } from '../shared/types.ts';

const DATASET = 'b86fe411-8e62-4cd0-aab2-914d75401598';
const OPENING = '98129';
const TAGS: Record<string, string[]> = {
  Eden2009: ['88741', '88729', '88728', '88718', '88723', '88725', '88738', '88733', '88732', '88717'],
  JIP2010: ['98129', '98114', '64235', '98139'],
};
type Reply = { results: { eventID: string; eventDate: string; decimalLongitude: number; decimalLatitude: number }[]; endOfRecords: boolean };

const get = makeGetJson();
const tracks: Track[] = [];
for (const [deployment, tags] of Object.entries(TAGS)) {
  for (const tag of tags) {
    const fixes: { time: string; lon: number; lat: number }[] = [];
    for (let offset = 0; ; offset += 300) {
      const query = new URLSearchParams({ datasetKey: DATASET, eventId: `capture:${tag}_${deployment}`, limit: '300', offset: String(offset) });
      const page = (await get(`https://api.gbif.org/v1/occurrence/search?${query}`)) as Reply;
      fixes.push(...page.results.map((r) => ({ time: r.eventDate, lon: r.decimalLongitude, lat: r.decimalLatitude })));
      if (page.endOfRecords) break;
    }
    const days = dailyMedians(fixes);
    tracks.push({ tag, start: days[0]![0], end: days.at(-1)![0], days });
    console.log(`${tag}: ${fixes.length} fixes, ${days.length} days, ${days[0]![0]} to ${days.at(-1)![0]}`);
  }
}
writeFileSync('site/src/layers/tracks.json', JSON.stringify(tracks));
writeFileSync('site/src/layers/opening-track.json', JSON.stringify(tracks.find((t) => t.tag === OPENING)));
