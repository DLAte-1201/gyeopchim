// Reads GenRank once per edition, keeps a compact copy in D1, serves pages from the copy.
import { get, isLive } from './genrank.js';
import { firstNames, clashChance, percent, group, sameGift, countsAs, shown } from '../public/assets/math.js';

const HOUR = 3600e3;
const SEED = 'products-best-general-2'; // "부모님 선물로 인기 있는 브랜드 추천해 줘"
const SHOWN = 4; // weeks in every calculation
const mode = (env) => (isLive(env) ? 'live' : 'sample');

async function read(env, k) {
  const row = await env.DB.prepare('SELECT v, at FROM cache WHERE k = ?').bind(k).first();
  return row && { value: JSON.parse(row.v), at: row.at };
}
const write = (env, k, v, at = Date.now()) =>
  env.DB.prepare('INSERT INTO cache (k, v, at) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = ?2, at = ?3')
    .bind(k, JSON.stringify(v), at).run();

// Gift questions left out: their answers are marketplace listing titles, not names a person would recognise.
const LEFT_OUT = new Set(['baby-dolls-transactional-character-figure']);
const PAGE = 200;

// Every active gift question of the index: all product questions, page by page, then the matching categories outside products.
// Throws when any page is missing, so a half-read list never replaces a complete one.
async function findTopics(env) {
  const list = (key, offset) => get(env, `/categories/${key}/questions`, { limit: PAGE, offset });
  const [first, { categories }] = await Promise.all([list('products', 0), get(env, '/categories', { q: '선물', limit: 50 })]);
  const rest = [];
  for (let o = PAGE; o < (first.total || 0); o += PAGE) rest.push(list('products', o));
  for (const c of categories) if (c.key !== 'products' && !c.key.startsWith('products-')) rest.push(list(c.key, 0));
  const found = new Map();
  for (const r of [first, ...await Promise.all(rest)]) {
    for (const q of r.questions) {
      if (q.status === 'active' && !q.region_id && q.text.includes('선물') && !LEFT_OUT.has(q.slug)) found.set(q.slug, { slug: q.slug, text: q.text });
    }
  }
  const seed = found.get(SEED) || { slug: SEED, text: '부모님 선물로 인기 있는 브랜드 추천해 줘' };
  found.delete(SEED);
  return [seed, ...found.values()].slice(0, 24);
}

// Sunday has a tenth of the daily quota, and the question list hardly changes: read it again on another day.
const isSunday = () => new Date(Date.now() + 9 * HOUR).getUTCDay() === 0;

async function refresh(env, k, kept) {
  if (kept) await write(env, k, kept.value); // visitors arriving meanwhile do not ask again
  try {
    const { runs } = await get(env, '/runs', { weeks: 6 });
    const weeks = [...new Set(runs.filter((r) => r.status === 'completed').map((r) => r.week_start))].sort().reverse().slice(0, SHOWN + 1);
    if (!weeks.length) throw new Error('no completed week');
    let { topics, topicsAt = 0 } = kept?.value || {};
    if (!topics || (Date.now() - topicsAt > 6 * 24 * HOUR && !isSunday())) {
      try { topics = await findTopics(env); topicsAt = Date.now(); } catch (err) { if (!topics) throw err; }
    }
    const index = { weeks, topics, topicsAt };
    await write(env, k, index);
    return index;
  } catch (err) {
    if (!kept) throw err;
    await write(env, k, kept.value, Date.now() - HOUR + 5 * 60e3); // try again in five minutes
    return kept.value;
  }
}

// index = { weeks: [newest .. oldest], topics }. /runs is asked at most once an hour, after the page has been sent,
// so a slow or refusing API never delays a visitor once anything has been kept.
export async function getIndex(env, later) {
  const k = `${mode(env)}:index`;
  const kept = await read(env, k);
  let value = kept?.value;
  if (!kept) value = await refresh(env, k);
  else if (Date.now() - kept.at >= HOUR) {
    const job = refresh(env, k, kept);
    if (later) later(job.catch(() => {})); else value = await job;
  }
  // A new week is measured every Sunday. Two days past that without one, the page says so.
  return { ...value, late: Date.now() - Date.parse(value.weeks[0]) > 9 * 24 * HOUR };
}

const answersKey = (env, slug, week) => `${mode(env)}:answers:${slug}:${week}`;

// A measured week never changes, so each (question, week) is read once. The answer text is not kept.
async function fetchWeek(env, slug, week) {
  const r = await get(env, `/questions/${encodeURIComponent(slug)}/results`, { week }).catch((err) => {
    if (err.status === 404) return { models: [], responses: [] }; // not asked that week: kept as empty
    throw err;
  });
  const names = Object.fromEntries(r.models.map((m) => [m.model_id, m.name]));
  const value = r.responses.filter((a) => a.status === 'ok').map((a) => ({
    ai: names[a.model_id] || a.model_id,
    week,
    names: a.entities.filter((e) => e.role === 'answer').sort((x, y) => x.rank - y.rank).map((e) => ({ slug: e.slug, name: e.name })),
  }));
  await write(env, answersKey(env, slug, week), value);
  return value;
}

// The newest four weeks already kept, newest first. One spare week keeps the page whole until a new week is read.
const newest = (weeks, has) => weeks.filter(has).slice(0, SHOWN);

export async function getTopic(env, index, slug, later) {
  const topic = index.topics.find((t) => t.slug === slug);
  if (!topic) return null;
  const kept = new Map();
  await Promise.all(index.weeks.map(async (w) => { const r = await read(env, answersKey(env, slug, w)); if (r) kept.set(w, r.value); }));
  const need = index.weeks.slice(0, SHOWN).filter((w) => !kept.has(w));
  let failed = [];
  if (need.length) {
    const job = Promise.allSettled(need.map((w) => fetchWeek(env, slug, w)));
    if (later && kept.size >= SHOWN - 1) later(job);
    else {
      const parts = await job;
      parts.forEach((p, i) => { if (p.status === 'fulfilled') kept.set(need[i], p.value); });
      failed = parts.filter((p) => p.status === 'rejected');
    }
  }
  if (!kept.size && failed.length) throw failed[0].reason;
  const answers = group(newest(index.weeks, (w) => kept.has(w)).flatMap((w) => kept.get(w)));
  return { ...topic, answers, weeks: [...new Set(answers.map((a) => a.week))], partial: failed.length > 0 };
}

// How many of the answers name each gift, whatever its place.
export function mentions(answers) {
  const by = new Map();
  for (const a of answers) for (const n of new Map(a.names.map((x) => [x.slug, x])).values()) {
    const row = by.get(n.slug) || { ...n, count: 0, ais: new Set() };
    row.count++;
    row.ais.add(a.ai);
    by.set(n.slug, row);
  }
  return [...by.values()].map((r) => ({ ...r, ais: [...r.ais] })).sort((a, b) => b.count - a.count);
}

// Named more than once, never first, not a variant of a first name, and in at most a quarter of the answers.
export function rareNames(answers, firsts) {
  return mentions(answers)
    .filter((m) => m.count > 1 && m.count <= answers.length / 4 && !firsts.some((f) => f.variants.some((v) => sameGift(v.name, m.name))))
    .slice(0, 6);
}

// Every answer already kept, per question: one read of the store serves the comparison, the name pages and the sitemap.
export async function chances(env, index) {
  const prefix = `${mode(env)}:answers:`;
  const { results } = await env.DB.prepare('SELECT k, v FROM cache WHERE k >= ?1 AND k < ?2').bind(prefix, `${prefix}\uffff`).all();
  const kept = new Map(results.map((r) => [r.k, r.v]));
  const gifts = new Set();
  const topics = index.topics.map((t) => {
    const at = (w) => kept.get(`${prefix}${t.slug}:${w}`);
    const weeks = newest(index.weeks, at);
    const answers = group(weeks.flatMap((w) => JSON.parse(at(w))));
    // The sitemap lists only names with something to say: said first, or in three answers or more.
    for (const a of answers) if (a.said) gifts.add(a.said.slug);
    for (const m of mentions(answers)) if (m.count > 2) gifts.add(m.slug);
    // Fewer than four weeks kept: no number yet, so no page can disagree with the question's own page.
    const { total, rows } = firstNames(weeks.length === SHOWN ? answers : []);
    const chance = clashChance(rows, total, 3);
    return { ...t, answers, weeks, total, top: rows[0], chance, p: total ? percent(chance) : null, cold: index.weeks.slice(0, SHOWN).some((w) => !at(w)) };
  });
  return { topics, gifts: [...gifts] };
}

// A gift page is served from answers already kept, so an unknown name never spends quota.
export async function getGift(env, index, slug) {
  const seen = [];
  for (const t of (await chances(env, index)).topics) {
    const hit = mentions(t.answers).find((m) => m.slug === slug);
    if (!hit) continue;
    // Counted like the question page: "정관장 에브리타임" is a 정관장 answer.
    const said = t.answers.filter((a) => a.names.some((n) => countsAs(hit.name, n.name)));
    seen.push({ topic: t, slug, name: hit.name, count: said.length, ais: [...new Set(said.map((a) => a.ai))], week: t.weeks[0], total: t.answers.length,
      named: t.answers.filter((a) => a.said).length, firsts: t.answers.filter((a) => a.said && countsAs(hit.name, a.said.name)).length });
  }
  return seen.length ? { slug, name: shown(seen[0].name), seen } : null;
}
