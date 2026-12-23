import { el, say } from '../dom.ts';
import { pieceButton, piecesOf } from './pieces.ts';
import type { PieceId, Place } from './player.ts';
import type { Singing } from './singing.ts';
import { FAMILY_NAMES, SONGS } from './steps.ts';

/** The most pieces a mix can have. */
export const MOST = 6;
/** How much is played of a piece being added, and of each piece in the finished mix, in seconds. */
const TASTE = 3.5;
const EACH = 4.5;
const FULL = 'Your song is full. Tap a piece in it to take it out.';

export const add = (line: PieceId[], id: PieceId): PieceId[] => (line.length < MOST ? [...line, id] : line);
export const takeOut = (line: PieceId[], i: number): PieceId[] => line.filter((_, at) => at !== i);

/** The two songs of New Caledonia, to pick from. */
const TRAY: Place[] = ['n', 'o'];
const familyOf = (id: PieceId) => SONGS[id[0] as Place].family;
/** A piece by its number in its own song, as in the earlier steps. */
const nameOf = (id: PieceId) => `piece ${piecesOf(id[0] as Place).indexOf(id) + 1} of ${FAMILY_NAMES[familyOf(id)]}`;

/** Makes a fresh mixer. The page puts it in its place. */
export function makeMixer(singing: Singing, line: HTMLElement): HTMLElement {
  let mine: PieceId[] = [];
  const slots = el('div', { id: 'line', class: 'bits' });
  const play = el('button', { id: 'play-mine', class: 'go', type: 'button' }, 'Play my song');
  const wipe = el('button', { class: 'soft', type: 'button' }, 'Start again');
  const colour = <T extends HTMLElement>(tile: T, id: PieceId): T => { tile.classList.add(familyOf(id)); return tile; };

  const tiles = TRAY.flatMap(piecesOf).map((id) => {
    const tile = colour(pieceButton(id!, `Add ${nameOf(id!)}`), id!);
    tile.addEventListener('click', () => {
      const longer = add(mine, id!);
      say(line, longer === mine ? FULL : '');
      change(longer);
      if (!line.hidden) line.scrollIntoView({ block: 'nearest' });
      singing.play({ key: 'taste', ids: [id!], tiles: [tile], most: TASTE });
    });
    return tile;
  });

  function change(to: PieceId[]): void {
    singing.stop();
    mine = to;
    slots.replaceChildren(...Array.from({ length: MOST }, (_, i) => {
      const id = mine[i];
      if (!id) return el('span', { class: 'bit none', 'aria-hidden': 'true' }, String(i + 1));
      const tile = colour(pieceButton(id, `Take out ${nameOf(id)}, number ${i + 1} in your song`), id);
      tile.addEventListener('click', () => {
        say(line, '');
        change(takeOut(mine, i));
        // The button that was pressed is gone, so the next one along takes over.
        (slots.querySelectorAll('button')[Math.min(i, mine.length - 1)] ?? tiles[0]!).focus();
      });
      return tile;
    }));
    play.disabled = mine.length === 0;
    wipe.disabled = mine.length === 0;
  }
  play.addEventListener('click', () => { singing.toggle({ key: 'mine', ids: mine, tiles: [...slots.querySelectorAll('button')], most: EACH }); });
  wipe.addEventListener('click', () => { say(line, ''); change([]); tiles[0]!.focus(); });
  singing.onChange(() => { play.textContent = singing.playing()?.key === 'mine' ? 'Stop' : 'Play my song'; });
  change([]);

  return el('div', { id: 'mixer' },
    el('div', { class: 'song' }, el('h3', {}, 'Your song'), slots),
    el('div', { class: 'row' }, play, wipe),
    el('div', { class: 'song' }, el('h3', {}, 'Tap pieces to add them. Orange is the Queensland song, blue is the old New Caledonia song.'), el('div', { id: 'tray', class: 'bits' }, ...tiles)));
}
