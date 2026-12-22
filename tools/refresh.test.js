// The weekly refresh with a fake clock, a fake D1 and a stubbed GenRank API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleGet } from '../lib/sample.js';
import { getIndex, getTopic, rareNames } from '../lib/data.js';
import { firstNames, group } from '../public/assets/math.js';

test('rare names: said twice or more, never a first name or its variant', () => {
  const x = (s) => ({ slug: s, name: s });
  const answers = Array.from({ length: 24 }, (_, i) => ({ ai: 'a', week: 'w', names: [x('top'), x('second'), ...(i < 3 ? [x('few'), x('top deluxe')] : []), ...(i === 5 ? [x('once')] : [])] }));
  assert.deepEqual(rareNames(answers, firstNames(group(answers)).rows).map((r) => r.slug), ['few']);
});

test('variants and spellings of one brand count as one gift, and the exact names stay visible', () => {
  const a = (name) => ({ ai: 'a', week: 'w', names: [{ slug: name, name }] });
  const { total, rows } = firstNames(group(['정관장 (KGC인삼공사 브랜드)', '정관장 에브리타임', 'Godiva', '고디바 골드 컬렉션', '안동소주', '안동소주일품'].map(a)));
  assert.equal(total, 6);
  assert.deepEqual(rows.map((r) => [r.name, r.count]).sort(), [['고디바', 2], ['안동소주', 1], ['안동소주일품', 1], ['정관장', 2]]);
  assert.deepEqual(rows.find((r) => r.name === '정관장').variants.map((v) => v.slug), ['정관장 (KGC인삼공사 브랜드)', '정관장 에브리타임']);
});

test('a new completed week is read once, older weeks come from the store', async () => {
  const store = new Map();
  const DB = { prepare: (sql) => ({ bind: (...v) => ({
    first: async () => store.get(v[0]) ?? null,
    run: async () => { assert.match(sql, /^INSERT/); store.set(v[0], { v: v[1], at: v[2] }); },
  }) }) };
  const env = { DB, GENRANK_API_KEY: 'test-key' };
  let clock = Date.parse('2026-12-21T00:00:00Z');
  let extra = null; // the week that appears later
  let calls = [];
  const realNow = Date.now, realFetch = globalThis.fetch;
  Date.now = () => clock;
  globalThis.fetch = async (u) => {
    const url = new URL(u);
    const path = url.pathname.replace('/api/v2', '');
    calls.push(path + (url.searchParams.get('week') ? `@${url.searchParams.get('week')}` : ''));
    if (path === '/runs') {
      const r = sampleGet(path, url.searchParams);
      if (extra) r.runs.unshift({ ...r.runs[0], ...extra });
      return Response.json(r);
    }
    if (url.searchParams.get('week') === '2026-12-27') url.searchParams.set('week', '2026-12-20');
    return Response.json(sampleGet(path, url.searchParams));
  };
  try {
    let i = await getIndex(env);
    await getTopic(env, i, i.topics[0].slug);
    calls = [];
    i = await getIndex(env);
    await getTopic(env, i, i.topics[0].slug);
    assert.deepEqual(calls, []);

    clock += 2 * 3600e3;
    extra = { week_start: '2026-12-27', status: 'running' };
    assert.equal((await getIndex(env)).weeks[0], '2026-12-20'); // not shown while still being measured
    clock += 2 * 3600e3;
    extra.status = 'completed';
    i = await getIndex(env);
    assert.equal(i.weeks[0], '2026-12-27');
    calls = [];
    await getTopic(env, i, i.topics[0].slug);
    assert.deepEqual(calls, ['/questions/products-best-general-2/results@2026-12-27']);

    // With a place to put work after the page, an old index never makes the visitor wait.
    clock += 2 * 3600e3;
    globalThis.fetch = () => new Promise(() => {}); // an API that never answers
    const jobs = [];
    assert.equal((await getIndex(env, (p) => jobs.push(p))).weeks[0], '2026-12-27');
    assert.equal(jobs.length, 1);

    // A week that is known but not read yet: four older weeks are shown, the new one is fetched afterwards.
    store.delete('live:answers:products-best-general-2:2026-12-27');
    const t = await getTopic(env, i, i.topics[0].slug, (p) => jobs.push(p));
    assert.deepEqual([t.weeks.length, t.weeks[0], t.partial], [4, '2026-12-20', false]);

    // No new week for nine days after the last one: the page says so.
    clock += 16 * 24 * 3600e3;
    globalThis.fetch = async () => Response.json({ code: 'UNAVAILABLE' }, { status: 503 });
    const late = await getIndex(env);
    assert.deepEqual([late.late, late.weeks[0]], [true, '2026-12-27']);
  } finally { Date.now = realNow; globalThis.fetch = realFetch; }
});
