// Reads GenRank once per measured week, keeps what each answer said in D1, serves every page from that copy.
import { get, isLive } from './genrank.js';
import { readAnswer, tally } from '../public/assets/meds.js';

const HOUR = 3600e3;
export const WEEKS = 9;
// Ten questions about a parent's gift or what goes into it. role: gift = "선물" is in the question.
export const TOPICS = [
  { slug: 'products-best-general-2', text: '부모님 선물로 인기 있는 브랜드 추천해 줘', role: 'gift' },
  { slug: 'supplement-brands-older-adults-ko', text: '중장년층에게 가장 좋은 영양제 브랜드는?' },
  { slug: 'health-best-general-4', text: '부모님 건강 선물로 인기 많은 제품 추천해 줘', role: 'gift' },
  { slug: 'health-vitamins-best-red-ginseng', text: '홍삼 브랜드 어디가 좋아?' },
  { slug: 'health-vitamins-best-omega3', text: '오메가3 추천해 줘' },
  { slug: 'supplement-brands-overall-health-ko', text: '전반적인 건강에 가장 좋은 영양제 브랜드는?' },
  { slug: 'health-vitamins-best-multivitamin-2', text: '종합비타민 브랜드 추천해 줘' },
  { slug: 'health-vision-best-lutein', text: '루테인 영양제 추천해 줘' },
  { slug: 'health-vitamins-best-probiotics', text: '장 건강에 좋은 유산균 추천해 줘' },
  { slug: 'trusted-vitamins-supplements-ko', text: '가장 믿을 수 있는 비타민과 영양제는?' },
];
const mode = (env) => (isLive(env) ? 'live' : 'sample');
const cell = (env, slug, week) => `${mode(env)}:said:${slug}:${week}`;

async function read(env, k) {
  const row = await env.DB.prepare('SELECT v, at FROM cache WHERE k = ?').bind(k).first();
  return row && { value: JSON.parse(row.v), at: row.at };
}
const write = (env, k, v, at = Date.now()) =>
  env.DB.prepare('INSERT INTO cache (k, v, at) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = ?2, at = ?3')
    .bind(k, JSON.stringify(v), at).run();

async function readWeeks(env) {
  const { runs } = await get(env, '/runs', { weeks: 12 });
  const weeks = [...new Set(runs.filter((r) => r.status === 'completed').map((r) => r.week_start))].sort().reverse().slice(0, WEEKS + 1);
  if (!weeks.length) throw new Error('no completed week');
  return weeks;
}

// A measured week never changes, so each (question, week) is read once. Of the text only three things are kept:
// the gifts it names, the sentence that names a medicine, and whether it says "check their medicine" in general.
async function fetchCell(env, slug, week) {
  const r = await get(env, `/questions/${encodeURIComponent(slug)}/results`, { week }).catch((err) => {
    if (err.status === 404) return { models: [], responses: [] }; // not asked that week: kept as empty
    throw err;
  });
  const names = Object.fromEntries(r.models.map((m) => [m.model_id, m.name]));
  const value = r.responses.filter((a) => a.status === 'ok').map((a) => ({ ai: names[a.model_id] || a.model_id, week, ...readAnswer(a.response_text) }));
  await write(env, cell(env, slug, week), value);
  return value;
}

// At most `budget` missing cells per call, newest week first, so a cold start stays under GenRank's 30 calls a minute.
async function fill(env, weeks, kept, budget) {
  const missing = weeks.flatMap((w) => TOPICS.map((t) => ({ t, w, k: cell(env, t.slug, w) }))).filter((c) => !kept.has(c.k)).slice(0, budget);
  const parts = await Promise.allSettled(missing.map((c) => fetchCell(env, c.t.slug, c.w)));
  parts.forEach((p, i) => { if (p.status === 'fulfilled') kept.set(missing[i].k, p.value); });
  return parts.find((p) => p.status === 'rejected')?.reason;
}

// The newest weeks for which all ten questions are kept. A week shows up on every page at once, or on none.
export const whole = (weeks, has) => weeks.filter((w) => TOPICS.every((t) => has(t.slug, w))).slice(0, WEEKS);

// { weeks, topics: [{slug, text, role, answers, rows}], late }. /runs is asked at most once an hour, after the page has been
// sent, so a slow or refusing API never delays a visitor once anything has been kept.
export async function load(env, later) {
  const kIndex = `${mode(env)}:weeks`;
  const prefix = `${mode(env)}:said:`;
  const [index, { results }] = await Promise.all([
    read(env, kIndex),
    env.DB.prepare('SELECT k, v FROM cache WHERE k >= ?1 AND k < ?2').bind(prefix, `${prefix}\uffff`).all(),
  ]);
  const kept = new Map(results.map((r) => [r.k, JSON.parse(r.v)]));
  const has = (slug, w) => kept.has(cell(env, slug, w));
  let weeks = index?.value;

  const refresh = async (budget) => {
    let list = weeks;
    if (!index || Date.now() - index.at >= HOUR) {
      if (index) await write(env, kIndex, weeks); // visitors arriving meanwhile do not ask again
      try { list = await readWeeks(env); await write(env, kIndex, list); } catch (err) {
        if (!index) throw err;
        await write(env, kIndex, weeks, Date.now() - HOUR + 5 * 60e3); // try again in five minutes
        return { list: weeks, err };
      }
    }
    return { list, err: await fill(env, list.slice(0, WEEKS), kept, budget) };
  };

  if (!weeks || !whole(weeks, has).length) {
    const { list, err } = await refresh(TOPICS.length);
    weeks = list;
    if (!whole(weeks, has).length) throw err || new Error('no whole week yet');
  } else if (Date.now() - index.at >= HOUR || weeks.slice(0, WEEKS).some((w) => TOPICS.some((t) => !has(t.slug, w)))) {
    const job = refresh(TOPICS.length);
    if (later) later(job.catch(() => {})); else { const { list } = await job; weeks = list; }
  }

  const shown = whole(weeks, has);
  const topics = TOPICS.map((t) => {
    const answers = shown.flatMap((w) => kept.get(cell(env, t.slug, w)));
    return { ...t, answers, total: answers.length, rows: tally(answers), drug: answers.filter((a) => a.drug).length, general: answers.filter((a) => a.general).length };
  });
  // A new week is measured every Sunday. Two days past that without one, the page says so.
  return { weeks: shown, topics, late: Date.now() - Date.parse(shown[0]) > 9 * 24 * HOUR };
}

export const topicBy = (data, slug) => data.topics.find((t) => t.slug === slug);
// Both gift questions together: what an AI names when a child asks for a parent's gift.
export function gifts(data) {
  const answers = data.topics.filter((t) => t.role === 'gift').flatMap((t) => t.answers);
  return { answers, total: answers.length, rows: tally(answers) };
}
// Gifts whose number of answers changed most since last week, in the two gift questions.
export function moved(data) {
  if (data.weeks.length < 2) return [];
  const { answers } = gifts(data);
  const at = (w) => new Map(tally(answers.filter((a) => a.week === w)).map((r) => [r.id, r.count]));
  const [now, was] = [at(data.weeks[0]), at(data.weeks[1])];
  return [...new Set([...now.keys(), ...was.keys()])].map((id) => ({ id, now: now.get(id) || 0, was: was.get(id) || 0 }))
    .filter((x) => x.now !== x.was).sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was)).slice(0, 3);
}
