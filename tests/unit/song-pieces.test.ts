import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Piece, PieceId } from '../../site/src/song/player.ts';

const FOLDER = 'site/src/song/pieces';
const LETTERS = { q: 'HIJKLM', a: 'HIKM', n: 'HIJKLM', o: 'ABCDEF' };
const IDS = Object.entries(LETTERS).flatMap(([place, letters]) => [...letters].map((l) => `${place}${l}`));
const pieces = (): Record<PieceId, Piece> => JSON.parse(readFileSync('site/src/song/pieces.json', 'utf8')) as Record<PieceId, Piece>;
const size = (file: string) => statSync(`${FOLDER}/${file}`).size;

test('there are 22 pieces, each with a sound, a picture and a loudness track', () => {
  expect(Object.keys(pieces()).toSorted()).toEqual(IDS.toSorted());
  expect(IDS).toHaveLength(22);
  for (const id of IDS) for (const kind of ['mp3', 'png']) expect(existsSync(`${FOLDER}/${id}.${kind}`), `${id}.${kind}`).toBe(true);
  expect(readdirSync(FOLDER)).toHaveLength(44);
});

test('each loudness track fits its sound, and no piece is longer than 10 seconds', () => {
  for (const [id, { seconds, loud }] of Object.entries(pieces())) {
    expect(seconds, id).toBeGreaterThan(4);
    expect(seconds, id).toBeLessThanOrEqual(10);
    expect(Math.abs(loud.length * 0.05 - seconds), id).toBeLessThan(0.2);
    expect(Math.min(...loud), id).toBeGreaterThanOrEqual(0);
    expect(Math.max(...loud), id).toBeLessThanOrEqual(1);
    expect(Math.max(...loud), `${id} is not silent`).toBeGreaterThan(0.6);
    // Sound at 56 thousand bits a second.
    const heard = (size(`${id}.mp3`) * 8) / 56_000;
    expect(Math.abs(heard / seconds - 1), id).toBeLessThan(0.15);
  }
});

test('the pieces are small, and carry no hidden words about who made them', () => {
  const total = (kind: string) => IDS.reduce((sum, id) => sum + size(`${id}.${kind}`), 0);
  expect(total('mp3')).toBeLessThan(1_300_000);
  expect(total('png')).toBeLessThan(450_000);
  for (const id of IDS) expect(readFileSync(`${FOLDER}/${id}.mp3`, 'latin1').slice(0, 400), id).not.toMatch(/Users|G:\\|TIT2|TPE1/);
});
