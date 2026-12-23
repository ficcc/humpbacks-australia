import type { Scene3D } from './explore.ts';

const PER_PX = 0.008;
const PER_KEY = 0.25;
/** A finger wobbles this much in a tap. */
const TAP_PX = 8;

/** Drag, or the arrow keys, to spin the whale. A finger moving up or down still scrolls the page. */
export function mountSpin(canvas: HTMLCanvasElement, scene: Scene3D): void {
  const stage = canvas.parentElement!;
  let last: { x: number; y: number } | null = null;
  let travelled = 0;
  const spin = (turn: number, tilt: number) => { scene.spin(turn, tilt); stage.classList.add('spun'); };
  stage.addEventListener('pointerdown', (e) => {
    travelled = 0;
    // A drag may start on a dot too: they lie all over the whale.
    if (!e.isPrimary || e.button !== 0 || !(e.target as Element).closest('#whale-sea, #dots')) return;
    last = { x: e.clientX, y: e.clientY };
    canvas.classList.add('held');
  });
  addEventListener('pointermove', (e) => {
    if (!last || !e.isPrimary) return;
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled < TAP_PX) return;
    spin(-dx * PER_PX, e.pointerType === 'mouse' ? dy * PER_PX * 0.75 : 0);
    last = { x: e.clientX, y: e.clientY };
  });
  for (const over of ['pointerup', 'pointercancel']) addEventListener(over, () => { last = null; canvas.classList.remove('held'); });
  // Letting go of a dot after a drag is not a tap on it. A click by keyboard has no detail.
  stage.addEventListener('click', (e) => { if (e.detail > 0 && travelled >= TAP_PX) { e.preventDefault(); e.stopPropagation(); } travelled = 0; }, true);
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    spin(e.key === 'ArrowLeft' ? PER_KEY : -PER_KEY, 0);
  });
}
