import type { Scene3D } from './explore.ts';

const PER_PX = 0.008;
const PER_KEY = 0.25;
/** A finger wobbles up to this far from where it landed in a tap. */
const TAP_PX = 8;

/** Drag, or the arrow keys, to spin the whale. A finger moving up or down still scrolls the page. */
export function mountSpin(canvas: HTMLCanvasElement, scene: Scene3D): void {
  const stage = canvas.parentElement!;
  let landed: { x: number; y: number } | null = null;
  let last: { x: number; y: number } | null = null;
  let dragged = false;
  const spin = (turn: number, tilt: number) => { scene.spin(turn, tilt); stage.classList.add('spun'); };
  stage.addEventListener('pointerdown', (e) => {
    dragged = false;
    // A drag may start on a dot too: they lie all over the whale.
    if (!e.isPrimary || e.button !== 0 || !(e.target as Element).closest('#whale-sea, #dots')) return;
    landed = last = { x: e.clientX, y: e.clientY };
    canvas.classList.add('held');
  });
  addEventListener('pointermove', (e) => {
    if (!landed || !last || !e.isPrimary) return;
    dragged ||= Math.hypot(e.clientX - landed.x, e.clientY - landed.y) > TAP_PX;
    if (!dragged) return;
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
    spin(-dx * PER_PX, e.pointerType === 'mouse' ? dy * PER_PX * 0.75 : 0);
    last = { x: e.clientX, y: e.clientY };
  });
  for (const over of ['pointerup', 'pointercancel']) addEventListener(over, () => { landed = last = null; canvas.classList.remove('held'); });
  // Letting go of a dot after a drag is not a tap on it. A click by keyboard has no detail.
  stage.addEventListener('click', (e) => { if (e.detail > 0 && dragged) { e.preventDefault(); e.stopPropagation(); } dragged = false; }, true);
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    spin(e.key === 'ArrowLeft' ? PER_KEY : -PER_KEY, 0);
  });
}
