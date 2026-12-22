// Shared by server and browser: which gifts an AI answer names, whether it names a medicine, and what the ministry says.

// Four medicines many parents take every day. "안 드심" and "모름" are answers too, but nothing is set aside for them.
export const MEDS = [
  { id: 'diabetes', name: '당뇨약', path: '당뇨약' },
  { id: 'pressure', name: '혈압약', path: '혈압약' },
  { id: 'blood', name: '피 묽게 하는 약', hint: '아스피린, 와파린', path: '항응고제' },
  { id: 'lipid', name: '콜레스테롤약', path: '콜레스테롤약' },
];

// Ministry of Food and Drug Safety. LIST = "의약품 병용 섭취정보", one page per ingredient. CARD = label cautions in a ministry card news.
const LIST = (n) => `https://data.mfds.go.kr/hid/opeab01/drugUsjntIntkAttnMttrDtl.do?drugInfoSn=${String(n).padStart(10, '0')}`;
const CARD = 'https://mfds.go.kr/brd/m_768/view.do?seq=3693';
export const LIST_HOME = 'https://data.mfds.go.kr/hid/opeaa01/drugUsjntIntkAttnMttrLst.do';
export const SOURCES_READ = '2026-12-23';

// Every quote is copied letter for letter. `drug` is the medicine as the ministry writes it.
export const KINDS = [
  { id: 'ginseng', name: '홍삼', cloth: 0, find: /홍삼|정관장|인삼|흑삼/, on: LIST(1), cautions: [
    { med: 'diabetes', drug: '당뇨치료제', quote: '당뇨치료제 및 혈액 항응고제 복용 시 섭취에 주의', url: CARD },
    { med: 'blood', drug: '혈액 항응고제', quote: '당뇨치료제 및 혈액 항응고제 복용 시 섭취에 주의', url: CARD },
    { med: 'pressure', drug: '혈압강하제(니페디핀)', quote: '혈압을 낮추는 니페디핀의 효과를 증가시킬 가능성이 있어요!', url: LIST(1), as: '인삼' }] },
  { id: 'massager', name: '안마기', cloth: 6, find: /안마|마사지/ },
  { id: 'omega3', name: '오메가3', cloth: 2, find: /오메가\s*-?\s*3|EPA/i, on: LIST(4), cautions: [
    { med: 'blood', drug: '항응고제', quote: '출혈의 위험을 증가시킬 수 있어요!', url: LIST(4) },
    { med: 'diabetes', drug: '당뇨병 약물', quote: '당뇨병 치료제 효과를 감소시킬 수 있어요!', url: LIST(4) },
    { med: 'pressure', drug: '혈압강하제', quote: '의약품(항응고제, 항혈소판제, 혈압강하제 등) 복용 시 전문가와 상담할 것', url: CARD }] },
  { id: 'vitamin', name: '비타민', cloth: 7, find: /비타민/ },
  { id: 'lutein', name: '루테인', cloth: 3, find: /루테인/ },
  { id: 'cosmetics', name: '화장품', cloth: 4, find: /화장품|설화수|크림/ },
  { id: 'monitor', name: '혈압계', cloth: 1, find: /혈압계/ },
  { id: 'probiotics', name: '유산균', cloth: 5, find: /유산균|프로바이오틱스/, on: LIST(2), cautions: [
    { med: 'other', drug: '항생제', quote: '항생제와 함께 섭취 시 효과를 감소시킬 수 있어요! 섭취간격을 2시간 이상 두어야 해요!', url: LIST(2) },
    { med: 'other', drug: '면역억제제', quote: '면역억제제의 효과를 방해할 수 있어요!', url: LIST(2) }] },
  { id: 'glucosamine', name: '글루코사민', cloth: 8, find: /글루코사민/, on: LIST(15), cautions: [
    { med: 'blood', drug: '항응고제', quote: '글루코사민을 단독으로 섭취하거나 콘드로이틴과 함께 섭취하면 항응고제의 효과를 줄여 출혈의 위험을 증가시킬 수 있어요!', url: LIST(15) }] },
  { id: 'q10', name: '코엔자임Q10', cloth: 9, find: /코엔자임|코큐텐/, on: LIST(21), cautions: [
    { med: 'pressure', drug: '항고혈압제제(라미프릴, 클로로티아지드, 클로르탈리돈, 히드로클로로티아지드)', quote: '혈압이 급격하게 떨어질 수 있어 주의가 필요해요!', url: LIST(21) },
    { med: 'blood', drug: '항응고제', quote: '항응고제 효과가 감소할 수 있어요!', url: LIST(21) }] },
  { id: 'milkthistle', name: '밀크씨슬', cloth: 10, find: /밀크\s*씨슬|밀크시슬/, on: LIST(5), cautions: [
    { med: 'lipid', drug: '콜레스테롤 합성억제제', quote: '콜레스테롤 저하효과와 약물 부작용을 증가시킬 수 있어요!', url: LIST(5) },
    { med: 'diabetes', drug: '당뇨병 약물', quote: '저혈당 발생 위험이 높아질 수 있어요!', url: LIST(5) }] },
  { id: 'ginkgo', name: '은행잎 추출물', cloth: 11, find: /은행잎|징코/, on: LIST(22), cautions: [
    { med: 'blood', drug: '항응고제, 항혈소판제, 소염진통제', quote: '출혈의 위험을 증가시킬 수 있어요!', url: LIST(22) },
    { med: 'diabetes', drug: '당뇨병 약물', quote: '약물의 효과에 영향을 줄 수 있어요!', url: LIST(22) },
    { med: 'pressure', drug: '혈관확장제(니페디핀)', quote: '약물의 효과 또는 부작용을 증가시킬 수 있어요!', url: LIST(22) }] },
];
// Where one button covers several medicines, the page says which ones the ministry names.
export const NOTES = {
  pressure: { text: '혈압약은 성분에 따라 다릅니다. 식약처가 이름을 적은 성분은 니페디핀, 라미프릴, 클로로티아지드, 클로르탈리돈, 히드로클로로티아지드입니다. 약 봉투에서 성분을 확인하세요.', url: LIST(21) },
  blood: { text: '식약처 인삼 항목은 “항응고제, 항혈소판제 또는 소염진통제”의 성분으로 와파린과 함께 아스피린, 클로피도그렐을 적었습니다. 위 문장 가운데 항응고제만 적은 것은 아스피린에도 맞는지 약사에게 확인하세요.', url: LIST(1) },
};
export const kindBy = (v) => KINDS.find((k) => k.id === v || k.name === v);
export const medBy = (v) => MEDS.find((m) => m.id === v || m.path === v);
export const kindsIn = (text) => KINDS.filter((k) => k.find.test(text)).map((k) => k.id);
export const cautionsFor = (kind, meds) => (kind.cautions || []).filter((c) => meds.includes(c.med));

// An answer "names a medicine" when one sentence holds both a medicine or its illness-with-medicine, and a word of care.
// "복용 중인 약이 있으면 확인하세요" names none: it is counted apart, as a general word.
// "혈압약을 드시면 부족해지기 쉬운 성분" sells a supplement and warns of nothing, so 부족 is left out.
const DRUG = /당뇨약|당뇨(?:병)? ?치료제|혈당약|혈당강하|항응고|항혈소판|혈전용해|와파린|아스피린|혈압약|고혈압 ?약|(?:고혈압|당뇨|고지혈증)[^.\n]{0,24}약(?:을|물|이| )|면역억제|혈액 ?(?:응고|순환) ?(?:관련|억제) ?(?:약|제)|혈액 희석제|혈압강하/;
const CARE = /상담|상의|주의|확인|체크|충돌|상호작용|영향|방해|위험|출혈|피하|조심|안전|보여/;
const GENERAL = /복용 ?(?:중인|하는|하시는|하고 계신)? ?약|드시(?:는|고 있는) 약|약을 (?:복용|드시)|처방약|약물/;

export function readAnswer(raw) {
  const text = String(raw || '').replace(/\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, '').replace(/[*#|]+/g, ' ');
  const said = text.split(/(?<=[.!?])\s|\n/).find((s) => DRUG.test(s) && CARE.test(s) && !/부족/.test(s));
  const line = said ? said.replace(/^(?:\s|[-–•]|\d+[.)]\s|\(\))+/, '').replace(/\s+/g, ' ').trim() : null;
  return { kinds: kindsIn(text), drug: line && (line.length > 150 ? `${line.slice(0, 148)}…` : line), general: !said && GENERAL.test(text) };
}

// Gifts named in the answers, most often first.
export function tally(answers) {
  return KINDS.map((k) => ({ id: k.id, count: answers.filter((a) => a.kinds.includes(k.id)).length })).filter((r) => r.count).sort((a, b) => b.count - a.count);
}
// What lies on the table: first the gifts with a caution for these medicines, then the most named of the others.
export function sort(rows, meds) {
  const aside = rows.filter((r) => cautionsFor(kindBy(r.id), meds).length);
  return { aside, rest: rows.filter((r) => !aside.includes(r)).slice(0, aside.length ? 4 : 8) };
}
