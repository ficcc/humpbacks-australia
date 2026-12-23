import { unwrapLon } from '../../../shared/geo.ts';
import type { Area, Position, Ring, Track } from '../../../shared/types.ts';
import { LON_SQUEEZE, project, type Camera } from './camera.ts';
import { fadeFor, isSoft, softRadius, type Group } from './group.ts';

export interface ProfilePoint extends Position { label: string; state: 'before' | 'now' | 'after' }
export interface Path { points: [lon: number, lat: number][]; upTo: number; head: [lon: number, lat: number] }

export interface Scene {
  camera: Camera;
  width: number;
  height: number;
  /** 0 is pale chart paper, 1 is deep ocean. */
  dark: number;
  land: Ring[];
  areas?: Area[];
  tracks?: Track[];
  groups?: { list: Group[]; day: string; alpha: number };
  /** The latest reports, ringed when the past weeks are nearly empty. */
  latest?: { list: Position[]; alpha: number };
  path?: Path & { alpha: number };
  points?: ProfilePoint[];
}

type Colour = [number, number, number];
const PAPER: Colour = [239, 233, 218];
const DEEP: Colour = [6, 33, 41];
const PAPER_LAND: Colour = [216, 205, 169];
const DEEP_LAND: Colour = [11, 50, 58];
const PAPER_COAST: Colour = [141, 132, 98];
const DEEP_COAST: Colour = [47, 106, 112];
const PAPER_WHALE: Colour = [184, 64, 31];
const DEEP_WHALE: Colour = [255, 143, 94];
const REPORT = '#ffb087';
const REPORT_CORE = '#ffd9c2';
export const TRACK_COLOUR = '#8fd0c8';
export const AREA_COLOUR: Record<Area['behaviour'], string> = { Migration: '#5fb3c4', Resting: '#d9c36a', Reproduction: '#c98bb0' };

const mix = (a: Colour, b: Colour, t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(' ')})`;

const shapes = new WeakMap<Ring[], { fill: Path2D; edge: Path2D }>();

/** Shapes are built once in map degrees and stretched into place each frame, which keeps scrolling smooth. */
function shapeOf(rings: Ring[]): { fill: Path2D; edge: Path2D } {
  const known = shapes.get(rings);
  if (known) return known;
  const fill = new Path2D();
  const edge = new Path2D();
  // Cuts made at the edge of the map, and where the two halves meet at 180 degrees, are not coastline.
  const isCut = (a: Ring[number], b: Ring[number]) => (a[0] === b[0] && [-40, 180, 400].includes(a[0])) || (a[1] === b[1] && [50, -90].includes(a[1]));
  for (const ring of rings) {
    ring.forEach((p, i) => {
      if (i === 0) fill.moveTo(...p); else fill.lineTo(...p);
      const prev = ring.at(i - 1)!;
      if (isCut(prev, p)) return;
      if (i === 0 || isCut(ring.at(i - 2)!, prev)) edge.moveTo(...prev);
      edge.lineTo(...p);
    });
    fill.closePath();
  }
  const shape = { fill, edge };
  shapes.set(rings, shape);
  return shape;
}

function drawShapes(ctx: CanvasRenderingContext2D, c: Camera, rings: Ring[], fill: string, edge: string, fillAlpha = 1): void {
  const shape = shapeOf(rings);
  ctx.save();
  ctx.transform(c.scale * LON_SQUEEZE, 0, 0, -c.scale, c.x - c.lon * c.scale * LON_SQUEEZE, c.y + c.lat * c.scale);
  ctx.globalAlpha = fillAlpha;
  ctx.fillStyle = fill;
  ctx.fill(shape.fill, 'evenodd');
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.3 / c.scale;
  ctx.strokeStyle = edge;
  ctx.stroke(shape.edge);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, c: Camera, points: [number, number][], colour: string, width: number, alpha = 1): void {
  if (points.length < 2) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  points.forEach((p, i) => { const at = project(c, ...p); if (i === 0) ctx.moveTo(...at); else ctx.lineTo(...at); });
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** A blurred disc: somewhere in here, not exactly here. */
function haze(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgb(255 176 135 / 0.75)');
  g.addColorStop(0.6, 'rgb(255 176 135 / 0.4)');
  g.addColorStop(1, 'rgb(255 176 135 / 0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawMap(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { camera: c, width, height, dark } = scene;
  ctx.fillStyle = mix(PAPER, DEEP, dark);
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = ctx.lineCap = 'round';
  drawShapes(ctx, c, scene.land, mix(PAPER_LAND, DEEP_LAND, dark), mix(PAPER_COAST, DEEP_COAST, dark));
  for (const a of scene.areas ?? []) drawShapes(ctx, c, a.rings, AREA_COLOUR[a.behaviour], AREA_COLOUR[a.behaviour], 0.16);
  for (const t of scene.tracks ?? []) line(ctx, c, t.days.map(([, lon, lat]) => [lon, lat]), TRACK_COLOUR, 2, 0.85);

  if (scene.groups) {
    const { list, day, alpha } = scene.groups;
    for (const g of [...list].sort((a, b) => Number(b.soft) - Number(a.soft))) {
      const fresh = Math.max(...g.reports.map((r) => fadeFor(r.date, day) ?? 0));
      if (g.soft) haze(ctx, g.px, g.py, g.radius, alpha * (0.35 + 0.65 * fresh));
      else {
        dot(ctx, g.px, g.py, g.radius + 5 + 8 * (1 - fresh), REPORT, alpha * 0.2 * fresh);
        dot(ctx, g.px, g.py, g.radius, REPORT_CORE, alpha * (0.4 + 0.6 * fresh));
      }
    }
  }

  if (scene.latest) {
    for (const p of scene.latest.list) {
      const [x, y] = project(c, p.lon, p.lat);
      ctx.globalAlpha = scene.latest.alpha;
      ctx.strokeStyle = REPORT_CORE;
      ctx.lineWidth = 2;
      ctx.setLineDash(isSoft(p, c.scale) ? [4, 5] : []);
      ctx.beginPath();
      ctx.arc(x, y, isSoft(p, c.scale) ? softRadius(p, c.scale) : 6, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
  }

  if (scene.path) {
    const { points, upTo, head, alpha } = scene.path;
    const colour = mix(PAPER_WHALE, DEEP_WHALE, dark);
    line(ctx, c, points, colour, 1.5, alpha * 0.28);
    line(ctx, c, [...points.slice(0, upTo + 1), head], colour, 4, alpha);
    dot(ctx, ...project(c, ...head), 10, colour, alpha);
  }

  for (const p of scene.points ?? []) {
    const [x, y] = project(c, unwrapLon(p.lon), p.lat);
    const alpha = p.state === 'after' ? 0.3 : p.state === 'now' ? 1 : 0.7;
    if (isSoft(p, c.scale)) haze(ctx, x, y, Math.max(16, softRadius(p, c.scale)), alpha);
    dot(ctx, x, y, p.state === 'now' ? 14 : 10, p.state === 'now' ? mix(PAPER_WHALE, DEEP_WHALE, dark) : REPORT_CORE, alpha);
    if (p.label) {
      ctx.globalAlpha = p.state === 'after' ? 0.6 : 1;
      ctx.fillStyle = '#04161c';
      ctx.font = `600 ${p.state === 'now' ? 14 : 12}px "Source Sans 3", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, x, y + 0.5);
      ctx.globalAlpha = 1;
    }
  }
}
