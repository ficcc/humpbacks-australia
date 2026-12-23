import type { PieceId, Place, Player, PlayState } from './player.ts';

/** Something that can be playing: a place's whole song, one piece, or the visitor's own mix. */
export interface Act {
  key: string;
  ids: PieceId[];
  /** Where each piece is drawn, if it is on the page. */
  tiles: (HTMLElement | undefined)[];
  place?: Place;
  /** The longest any piece plays, in seconds. */
  most?: number;
}
export interface Singing {
  /** Plays it, or stops it when it is what is playing. */
  toggle(act: Act): void;
  play(act: Act): void;
  stop(): void;
  playing(): Act | null;
  /** Draws how far the sound has got. Returns how loud it is now, 0 to 1. */
  frame(): number;
  onChange(f: (state: PlayState) => void): void;
}

/** The one record of what is playing, so every button can agree with it. */
export function makeSinging(player: Player): Singing {
  const listeners: ((state: PlayState) => void)[] = [];
  let act: Act | null = null;
  const clear = (a: Act) => { for (const t of a.tiles) t?.classList.remove('now', 'heard-all'); };
  player.onChange((state) => {
    if (act) {
      const index = state === 'playing' ? player.now()!.index : -1;
      act.tiles.forEach((tile, i) => {
        tile?.classList.toggle('now', i === index);
        if (i === index) tile?.style.setProperty('--p', '0%');
        if (index > i) tile?.classList.add('heard-all');
      });
      if (state !== 'playing') { clear(act); act = null; }
    }
    for (const f of listeners) f(state);
  });
  const play = (next: Act) => {
    if (act) clear(act);
    act = next;
    player.play(next.ids, next.most ? { most: next.most } : {});
  };
  return {
    play,
    toggle(next) { if (act?.key === next.key) player.stop(); else play(next); },
    stop() { player.stop(); },
    playing: () => act,
    frame() {
      const now = player.now();
      if (!now || !act) return 0;
      act.tiles[now.index]?.style.setProperty('--p', `${(now.part * 100).toFixed(1)}%`);
      return now.loud;
    },
    onChange(f) { listeners.push(f); },
  };
}
