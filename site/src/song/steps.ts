import type { TravelStep } from '../../../content/schema.ts';
import type { Place } from './player.ts';

export type Spot = [lon: number, lat: number];
/** Which of the two 2009 songs a piece belongs to. */
export type Family = 'queensland' | 'caledonia';
export interface Song { name: string; when: string; at: Spot; family: Family; letters: string }

const LAGOON: Spot = [166.8, -22.5];
/** The songs and where they were recorded: Peregian Beach, the sea near Antarctica, and New Caledonia's southern lagoon. A dash is a part with no piece. */
export const SONGS: Record<Place, Song> = {
  q: { name: 'Queensland', when: '2009', at: [153.1, -26.5], family: 'queensland', letters: 'HIJKLM' },
  a: { name: 'Near Antarctica', when: 'March 2010', at: [166, -69], family: 'queensland', letters: 'HI-K-M' },
  n: { name: 'New Caledonia', when: '2010', at: LAGOON, family: 'queensland', letters: 'HIJKLM' },
  o: { name: 'New Caledonia', when: '2009', at: LAGOON, family: 'caledonia', letters: 'ABCDEF' },
};
export const FAMILY_NAMES: Record<Family, string> = { queensland: 'the Queensland song', caledonia: 'the old New Caledonia song' };

export interface Ask { picks: [Pick, Pick]; right: 0 | 1; hint: string }
/** An answer in words, or one of the songs of 2009 to compare with. */
export type Pick = { words: string } | { song: 'q' | 'o' };
export interface Step {
  id: TravelStep;
  /** The places to tap on the map. */
  places: Place[];
  /** Whether the pieces of their songs are shown too. */
  rows: boolean;
  ask?: Ask;
  /** What the map has to show. */
  view: Spot[];
}

const [Q, N, A] = [SONGS.q.at, SONGS.n.at, SONGS.a.at];
const WHOSE: [Pick, Pick] = [{ song: 'q' }, { song: 'o' }];
export const STEPS: Step[] = [
  { id: 'first', places: ['q', 'o'], rows: true, view: [Q, N], ask: { picks: [{ words: 'Same song' }, { words: 'Different songs' }], right: 1, hint: 'Look at the shapes. Can you find two that match?' } },
  { id: 'south', places: ['a'], rows: true, view: [[148, -46], [184, -69]], ask: { picks: WHOSE, right: 0, hint: 'Look for the sounds that swoop up, like a row of hills.' } },
  { id: 'back', places: ['n'], rows: true, view: [Q, N], ask: { picks: WHOSE, right: 0, hint: 'That was their old song. Do any of the shapes match?' } },
  { id: 'mystery', places: ['q', 'a', 'n'], rows: false, view: [Q, N, A] },
  { id: 'mix', places: ['q', 'a', 'n'], rows: false, view: [Q, N, A] },
];
