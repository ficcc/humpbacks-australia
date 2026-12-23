import type { Ring } from '../../../shared/types.ts';
import { clamp, ease, fitCanvas, mix } from '../dive/canvas.ts';
import { drawWhale } from '../dive/drawn-whale.ts';
import { fitCamera, LON_SQUEEZE, project, type Camera, type Frame } from '../map/camera.ts';
import type { Place } from './player.ts';
import { SONGS, type Step } from './steps.ts';

const FLY_MS = 1500;
const RING_MS = 2600;
const RING_GAP_MS = 420;
const IDLE_MS = 30;
/** Quieter than this and no ring leaves the whale. */
const RING_LOUD = 0.3;
/** Room for a button and its name below its place, or beside it when there are three. */
const ROOM = { below: { left: 66, top: 44, right: 66, bottom: 84 }, beside: { left: 146, top: 32, right: 128, bottom: 32 } };

export interface SeaMap {
  show(step: Step): void;
  /** Rings spread from a place while it is loud. */
  ring(place: Place, loud: number): void;
  /** Where a place is now, in pixels from the map's corner. */
  at(place: Place): { x: number; y: number };
  land(rings: Ring[]): void;
  onFrame: () => void;
}

/** The sea between Queensland, New Caledonia and Antarctica. No line is ever drawn between them: nobody recorded the way. */
export function mountSeaMap(canvas: HTMLCanvasElement, calm: boolean): SeaMap {
  let { ctx, w, h } = fitCanvas(canvas, 1.75);
  let coast: { land: Path2D; ice: Path2D } | null = null;
  let step: Step | null = null;
  let cam: Camera | null = null;
  let from: Camera | null = null;
  let to: Camera | null = null;
  let left = 0;
  const behind = document.createElement('canvas');
  let stale = true;
  let last = 0;
  let rings: { place: Place; loud: number; at: number }[] = [];

  function aim(): Camera {
    const room = step!.places.length > 2 ? ROOM.beside : ROOM.below;
    const frame: Frame = { left: room.left, top: room.top, right: w - room.right, bottom: h - room.bottom };
    return fitCamera(step!.view, frame);
  }
  const between = (a: Camera, b: Camera, t: number): Camera => ({ lon: mix(a.lon, b.lon, t), lat: mix(a.lat, b.lat, t), scale: mix(a.scale, b.scale, t), x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

  function whale(place: Place, time: number, three: boolean): void {
    const [x, y] = project(cam!, ...SONGS[place].at);
    const size = clamp(w * 0.2, 84, 210);
    const bob = calm ? 0 : Math.sin(time * 0.7 + place.charCodeAt(0)) * 4;
    // In open water, clear of the names, and off the straight ways between the places so it cannot look like a route.
    const lagoon = [-size * 0.62, 78 + size * 0.2] as const;
    const [dx, dy] = { q: [size * 0.8, 92 + size * 0.1], a: [size * 0.62 + (three ? 22 : 50), three ? 0 : -24], n: lagoon, o: lagoon }[place];
    const beat = rings.some((r) => r.place === place && time * 1000 - r.at < 200) ? 1.02 : 1;
    drawWhale(ctx, { x: x + dx, y: y + dy + bob, length: size * beat, angle: 0.3 }, calm ? 1 : time);
  }

  /** The sea and its coastlines, as the camera sees them now. */
  function paint(on: CanvasRenderingContext2D): void {
    if (on !== ctx) {
      [behind.width, behind.height] = [canvas.width, canvas.height];
      on.setTransform(ctx.getTransform());
    }
    const depth = (lat: number) => project(cam!, 0, lat)[1];
    const sea = on.createLinearGradient(0, depth(-10), 0, depth(-75));
    sea.addColorStop(0, '#12586a');
    sea.addColorStop(0.45, '#0a3b4b');
    sea.addColorStop(1, '#052430');
    on.fillStyle = sea;
    on.fillRect(0, 0, w, h);
    if (coast) {
      on.save();
      on.transform(cam!.scale * LON_SQUEEZE, 0, 0, -cam!.scale, cam!.x - cam!.lon * cam!.scale * LON_SQUEEZE, cam!.y + cam!.lat * cam!.scale);
      on.fillStyle = '#d8cda6';
      on.fill(coast.land, 'evenodd');
      on.fillStyle = '#dfeeed';
      on.fill(coast.ice, 'evenodd');
      on.restore();
      on.fillStyle = '#dfeeed';
      // The coastlines stop short of the pole, but the ice does not.
      on.fillRect(0, depth(-84), w, Math.max(0, h - depth(-84)));
    }
  }

  function draw(now: number): void {
    requestAnimationFrame(draw);
    if (!step || !w) return;
    rings = rings.filter((r) => now - r.at < RING_MS);
    // Whales drifting on a still sea need fewer pictures, and with less motion none at all.
    if (!from && !stale && !rings.length && (calm || now - last < IDLE_MS)) { api.onFrame(); return; }
    last = now;
    const t = from ? clamp((now - left) / FLY_MS) : 1;
    cam = t < 1 ? between(from!, to!, ease(t)) : to!;
    if (t === 1) from = null;
    // The sea and its coastlines are drawn again only when they move. Between flights the last picture of them is used.
    if (from || stale) {
      paint(from ? ctx : behind.getContext('2d')!);
      stale = Boolean(from);
    }
    if (!from) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(behind, 0, 0);
      ctx.restore();
    }
    for (const r of rings) {
      const [x, y] = project(cam, ...SONGS[r.place].at);
      const age = (now - r.at) / RING_MS;
      ctx.strokeStyle = `rgb(255 217 194 / ${((1 - age) * 0.75 * r.loud).toFixed(3)})`;
      ctx.lineWidth = 1 + 3 * (1 - age);
      ctx.beginPath();
      ctx.arc(x, y, 34 + age * Math.min(w, h) * 0.42, 0, 7);
      ctx.stroke();
    }
    const three = step.places.length > 2;
    if (three) for (const place of step.places) {
      ctx.fillStyle = '#ffd9c2';
      ctx.beginPath();
      ctx.arc(...project(cam, ...SONGS[place].at), 5, 0, 7);
      ctx.fill();
    }
    // With all three places on the map there is only room for the whale in the south.
    for (const place of step.places) if (!three || place === 'a') whale(place, now / 1000, three);
    canvas.dataset.camera = JSON.stringify(cam);
    canvas.dataset.still = String(!from);
    canvas.dataset.rings = String(rings.length);
    api.onFrame();
  }
  new ResizeObserver(() => {
    ({ ctx, w, h } = fitCanvas(canvas, 1.75));
    stale = true;
    if (step && w) { from = null; to = aim(); }
  }).observe(canvas);

  const api: SeaMap = {
    onFrame: () => {},
    show(next) {
      step = next;
      rings = [];
      stale = true;
      const was = cam;
      to = aim();
      from = was && !calm ? was : null;
      left = performance.now();
      canvas.dataset.still = String(!from);
      if (calm) cam = to;
    },
    ring(place, loud) {
      const now = performance.now();
      if (calm || loud < RING_LOUD || rings.some((r) => now - r.at < RING_GAP_MS)) return;
      rings.push({ place, loud, at: now });
    },
    at(place) {
      const [x, y] = project(cam ?? to!, ...SONGS[place].at);
      return { x, y };
    },
    land(all) {
      const [land, ice] = [new Path2D(), new Path2D()];
      for (const ring of all) {
        const path = ring[0]![1] < -62 ? ice : land;
        ring.forEach(([lon, lat], i) => { if (i) path.lineTo(lon, lat); else path.moveTo(lon, lat); });
        path.closePath();
      }
      coast = { land, ice };
      stale = true;
    },
  };
  requestAnimationFrame(draw);
  return api;
}
