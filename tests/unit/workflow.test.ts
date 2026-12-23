import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parse } from 'yaml';

interface Step { name?: string; uses?: string; run?: string; if?: string; id?: string; env?: Record<string, string>; with?: Record<string, unknown> }
interface Workflow { on: Record<string, unknown>; concurrency: unknown; permissions: Record<string, string>; jobs: Record<string, { steps: Step[] }> }
const text = (name: string) => readFileSync(`.github/workflows/${name}`, 'utf8');
const load = (name: string) => parse(text(name)) as Workflow;
const daily = () => load('daily.yml');
const steps = () => Object.values(daily().jobs).flatMap((j) => j.steps);
const find = (words: string) => { const i = steps().findIndex((s) => `${s.run} ${s.uses}`.includes(words)); expect(i, words).toBeGreaterThanOrEqual(0); return i; };

test('the update runs daily, by hand, and when the site changes', () => {
  expect(daily().on).toEqual({ schedule: [{ cron: '17 18 * * *' }], workflow_dispatch: null, push: { branches: ['main'] } });
  expect(daily().concurrency).toEqual({ group: 'daily', 'cancel-in-progress': false });
  expect(daily().permissions).toEqual({ contents: 'write', pages: 'write', 'id-token': 'write' });
});

test('checks on proposed changes can only read', () => {
  expect(load('ci.yml').permissions).toEqual({ contents: 'read' });
  expect(load('ci.yml').on).toEqual({ pull_request: null, push: { branches: ['main'] } });
});

test('every action is pinned, and no secrets are used', () => {
  for (const name of readdirSync('.github/workflows')) {
    for (const [, ref] of text(name).matchAll(/uses:\s*\S+@(\S+)/g)) expect(ref, name).toMatch(/^[0-9a-f]{40}$/);
    expect(text(name)).not.toContain('secrets.');
  }
});

test('nothing goes live before it is collected, tested and scanned, and a failed source is reported last', () => {
  const order = ['actions/checkout', 'git ls-remote', 'npm ci', 'npm run collect', 'npm run typecheck', 'npm test', 'npm run check:private', '--force', 'status.json', 'npm run build', 'actions/upload-pages-artifact', 'actions/deploy-pages', 'exit 1'].map(find);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(steps()[find('exit 1')]!.if).toContain('failed');
  expect(steps()[find('actions/upload-pages-artifact')]!.with).toMatchObject({ path: 'dist', 'retention-days': 1 });
});

test('a run that waited its turn starts from what the run before it saved, so a locked forecast stays locked', () => {
  expect(steps()[find('actions/checkout')]!.with).toMatchObject({ ref: 'main' });
  const save = steps().find((s) => s.name === 'Save the status')!.run!;
  expect(save).toMatch(/git add status\.json content\/forecasts\.json$/m);
});

test('text from outside never becomes part of a command', () => {
  for (const s of steps()) expect(s.run ?? '', s.name).not.toMatch(/\$\{\{/);
});

test('the status commit does not start another run', () => {
  expect(steps()[find('git commit -qm "chore: update status')]!.run).toContain('[skip ci]');
});
