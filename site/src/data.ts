import type { Locked, Weeks } from '../../shared/forecast.ts';
import type { Area, DataIndex, Encounter, Ring, Sighting, Track } from '../../shared/types.ts';

const LAYERS = {
  land: new URL('./layers/land.json', import.meta.url),
  tracks: new URL('./layers/tracks.json', import.meta.url),
  areas: new URL('./layers/areas.json', import.meta.url),
  'opening-track': new URL('./layers/opening-track.json', import.meta.url),
};
interface Layers { land: Ring[]; tracks: Track[]; areas: Area[]; 'opening-track': Track }

const cache = new Map<string, Promise<unknown>>();

/** Fetches a file once. A failure is forgotten, so it can be tried again. */
function getOnce<T>(url: string): Promise<T> {
  let reply = cache.get(url);
  if (!reply) {
    reply = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<unknown>;
    });
    reply.catch(() => cache.delete(url));
    cache.set(url, reply);
  }
  return reply as Promise<T>;
}

export const loadLayer = <K extends keyof Layers>(name: K): Promise<Layers[K]> => getOnce(LAYERS[name].href);
export const loadIndex = (): Promise<DataIndex> => getOnce('./data/index.json');
/** How many well placed reports each forecast place had, by week. */
export const loadWeeks = (): Promise<Weeks> => getOnce('./data/weeks.json');
/** The forecasts fixed before their season began. */
export const loadLocked = (): Promise<Locked> => getOnce(new URL('../../content/forecasts.json', import.meta.url).href);
export const loadYear = (year: number): Promise<Sighting[]> => getOnce(`./data/sightings/${year}.json`);

/** One recognised whale's history, or null when there is no such whale in the data. */
export async function loadWhale(id: string): Promise<Encounter[] | null> {
  if (!/^\d+$/.test(id)) return null;
  const { status } = await loadIndex();
  const file = `./data/whales/${id.slice(-2).padStart(2, '0')}.json`;
  try {
    return (await getOnce<Record<string, Encounter[]>>(file))[id] ?? null;
  } catch (error) {
    // Small datasets have no file for some endings, which means no such whale.
    if ((error as Error).message === '404' && status.sources.happywhale) return null;
    throw error;
  }
}
