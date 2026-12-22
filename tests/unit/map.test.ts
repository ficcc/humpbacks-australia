import { expect, test } from 'vitest';
import type { Sighting } from '../../shared/types.ts';
import { fitCamera, project, unproject, zoomAt, type Camera } from '../../site/src/map/camera.ts';
import { fadeFor, groupReports, hitGroups, isSoft } from '../../site/src/map/group.ts';

const cam: Camera = { lon: 133, lat: -27, scale: 15, x: 600, y: 300 };
const s = (over: Partial<Sighting> = {}): Sighting => ({ source: 'inat', id: '1', date: '2026-07-01', lat: -25, lon: 153, accuracyM: 10, blurred: false, licence: 'cc0', ...over });

test('unproject reverses project', () => {
  const [lon, lat] = unproject(cam, ...project(cam, 153.1, -25.2));
  expect(lon).toBeCloseTo(153.1);
  expect(lat).toBeCloseTo(-25.2);
});

test('north is up, east is right, and east carries on past 180', () => {
  expect(project(cam, 133, -20)[1]).toBeLessThan(project(cam, 133, -30)[1]);
  expect(project(cam, -179, 0)[0]).toBeGreaterThan(project(cam, 179, 0)[0]);
});

test('zooming keeps the point under the cursor still, within limits', () => {
  const before = unproject(cam, 200, 150);
  const zoomed = zoomAt(cam, 2, 200, 150);
  expect(zoomed.scale).toBe(30);
  expect(unproject(zoomed, 200, 150)[0]).toBeCloseTo(before[0]);
  expect(unproject(zoomed, 200, 150)[1]).toBeCloseTo(before[1]);
  expect(zoomAt(cam, 1000, 0, 0).scale).toBe(400);
  expect(zoomAt(cam, 0.0001, 0, 0).scale).toBe(4);
});

test('a camera fitted to points shows all of them inside the frame', () => {
  const points: [number, number][] = [[153, -25], [167, -68], [181, -40]];
  const c = fitCamera(points, { left: 400, top: 50, right: 1200, bottom: 700 });
  for (const p of points) {
    const [x, y] = project(c, ...p);
    expect(x).toBeGreaterThanOrEqual(400); expect(x).toBeLessThanOrEqual(1200);
    expect(y).toBeGreaterThanOrEqual(50); expect(y).toBeLessThanOrEqual(700);
  }
  expect(fitCamera([[153, -25]], { left: 0, top: 0, right: 300, bottom: 300 }).scale).toBeLessThanOrEqual(60);
});

test('reports fade over three weeks and never show early', () => {
  expect(fadeFor('2026-07-01', '2026-07-01')).toBe(1);
  expect(fadeFor('2026-07-01', '2026-07-08')).toBeCloseTo(2 / 3);
  expect(fadeFor('2026-07-01', '2026-07-22')).toBeNull();
  expect(fadeFor('2026-07-02', '2026-07-01')).toBeNull();
});

test('a report is soft when its position is less certain than a dot', () => {
  expect(isSoft(s({ accuracyM: 11132 }), 15)).toBe(false);
  expect(isSoft(s({ accuracyM: 11132 }), 400)).toBe(true);
  expect(isSoft(s({ accuracyM: 111319 }), 15)).toBe(true);
  expect(isSoft(s({ accuracyM: 20000 }), 15)).toBe(false);
  expect(isSoft(s({ accuracyM: null }), 400)).toBe(false);
  expect(isSoft(s({ blurred: true }), 4)).toBe(true);
});

test('many reports at one spot make one group that holds them all', () => {
  const groups = groupReports(Array.from({ length: 500 }, (_, i) => s({ id: String(i) })), cam, 10);
  expect(groups).toHaveLength(1);
  expect(groups[0]!.reports).toHaveLength(500);
});

test('soft and exact reports never share a group', () => {
  const groups = groupReports([s(), s({ id: '2', accuracyM: 111319 })], cam, 10);
  expect(groups.map((g) => g.soft).sort()).toEqual([false, true]);
});

test('zooming in pulls groups apart', () => {
  const pair = [s(), s({ id: '2', lat: -25.3 })];
  expect(groupReports(pair, cam, 10)).toHaveLength(1);
  expect(groupReports(pair, { ...cam, scale: 200 }, 10)).toHaveLength(2);
});

test('a tap finds every group in reach, exact before soft', () => {
  const groups = groupReports([s({ accuracyM: 111319 }), s({ id: '2', lat: -25.6 }), s({ id: '3', lat: -30 })], cam, 4);
  const [x, y] = project(cam, 153, -25);
  const ids = (px: number, py: number) => hitGroups(groups, px, py, 22).map((g) => g.reports[0]!.id);
  expect(ids(x, y)).toEqual(['2', '1']);
  expect(ids(x, y + 75)).toEqual(['3']);
  expect(ids(0, 0)).toEqual([]);
});

test('inside a soft area counts as a hit even away from its middle', () => {
  const groups = groupReports([s({ accuracyM: 111319 })], { ...cam, scale: 50 }, 10);
  const [x, y] = project({ ...cam, scale: 50 }, 153, -25);
  expect(hitGroups(groups, x + 45, y, 22)).toHaveLength(1);
});
