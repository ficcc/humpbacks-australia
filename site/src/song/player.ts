import made from './pieces.json' with { type: 'json' };

/** Where and when a song was recorded: Queensland 2009, near Antarctica 2010, New Caledonia 2010, New Caledonia 2009. */
export type Place = 'q' | 'a' | 'n' | 'o';
/** The study's letters for the parts of a song. */
export type Letter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M';
export type PieceId = `${Place}${Letter}`;
/** `loud` has one value every 0.05 s, 0 to 1. */
export interface Piece { seconds: number; loud: number[] }
export const PIECES = made as Partial<Record<PieceId, Piece>>;

const VOLUME = 0.85;

/** The part of the browser's audio element that is used here. */
export interface AudioLike {
  src: string;
  volume: number;
  currentTime: number;
  readonly paused: boolean;
  readonly ended: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(name: 'ended' | 'error' | 'pause' | 'timeupdate', f: () => void): void;
}
export type PlayState = 'playing' | 'stopped' | 'failed';
export interface Player {
  /** `most` is the longest any piece plays, in seconds. */
  play(ids: PieceId[], opts?: { most?: number }): void;
  stop(): void;
  /** `part` is how much of the piece has played, 0 to 1. */
  now(): { id: PieceId; index: number; part: number; loud: number } | null;
  onChange(f: (state: PlayState) => void): void;
}

/** Plays lists of pieces, one sound at a time. */
export function makePlayer(audio: AudioLike, url: (id: PieceId) => string): Player {
  const listeners: ((state: PlayState) => void)[] = [];
  let run: { ids: PieceId[]; index: number; most: number } | null = null;
  audio.volume = VOLUME;

  const tell = (state: PlayState) => { for (const f of listeners) f(state); };
  function end(state: 'stopped' | 'failed'): void {
    if (!run) return;
    run = null;
    audio.pause();
    tell(state);
  }
  function start(): void {
    const mine = run!;
    const { index } = mine;
    audio.src = url(mine.ids[index]!);
    // Stopping before it has loaded is not a problem.
    audio.play().catch((error: Error) => { if (run === mine && mine.index === index && error.name !== 'AbortError') end('failed'); });
    tell('playing');
  }
  function next(): void {
    if (!run) return;
    run.index++;
    if (run.index < run.ids.length) start(); else end('stopped');
  }

  audio.addEventListener('ended', next);
  audio.addEventListener('error', () => { end('failed'); });
  audio.addEventListener('timeupdate', () => { if (run && audio.currentTime >= run.most) next(); });
  // A phone call, a media key or headphones pulled out can pause it. At its very end a sound pauses by itself.
  audio.addEventListener('pause', () => { if (audio.paused && !audio.ended) end('stopped'); });

  return {
    play(ids, { most = Infinity } = {}) {
      run = null;
      audio.pause();
      if (!ids.length) return;
      run = { ids: [...ids], index: 0, most };
      start();
    },
    stop() { end('stopped'); },
    now() {
      if (!run) return null;
      const id = run.ids[run.index]!;
      const { seconds, loud } = PIECES[id]!;
      return { id, index: run.index, part: Math.min(1, audio.currentTime / Math.min(seconds, run.most)), loud: loud[Math.floor(audio.currentTime / 0.05)] ?? 0 };
    },
    onChange(f) { listeners.push(f); },
  };
}
