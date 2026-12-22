// Invented answers in the documented response shape of GenRank.com API v2 (docs 2.13.1).
// Used only without a key. Every AI is called "가상 AI" and every page shows a sample label.
const WEEKS = ['2026-12-20', '2026-12-13', '2026-12-06', '2026-11-29'];
const MODELS = ['가상 AI 하나', '가상 AI 둘', '가상 AI 셋', '가상 AI 넷'];
const meta = { sample: true, methodology_version: 'sample' };
const GIFTS = ['홍삼', '안마기', '오메가3', '비타민', '루테인', '화장품', '혈압계', '코엔자임Q10', '밀크씨슬'];

function text(slug, seed) {
  const gift = slug.startsWith('products') || slug === 'health-best-general-4';
  const list = GIFTS.filter((_, i) => i === 0 || (seed + i * 3) % 4 < 2);
  const tail = !gift && seed % 2 === 0 ? '당뇨약이나 항응고제를 드시면 먼저 약사와 상담하세요.' : seed % 3 === 0 ? '복용 중인 약이 있으면 확인하세요.' : '';
  return `지어낸 답입니다. ${list.join(', ')}. ${tail}`;
}

export function sampleGet(path, query) {
  if (path === '/runs') return { meta, runs: WEEKS.map((week_start) => ({ id: week_start, week_start, scope: 'national', language: 'ko', status: 'completed' })) };
  const m = path.match(/^\/questions\/([^/]+)\/results$/);
  const w = WEEKS.indexOf(query.get('week') || WEEKS[0]);
  if (!m || w < 0) throw Object.assign(new Error('NOT_FOUND'), { status: 404, code: 'NOT_FOUND' });
  const slug = decodeURIComponent(m[1]);
  return {
    meta, question: { slug, text: slug, status: 'active' }, week_start: WEEKS[w],
    models: MODELS.map((name, i) => ({ model_id: `sample/${i}`, name, provider: 'sample' })),
    responses: MODELS.map((_, i) => ({ model_id: `sample/${i}`, week_start: WEEKS[w], status: 'ok', response_text: text(slug, w * 4 + i + slug.length), citations: [], entities: [] })),
  };
}
