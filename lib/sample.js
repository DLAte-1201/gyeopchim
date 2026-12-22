// Invented answers in the documented response shape of GenRank.com API v2 (docs 2.13.1).
// Used only without a key. Every name starts with "가상" and every page shows a sample label.
const WEEKS = ['2026-12-20', '2026-12-13', '2026-12-06', '2026-11-29'];
const MODELS = ['ChatGPT', '네이버 AI 브리핑', 'Claude', 'Gemini', '구글 AI 개요', '네이버 AI탭'];
const QUESTIONS = [
  { slug: 'products-best-general-2', text: '부모님 선물로 인기 있는 브랜드 추천해 줘', key: 'products',
    names: ['가상홍삼', '가상안마기', '가상화장품', '가상등산복', '가상찻잔'], skew: 4 },
  { slug: 'sample-gift-wine', text: '부모님 선물용 와인 추천해 줘', key: 'sample-wine',
    names: ['가상와인 솔', '가상와인 달', '가상와인 숲', '가상와인 돌', '가상와인 별', '가상와인 들'], skew: 1 },
  { slug: 'sample-gift-chocolate', text: '선물용으로 가장 좋은 초콜릿은?', key: 'sample-chocolate',
    names: ['가상초콜릿 하나', '가상초콜릿 둘', '가상초콜릿 셋', '가상초콜릿 넷'], skew: 2 },
  { slug: 'sample-gift-plant', text: '개업 선물로 좋은 식물 추천해 줘', key: 'sample-plant',
    names: ['가상나무 큰잎', '가상나무 잔잎', '가상난초', '가상선인장', '가상고무나무'], skew: 1 },
];
const meta = { sample: true, methodology_version: 'sample' };
const entity = (name) => ({ id: name, slug: name.replace(/\s+/g, '-'), name });

function answer(q, w, m) {
  const seed = w * 6 + m;
  const start = seed % (q.skew + 2) < q.skew ? 0 : 1 + (seed % (q.names.length - 2));
  const order = [q.names[start], ...q.names.filter((_, i) => i !== start)].slice(0, 2 + (seed % 3));
  const last = q.names.at(-1);
  if (seed % 8 === 3 && !order.includes(last)) order.push(last);
  return {
    model_id: `sample/${m}`, measured_at: `${WEEKS[w]}T03:00:00.000Z`, week_start: WEEKS[w], status: 'ok',
    response_text: '', citations: [],
    entities: order.map((n, i) => ({ ...entity(n), rank: i + 1, role: 'answer' })),
  };
}

export function sampleGet(path, query) {
  if (path === '/runs') {
    return { meta, runs: WEEKS.map((week_start) => ({ id: week_start, week_start, scope: 'national', language: 'ko', status: 'completed' })) };
  }
  if (path === '/categories') {
    return { meta, total: QUESTIONS.length, categories: QUESTIONS.map((q) => ({ key: q.key, name_ko: q.key, level: 1, questions: 1 })) };
  }
  let m = path.match(/^\/categories\/([^/]+)\/questions$/);
  if (m) {
    const questions = QUESTIONS.filter((q) => q.key === m[1]).map((q) => ({ id: q.slug, slug: q.slug, text: q.text, status: 'active' }));
    return { meta, category: { key: m[1] }, questions, total: questions.length };
  }
  m = path.match(/^\/questions\/([^/]+)\/results$/);
  const q = m && QUESTIONS.find((x) => x.slug === m[1]);
  const w = WEEKS.indexOf(query.get('week') || WEEKS[0]);
  if (!q || w < 0) throw Object.assign(new Error('NOT_FOUND'), { status: 404, code: 'NOT_FOUND' });
  return {
    meta, question: { slug: q.slug, text: q.text, status: 'active', categories: [q.key] }, week_start: WEEKS[w],
    models: MODELS.map((name, i) => ({ model_id: `sample/${i}`, name, provider: 'sample', weight: 0, collection: 'api' })),
    responses: MODELS.map((_, i) => answer(q, w, i)),
  };
}
