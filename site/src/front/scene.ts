import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, HemisphereLight, PerspectiveCamera, Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three';
import { PARTS, type Part } from '../../../content/schema.ts';
import { clamp } from './curve.ts';
import type { Scene3D } from './explore.ts';
import { makeModel, type Hold } from './model.ts';
import { STACKED } from './screen.ts';

/** turn, tilt and distance of the camera, and the point it looks at. */
export type View = [turn: number, tilt: number, distance: number, x: number, y: number, z: number];

/** How to look at each part, which way it faces, and how much of the whale around it stays lit. */
const LOOKS: Record<Part, { turn: number; tilt: number; far: number; faces: [number, number, number]; size: number }> = {
  blowholes: { turn: 0.75, tilt: 0.62, far: 8.5, faces: [0, 1, 0.12], size: 1.5 },
  bumps: { turn: 1, tilt: 0.42, far: 6.4, faces: [0.35, 0.7, 0.6], size: 1.7 },
  mouth: { turn: 0.95, tilt: 0, far: 10, faces: [0.4, -0.1, 0.9], size: 3.2 },
  eye: { turn: 0.36, tilt: 0.06, far: 6, faces: [0.2, 0, 1], size: 0.9 },
  throat: { turn: 0.42, tilt: -0.42, far: 12, faces: [0, -0.7, 0.7], size: 3.3 },
  flippers: { turn: 0.55, tilt: 0.2, far: 13, faces: [0, 0.2, 1], size: 3.4 },
  hump: { turn: -0.35, tilt: 0.24, far: 13, faces: [0, 1, 0.35], size: 2.4 },
  tail: { turn: -1, tilt: -0.8, far: 10.5, faces: [-0.3, 0.05, 0.9], size: 2.7 },
};
/** The parts that have a twin on the whale's other side. */
const TWINS = new Set<Part>(['bumps', 'mouth', 'eye', 'throat']);
const REST: Hold = { open: 0, arch: 0, wave: 0, swim: 0.5 };
const WHOLE_TURN = 2 * Math.PI;
/** Screens up to this wide get the whale with fewer points. */
const SMALL_PX = 760;
/** Room for a dot and its name at the right edge. */
const EDGE_PX = 60;
/** Below this share of an upright stage are the row of names and the hint. */
const FLOOR = 0.85;

/** The part of the stage that words cover, as shares of its size: up to `right` when they are beside the whale. Otherwise from `top` to `bottom`: a card below the whale, or the introduction above it. */
export interface Covered { right: number; top: number; bottom: number }
/** A picture that takes longer than this, a little under 30 a second, is made less sharp. */
const SLOW_MS = 35;
const SHARPNESS = [1.75, 1, 0.75];
/** A device without a graphics card draws at most every second screen, so the rest of the page stays quick. */
const WEAK_MS = 30;

const between = (a: number, b: number) => a + Math.random() * (b - a);

function roundPicture(paint: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  paint(canvas.getContext('2d')!);
  return new CanvasTexture(canvas);
}
const softDot = () => roundPicture((g) => {
  const glow = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  for (const [at, alpha] of [[0, 1], [0.6, 0.75], [1, 0]] as const) glow.addColorStop(at, `rgb(255 255 255 / ${alpha})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
});
const bubblePicture = () => roundPicture((g) => {
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineWidth = 5;
  g.beginPath(); g.arc(32, 32, 26, 0, 7); g.stroke();
  g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1;
  g.beginPath(); g.arc(23, 22, 5, 0, 7); g.fill();
});

/** Draws the whale on a canvas that already has a WebGL context. */
export function mountScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, { calm, weak = false, covered = () => ({ right: 0, top: 1, bottom: 0 }), onLost }: { calm: boolean; weak?: boolean; covered?: () => Covered; onLost: () => void }): Scene3D & { pose(view: View, open: 0 | 1): void } {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 120);
  const light = (colour: string, strength: number, x: number, y: number, z: number) => { const l = new DirectionalLight(colour, strength); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new HemisphereLight('#c9f0f5', '#1d5564', 2.3));
  light('#ffffff', 2.5, 3, 9, 5);
  light('#7fe0ec', 1.3, -6, 1, -6);
  const lamp = light('#dff6fa', 0.75, 0, 0, 9);
  const model = makeModel(innerWidth > SMALL_PX && !weak ? 1 : 0.6);
  scene.add(model.group);

  /* Drifting specks, krill and bubbles. */
  function cloud(count: number, size: number, color: string, map: CanvasTexture, opacity: number) {
    const at = new Float32Array(count * 3).fill(99);
    const attribute = new BufferAttribute(at, 3);
    const points = new Points(new BufferGeometry().setAttribute('position', attribute), new PointsMaterial({ size, color, map, transparent: true, opacity, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    return { count, points, set(i: number, x: number, y: number, z: number) { at.set([x, y, z], i * 3); attribute.needsUpdate = true; } };
  }
  const dot = softDot();
  const specks = cloud(170, 0.055, '#dff6fa', dot, 0.5);
  const speck = Array.from({ length: specks.count }, () => ({ x: between(-11, 11), y: between(-6, 6), z: between(-7, 7) }));
  const krill = cloud(240, 0.13, '#ff9e74', dot, 0.95);
  const swarm = Array.from({ length: krill.count }, () => ({ t: between(0, 1), y: between(-1, 1), z: between(-1, 1), v: between(0.22, 0.4) }));
  const bubbles = cloud(150, 0.2, '#ffffff', bubblePicture(), 0.9);
  const rising = Array.from({ length: bubbles.count }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  let puff = 0;

  /* What the whale is doing, and what it is on its way to. */
  let part: Part | null = null;
  let hold: Hold = { ...REST };
  let goal: Hold = { ...REST };
  let doing: Part | null = null;
  let later = 0;
  let dim = 0;
  let spun = { turn: 0, tilt: 0 };
  let spunAt = -1e9;
  let idle = 0;
  let clock = 0;
  let fixed: View | null = null;
  let eye: { turn: number; tilt: number; far: number; x: number; y: number; z: number; right: number; down: number } | null = null;
  const seen = new Map(PARTS.map((p) => [p, { x: 0, y: 0, shown: false }]));

  let [width, height] = [1, 1];
  let words: Covered = { right: 0, top: 1, bottom: 0 };
  let resized = true;
  let sharp = weak ? SHARPNESS.length - 1 : 0;
  function fit(): void {
    resized = false;
    words = covered();
    [width, height] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, SHARPNESS[sharp]!));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  }

  /** Where the camera should be. */
  function aim(): NonNullable<typeof eye> {
    if (fixed) { const [turn, tilt, far, x, y, z] = fixed; return { turn, tilt, far, x, y, z, right: 0, down: 0 }; }
    const stacked = STACKED.matches;
    /** The share of the width that is left for the whale. */
    const free = 1 - words.right;
    if (part) {
      const look = LOOKS[part];
      const at = model.spotOf(part);
      return {
        turn: look.turn + spun.turn, tilt: clamp(look.tilt + spun.tilt, -1.35, 1.35), far: look.far * Math.max(1, stacked ? (0.95 * height) / width : (1.25 * height) / (width * free)),
        x: at.x * 0.82, y: at.y * 0.7, z: at.z * 0.35, right: stacked ? 0 : -words.right / 2, down: stacked ? 0.47 - words.top / 2 : 0,
      };
    }
    const edge = EDGE_PX / width;
    const room = Math.max(1, ((stacked ? 1.18 : 1.05 / (free - edge)) * height) / width);
    return { turn: 0.42 + spun.turn + Math.sin(idle * 0.35) * 0.16, tilt: clamp(0.1 + spun.tilt, -1.35, 1.35), far: (stacked ? 19.5 : 19) * room, x: -0.2, y: -0.35, z: 0, right: stacked ? 0 : (edge - words.right) / 2, down: stacked ? 0.5 - (words.bottom + FLOOR) / 2 : 0 };
  }

  function blow(dt: number): void {
    const from = model.spotOf('blowholes');
    const release = calm ? puff : Math.min(puff, 2);
    for (let n = 0; n < release; n++) {
      const b = rising.find((r) => r.life <= 0);
      if (!b) break;
      const up = calm ? between(0, 3) : 0;
      Object.assign(b, { life: between(1.2, 2.1), x: from.x + between(-0.1, 0.1) - up * 0.15, y: from.y + 0.1 + up, z: between(-0.12, 0.12) * (1 + up * 2), vx: between(-0.5, -0.1), vy: between(1.2, 2.4), vz: between(-0.35, 0.35) });
      puff--;
    }
    for (const [i, b] of rising.entries()) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.life > 0) bubbles.set(i, b.x, b.y, b.z); else bubbles.set(i, 99, 99, 99);
    }
  }

  function draw(dt: number): void {
    // A canvas is wiped when its size changes, so that is only done right before drawing on it.
    if (resized) fit();
    /** How far to move towards a goal in this frame. Nothing glides for someone who asked for less motion. */
    const step = (speed: number) => (calm || fixed ? 1 : 1 - Math.exp(-dt * speed));
    if (!calm) clock += dt;
    if (!part && !calm) idle += dt;
    hold = {
      open: hold.open + (goal.open - hold.open) * step(3.2), arch: hold.arch + (goal.arch - hold.arch) * step(2.4),
      wave: hold.wave + (goal.wave - hold.wave) * step(4), swim: hold.swim + (goal.swim - hold.swim) * step(2),
    };
    if (Math.abs(hold.open - goal.open) < 0.005) hold.open = goal.open;
    dim += ((part ? 1 : 0) - dim) * step(3);
    model.pose(clock, hold);
    if (part) model.light(model.spotOf(part), LOOKS[part].size, dim); else model.light(new Vector3(), 2, dim);

    const to = aim();
    const near = step(performance.now() - spunAt < 200 ? 14 : 2.6);
    if (!eye) eye = to; else for (const k of Object.keys(to) as (keyof typeof to)[]) eye[k] += (to[k] - eye[k]) * near;
    camera.position.set(eye.x + Math.sin(eye.turn) * Math.cos(eye.tilt) * eye.far, eye.y + Math.sin(eye.tilt) * eye.far, eye.z + Math.cos(eye.turn) * Math.cos(eye.tilt) * eye.far);
    camera.lookAt(eye.x, eye.y, eye.z);
    camera.setViewOffset(width, height, eye.right * width, eye.down * height, width, height);
    camera.updateMatrixWorld();
    lamp.position.copy(camera.position);

    for (const [i, s] of speck.entries()) { s.x = s.x < -11 ? 11 : s.x - (calm ? 0 : dt * 0.35); specks.set(i, s.x, s.y, s.z); }
    krill.points.visible = hold.open > 0.04;
    if (krill.points.visible) {
      krill.points.material.opacity = hold.open * 0.95;
      for (const [i, k] of swarm.entries()) {
        if (!calm) k.t = (k.t + dt * k.v * (0.4 + hold.open)) % 1;
        const away = 1 - k.t;
        krill.set(i, 3.2 + away * 6.5, -0.95 + k.y * (0.35 + away * 1.5) + Math.sin(clock * 3 + i) * 0.05, k.z * (0.35 + away * 1.6) + Math.cos(clock * 2.4 + i) * 0.05);
      }
    }
    blow(calm ? 0 : dt);

    for (const p of PARTS) {
      const at = model.spotOf(p);
      const faces = new Vector3(...LOOKS[p].faces);
      if (TWINS.has(p) && camera.position.z < 0) { at.z *= -1; faces.z *= -1; }
      const shown = faces.normalize().dot(camera.position.clone().sub(at).normalize()) > -0.12;
      at.project(camera);
      seen.set(p, { x: ((at.x + 1) / 2) * width, y: ((1 - at.y) / 2) * height, shown });
    }
    renderer.render(scene, camera);
    canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
    canvas.dataset.yaw = eye.turn.toFixed(2);
    canvas.dataset.open = hold.open.toFixed(2);
    api.onFrame();
  }

  /* One picture after another while the whale can be seen. For less motion, one picture whenever something changed. */
  let running = 0;
  let before = 0;
  let visible = false;
  let took = 0;
  let pictures = 0;
  function frame(now: number): void {
    const gap = now - before;
    if (weak && !calm && gap < WEAK_MS) { running = requestAnimationFrame(frame); return; }
    before = now;
    running = 0;
    draw(Math.min(0.05, gap / 1000));
    if (calm) return;
    running = requestAnimationFrame(frame);
    // The first pictures are slow on every device.
    if (gap > 500 || Number(canvas.dataset.frames) < 10) return;
    took += gap;
    pictures++;
    if (took < 1000) return;
    if (took / pictures > SLOW_MS && sharp < SHARPNESS.length - 1) { sharp++; resized = true; }
    took = pictures = 0;
  }
  function wake(): void {
    const run = visible && !document.hidden;
    if (run && !running) { before = performance.now(); running = requestAnimationFrame(frame); }
    if (!run && running) { cancelAnimationFrame(running); running = 0; }
  }
  const watch = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; wake(); });
  const measure = new ResizeObserver(() => { resized = true; wake(); });
  document.addEventListener('visibilitychange', wake);
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  function rest(): void {
    clearTimeout(later);
    doing = null;
    goal = { ...REST };
    puff = 0;
    if (calm) for (const b of rising) b.life = 0;
  }
  const then = (ms: number, what: () => void) => { if (!calm) later = window.setTimeout(what, ms); };

  const api = {
    onFrame: () => {},
    look(to: Part | null) {
      rest();
      part = to;
      words = covered();
      spun = { turn: 0, tilt: 0 };
      // Whatever turns were spun, go the short way round.
      if (eye) eye.turn -= Math.round((eye.turn - aim().turn) / WHOLE_TURN) * WHOLE_TURN;
      wake();
    },
    act(what: Part) {
      const again = doing === what;
      const open = goal.open;
      rest();
      // With nothing moving, a second press puts the whale back as it was.
      if (calm && again) { wake(); return; }
      doing = what;
      if (what === 'blowholes') { puff = 70; then(2600, rest); }
      if (what === 'mouth') { if (open) then(700, () => { goal.open = 1; }); else goal.open = 1; }
      if (what === 'eye') { goal.wave = 0.8; then(3000, rest); }
      if (what === 'throat') { goal.open = 1; then(3800, rest); }
      if (what === 'flippers') { goal.wave = 1; then(4200, rest); }
      if (what === 'hump') { goal.arch = 1; then(3600, rest); }
      if (what === 'tail') { goal.swim = 1.15; then(6000, rest); }
      wake();
    },
    dotAt: (which: Part) => seen.get(which)!,
    spin(turn: number, tilt: number) {
      spun = { turn: spun.turn + turn, tilt: clamp(spun.tilt + tilt, -1.1, 1.1) };
      spunAt = performance.now();
      wake();
    },
    pose(view: View, open: 0 | 1) {
      fixed = view;
      goal = { ...REST, open };
      wake();
    },
    stop() {
      clearTimeout(later);
      watch.disconnect();
      measure.disconnect();
      document.removeEventListener('visibilitychange', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      cancelAnimationFrame(running);
      visible = false;
      renderer.dispose();
    },
  };
  watch.observe(canvas);
  measure.observe(canvas);
  return api;
}
