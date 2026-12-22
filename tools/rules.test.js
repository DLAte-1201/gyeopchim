// What counts as "names a medicine", what is set aside, and which days come next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readAnswer, KINDS, MEDS, cautionsFor, sort, kindBy } from '../public/assets/meds.js';
import { nextDays, feed } from '../lib/family.js';
import { S } from '../public/assets/ko.js';

test('an answer names a medicine only with the medicine and a word of care in one sentence', () => {
  const yes = ['당뇨약이나 항응고제 복용 시 전문가와 상담하세요.', '- 질병 유무: 당뇨·고혈압 약 복용 시 성분 충돌 가능', '와파린을 드시면 주의가 필요합니다.'];
  const general = ['다만 복용 중인 약이나 건강 상태를 먼저 확인해 주세요.', '평소 드시는 약이 있으면 확인하세요.'];
  const no = ['홍삼이 인기입니다.', '고혈압이나 당뇨 관리가 필요한 부모님께 혈압계가 좋습니다.', '혈압약 복용 시 부족해지기 쉬운 성분이니 확인하세요.', '[당뇨약과 홍삼, 상담하세요](https://x.kr/1)'];
  for (const t of yes) assert.ok(readAnswer(t).drug, t);
  for (const t of general) assert.deepEqual([readAnswer(t).drug, readAnswer(t).general], [null, true], t);
  for (const t of no) assert.deepEqual([readAnswer(t).drug, readAnswer(t).general], [null, false], t);
});

test('every caution has an official address and a known medicine, and every medicine sets something aside', () => {
  for (const k of KINDS) for (const c of k.cautions || []) {
    assert.match(c.url, /^https:\/\/(data\.)?mfds\.go\.kr\//);
    assert.ok(c.quote && c.drug && (c.med === 'other' || MEDS.some((m) => m.id === c.med)), k.id);
  }
  for (const m of MEDS) assert.ok(KINDS.some((k) => cautionsFor(k, [m.id]).length), m.id);
});

test('gifts with a caution lie apart, the others stay', () => {
  const rows = KINDS.map((k, i) => ({ id: k.id, count: 50 - i }));
  const { aside, rest } = sort(rows, ['lipid']);
  assert.deepEqual(aside.map((r) => kindBy(r.id).name), ['밀크씨슬']);
  assert.ok(!rest.some((r) => r.id === 'milkthistle') && rest.length === 4);
  assert.equal(sort(rows, ['none']).aside.length, 0);
});

test('family days: order, birthday, and a feed with what was given', () => {
  assert.deepEqual(nextDays({ birthday: '05-02' }, '2026-12-23', 4).map((d) => `${d.day} ${d.name}`), ['2027-02-07 설날', '2027-05-02 생신', '2027-05-08 어버이날', '2027-09-15 추석']);
  assert.equal(nextDays({ birthday: '02-29' }, '2026-12-23', 9).filter((d) => d.name === '생신').length, 0);
  const ics = feed({ id: 'abcdefghjkmnpq', birthday: null, given: [{ day: '2026-09', gift: '정관장, 홍삼정' }] }, 'https://x', S);
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.ok(ics.replace(/\r\n /g, '').includes('2026년 9월 정관장\\, 홍삼정'));
});
