// The weekly refresh with a fake clock, a fake D1 and a stubbed GenRank API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleGet } from '../lib/sample.js';
import { load, TOPICS, whole } from '../lib/data.js';

test('a week is shown only when all ten questions are kept', () => {
  assert.deepEqual(whole(['b', 'a'], (slug, w) => w === 'a' || slug !== TOPICS[3].slug), ['a']);
});

test('weeks fill up without a burst, are read once, and a new week appears whole', async () => {
  const store = new Map();
  const DB = { prepare: (sql) => ({ bind: (...v) => ({
    first: async () => store.get(v[0]) ?? null,
    all: async () => ({ results: [...store].filter(([k]) => k >= v[0] && k < v[1]).map(([k, x]) => ({ k, v: x.v })) }),
    run: async () => { store.set(v[0], { v: v[1], at: v[2] }); },
  }) }) };
  const env = { DB, GENRANK_API_KEY: 'test-key' };
  let clock = Date.parse('2026-12-21T00:00:00Z');
  let extra = null;
  let calls = [];
  const realNow = Date.now, realFetch = globalThis.fetch;
  Date.now = () => clock;
  const api = async (u) => {
    const url = new URL(u);
    const path = url.pathname.replace('/api/v2', '');
    calls.push(path);
    if (path === '/runs') { const r = sampleGet(path, url.searchParams); if (extra) r.runs.unshift({ ...r.runs[0], ...extra }); return Response.json(r); }
    if (url.searchParams.get('week') === '2026-12-27') url.searchParams.set('week', '2026-12-20');
    return Response.json(sampleGet(path, url.searchParams));
  };
  globalThis.fetch = api;
  try {
    assert.deepEqual((await load(env)).weeks, ['2026-12-20']); // the first visit reads the newest week only
    assert.equal(calls.length, 11);
    for (let i = 0; i < 3; i++) await load(env);
    calls = [];
    const full = await load(env);
    assert.equal(full.weeks.length, 4);
    assert.deepEqual(calls, []);
    assert.ok(full.topics[0].drug === 0 && full.topics[1].drug > 0);

    clock += 2 * 3600e3;
    extra = { week_start: '2026-12-27', status: 'running' };
    assert.equal((await load(env)).weeks[0], '2026-12-20'); // still being measured
    clock += 2 * 3600e3;
    extra.status = 'completed';
    const jobs = [];
    assert.equal((await load(env, (p) => jobs.push(p))).weeks[0], '2026-12-20'); // sent at once, the new week is read afterwards
    await Promise.all(jobs);
    assert.equal((await load(env)).weeks[0], '2026-12-27');

    // An API that never answers does not delay a visitor.
    clock += 2 * 3600e3;
    globalThis.fetch = () => new Promise(() => {});
    assert.equal((await load(env, () => {})).weeks[0], '2026-12-27');

    clock += 16 * 24 * 3600e3;
    globalThis.fetch = async () => Response.json({ code: 'UNAVAILABLE' }, { status: 503 });
    const late = await load(env);
    assert.deepEqual([late.late, late.weeks[0]], [true, '2026-12-27']);
  } finally { Date.now = realNow; globalThis.fetch = realFetch; }
});
