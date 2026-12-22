import { pan, zoomAt, type Camera } from './map/camera.ts';
import { drawMap, type Scene } from './map/draw.ts';

export type SceneContent = Omit<Scene, 'camera' | 'width' | 'height'>;

export interface MapView {
  camera(): Camera;
  look(camera: Camera): void;
  /** Goes back to the starting view. */
  reset(): void;
  /** Goes back to the starting view unless the visitor has moved the map. */
  refit(): void;
  zoom(factor: number): void;
  /** Paints on the next frame. */
  draw(): void;
  /** Paints now. */
  paint(): void;
  /** While set, the map shows this view and ignores the visitor's hands. */
  override: Camera | null;
}

interface Options {
  home(size: { w: number; h: number }): Camera;
  scene(camera: Camera): SceneContent;
  onTap?(x: number, y: number): void;
}

const ARROW_PX = 60;
const DRAG_PX = 5;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [ARROW_PX, 0], ArrowRight: [-ARROW_PX, 0], ArrowUp: [0, ARROW_PX], ArrowDown: [0, -ARROW_PX] };

export function mountMap(canvas: HTMLCanvasElement, { home, scene, onTap }: Options): MapView {
  const ctx = canvas.getContext('2d')!;
  let size = { w: 1, h: 1 };
  let camera: Camera = { lon: 133, lat: -28, scale: 10, x: 0, y: 0 };
  let touched = false;
  let queued = false;

  const view: MapView = {
    override: null,
    camera: () => camera,
    look(next) {
      camera = next;
      touched = true;
      canvas.dataset.camera = JSON.stringify(camera);
      view.draw();
    },
    reset() {
      camera = home(size);
      touched = false;
      canvas.dataset.camera = JSON.stringify(camera);
      view.draw();
    },
    refit() { if (!touched) view.reset(); },
    zoom: (factor) => view.look(zoomAt(camera, factor, camera.x, camera.y)),
    draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; view.paint(); });
    },
    paint() {
      const shown = view.override ?? camera;
      drawMap(ctx, { ...scene(shown), camera: shown, width: size.w, height: size.h });
    },
  };

  new ResizeObserver(() => {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const next = { w: canvas.clientWidth, h: canvas.clientHeight };
    canvas.width = Math.round(next.w * ratio);
    canvas.height = Math.round(next.h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const moved = { x: (next.w - size.w) / 2, y: (next.h - size.h) / 2 };
    size = next;
    if (touched) view.look(pan(camera, moved.x, moved.y)); else view.reset();
    view.paint();
  }).observe(canvas);

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };

  // Mouse: dragging moves the map. A plain wheel is left alone so the page still scrolls.
  let drag: { x: number; y: number; far: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (view.override || e.pointerType === 'touch' || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, far: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.far && Math.hypot(dx, dy) < DRAG_PX) return;
    drag = { x: e.clientX, y: e.clientY, far: true };
    view.look(pan(camera, dx, dy));
  });
  let justDragged = false;
  const endDrag = () => { justDragged = drag?.far ?? false; drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('click', (e) => {
    if (justDragged) { justDragged = false; return; }
    if (!view.override) onTap?.(...at(e));
  });
  canvas.addEventListener('wheel', (e) => {
    if (view.override || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    view.look(zoomAt(camera, Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) / 300), ...at(e)));
  }, { passive: false });

  // Touch: one finger scrolls the page, two fingers move and zoom the map.
  let pinch: { x: number; y: number; gap: number } | null = null;
  const readPinch = (e: TouchEvent) => {
    const [a, b] = [at(e.touches[0]!), at(e.touches[1]!)];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, gap: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  };
  canvas.addEventListener('touchstart', (e) => {
    pinch = e.touches.length === 2 && !view.override ? readPinch(e) : null;
    if (pinch) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const now = readPinch(e);
    view.look(zoomAt(pan(camera, now.x - pinch.x, now.y - pinch.y), now.gap / pinch.gap, now.x, now.y));
    pinch = now;
  }, { passive: false });
  canvas.addEventListener('touchend', () => { pinch = null; });

  canvas.addEventListener('keydown', (e) => {
    if (view.override || e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) view.look(pan(camera, ...arrow));
    else if (e.key === '+' || e.key === '=') view.zoom(1.5);
    else if (e.key === '-') view.zoom(1 / 1.5);
    else if (e.key === '0') view.reset();
    else return;
    e.preventDefault();
  });

  return view;
}
