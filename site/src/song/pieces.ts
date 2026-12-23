import { el } from '../dom.ts';
import type { PieceId, Place } from './player.ts';
import { SONGS } from './steps.ts';

const files = import.meta.glob<string>('./pieces/*.{mp3,png}', { query: '?url', import: 'default', eager: true });
// Whole addresses, because one inside a style is looked up from the style sheet instead.
const file = (name: string): string => new URL(files[`./pieces/${name}`]!, location.href).href;
export const soundUrl = (id: PieceId): string => file(`${id}.mp3`);

/** The pieces of a song in order, with null where there is none. */
export const piecesOf = (place: Place): (PieceId | null)[] => [...SONGS[place].letters].map((l) => (l === '-' ? null : (`${place}${l}` as PieceId)));

function draw<T extends HTMLElement>(tile: T, id: PieceId): T {
  tile.dataset.id = id;
  tile.style.setProperty('--pic', `url("${file(`${id}.png`)}")`);
  // The whole piece, faint, with the part that has sounded over it.
  tile.append(el('span', { class: 'all' }), el('span', { class: 'heard' }));
  return tile;
}
/** A piece to tap, drawn from its own sound. */
export const pieceButton = (id: PieceId, label: string): HTMLButtonElement => draw(el('button', { type: 'button', class: 'bit', 'aria-label': label }), id);
/** The same picture, only to look at. */
export const piecePicture = (id: PieceId): HTMLElement => draw(el('span', { class: 'bit done' }), id);
