import { expect, test } from 'vitest';
import { makeGetJson } from '../../collector/http.ts';

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | Error;

function setup(replies: Reply[]) {
  const waits: number[] = [];
  let calls = 0;
  let active = 0;
  let mostActive = 0;
  let clock = 0;
  const get = makeGetJson({
    gapMs: 1100,
    now: () => clock,
    sleep: async (ms) => { waits.push(ms); clock += ms; },
    fetch: async () => {
      active++;
      mostActive = Math.max(mostActive, active);
      await Promise.resolve();
      active--;
      const r = replies[Math.min(calls++, replies.length - 1)]!;
      if (r instanceof Error) throw r;
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: r.headers });
    },
  });
  return { get, waits, calls: () => calls, mostActive: () => mostActive };
}

test('requests run one at a time with a gap between them', async () => {
  const s = setup([{ status: 200, body: { ok: 1 } }]);
  await Promise.all([s.get('https://a.test/1'), s.get('https://a.test/2'), s.get('https://a.test/3')]);
  expect(s.mostActive()).toBe(1);
  expect(s.waits).toEqual([1100, 1100]);
});

test('retries busy servers and network errors with growing waits', async () => {
  const s = setup([{ status: 429 }, { status: 503 }, new Error('socket'), { status: 200, body: { ok: 1 } }]);
  expect(await s.get('https://a.test/x')).toEqual({ ok: 1 });
  expect(s.waits).toEqual([2000, 4000, 8000]);
});

test('waits as long as the server asks', async () => {
  const s = setup([{ status: 429, headers: { 'retry-after': '30' } }, { status: 200 }]);
  await s.get('https://a.test/x');
  expect(s.waits).toEqual([30000]);
});

test('gives up after five tries', async () => {
  const s = setup([{ status: 500 }]);
  await expect(s.get('https://a.test/x')).rejects.toThrow('a.test answered 500');
  expect(s.calls()).toBe(5);
});

test.each([400, 404])('does not retry %i', async (status) => {
  const s = setup([{ status }]);
  await expect(s.get('https://a.test/x')).rejects.toThrow();
  expect(s.calls()).toBe(1);
});

test('errors never include the response or the full address', async () => {
  const s = setup([{ status: 404, body: { user: 'Private Person' } }]);
  const error = await s.get('https://a.test/x?q=secret').catch((e: Error) => e);
  expect(String(error)).toBe('Error: a.test answered 404');
});

test('one failed request does not block the next', async () => {
  const s = setup([{ status: 404 }, { status: 200, body: { ok: 2 } }]);
  await s.get('https://a.test/1').catch(() => {});
  expect(await s.get('https://a.test/2')).toEqual({ ok: 2 });
});

test('requests do not name this project or its owner', async () => {
  let sent = '';
  const get = makeGetJson({ fetch: async (_url, init) => { sent = JSON.stringify(init.headers); return Response.json({}); }, sleep: async () => {} });
  await get('https://example.org/');
  expect(sent).toContain('User-Agent');
  expect(sent).not.toMatch(/humpback|whale|australia|github|@/i);
});

test('gives up at once when a server asks for a very long wait', async () => {
  const s = setup([{ status: 429, headers: { 'retry-after': '3600' } }]);
  await expect(s.get('https://a.test/x')).rejects.toThrow('a.test asked for a wait of 60 minutes');
  expect(s.calls()).toBe(1);
  expect(s.waits).toEqual([]);
});
