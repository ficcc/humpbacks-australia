import { beforeEach, expect, test } from 'vitest';
import { makePlayer, type AudioLike, type PieceId, type Player } from '../../site/src/song/player.ts';

/** Stands in for the browser's sound, which these tests cannot play. */
class FakeAudio implements AudioLike {
  src = '';
  volume = 1;
  currentTime = 0;
  paused = true;
  ended = false;
  error: unknown = null;
  /** What the next `play` answers with. */
  refuse: string | null = null;
  readonly played: string[] = [];
  readonly heard: Record<string, (() => void)[]> = {};
  addEventListener(name: string, f: () => void): void { (this.heard[name] ??= []).push(f); }
  tell(name: string): void { for (const f of this.heard[name] ?? []) f(); }
  play(): Promise<void> {
    this.paused = false;
    this.ended = false;
    this.currentTime = 0;
    this.played.push(this.src);
    const { refuse } = this;
    if (!refuse) return Promise.resolve();
    this.paused = true;
    return Promise.reject(Object.assign(new Error(refuse), { name: refuse }));
  }
  pause(): void { if (!this.paused) { this.paused = true; this.tell('pause'); } }
  /** The piece plays to its end, as a browser reports it: a pause first, then the end. */
  finish(): void { this.paused = true; this.ended = true; this.tell('pause'); this.tell('ended'); }
  reach(seconds: number): void { this.currentTime = seconds; this.tell('timeupdate'); }
}
let audio: FakeAudio;
let player: Player;
let states: string[];
const settled = () => new Promise((r) => { setTimeout(r); });

beforeEach(() => {
  audio = new FakeAudio();
  player = makePlayer(audio, (id: PieceId) => `${id}.mp3`);
  states = [];
  player.onChange((state) => { states.push(state); });
});

test('pieces play in order, then it stops once', () => {
  player.play(['qH', 'qI']);
  expect(player.now()).toMatchObject({ id: 'qH', index: 0 });
  audio.finish();
  expect(player.now()).toMatchObject({ id: 'qI', index: 1 });
  audio.finish();
  expect(player.now()).toBeNull();
  expect(audio.played).toEqual(['qH.mp3', 'qI.mp3']);
  expect(states.filter((s) => s === 'stopped')).toHaveLength(1);
});

test('the longest a piece may play is kept to', () => {
  player.play(['qH', 'qI'], { most: 3.5 });
  audio.reach(3.4);
  expect(player.now()!.index).toBe(0);
  audio.reach(3.5);
  expect(player.now()!.index).toBe(1);
});

test('a new list drops the old one entirely', () => {
  player.play(['qH', 'qI', 'qJ']);
  player.play(['oA', 'oB']);
  expect(player.now()).toMatchObject({ id: 'oA', index: 0 });
  audio.finish();
  audio.finish();
  expect(player.now()).toBeNull();
  expect(audio.played).toEqual(['qH.mp3', 'oA.mp3', 'oB.mp3']);
});

test('stopping twice does no harm, and an empty list plays nothing', () => {
  player.play(['qH']);
  player.stop();
  player.stop();
  expect(states).toEqual(['playing', 'stopped']);
  player.play([]);
  expect(player.now()).toBeNull();
  expect(audio.played).toHaveLength(1);
});

test('a pause from outside, such as a phone call, stops it', () => {
  player.play(['qH', 'qI']);
  audio.pause();
  expect(player.now()).toBeNull();
  expect(states.at(-1)).toBe('stopped');
});

test('being interrupted is not a problem, anything else is', async () => {
  audio.refuse = 'AbortError';
  player.play(['qH']);
  await settled();
  expect(states).not.toContain('failed');
  audio.refuse = 'NotSupportedError';
  player.play(['qH']);
  await settled();
  expect(states.at(-1)).toBe('failed');
  expect(player.now()).toBeNull();
});

test('a failure of a piece nobody is waiting for any more says nothing', async () => {
  audio.refuse = 'NotSupportedError';
  player.play(['qH']);
  audio.refuse = null;
  player.play(['oA']);
  await settled();
  expect(player.now()).toMatchObject({ id: 'oA' });
  expect(states).not.toContain('failed');
});

test('after a failure, the same piece can be tried again', async () => {
  player.play(['qH']);
  audio.error = {};
  audio.tell('error');
  expect(states.at(-1)).toBe('failed');
  audio.error = null;
  player.play(['qH']);
  await settled();
  expect(audio.played).toEqual(['qH.mp3', 'qH.mp3']);
  expect(player.now()).toMatchObject({ id: 'qH' });
});

test('how far a piece has played runs from 0 to 1, as short as it is cut', () => {
  player.play(['qH']);
  expect(player.now()!.part).toBe(0);
  audio.reach(4.35);
  expect(player.now()!.part).toBeCloseTo(0.5, 2);
  audio.reach(99);
  expect(player.now()!.part).toBe(1);
  player.play(['qH'], { most: 4 });
  audio.reach(2);
  expect(player.now()!.part).toBeCloseTo(0.5, 2);
});

test('it plays a little under full loudness', () => {
  player.play(['qH']);
  expect(audio.volume).toBe(0.85);
});
