/** Matches a canvas to its box on the page, sharp on dense screens. Returns the size to draw at. */
export function fitCanvas(canvas: HTMLCanvasElement, sharpest = 2): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const ratio = Math.min(sharpest, devicePixelRatio || 1);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, w, h };
}

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => t * t * (3 - 2 * t);

/** The same scattered numbers every time, for drawings that must not change between frames. */
export function scatter(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
