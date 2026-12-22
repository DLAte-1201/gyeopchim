import test from 'node:test';
import assert from 'node:assert/strict';
import { clashChance, percent, firstNames, gather } from '../public/assets/math.js';
import { norm } from '../lib/rooms.js';

const rows = (...c) => c.map((count, i) => ({ slug: String(i), name: String(i), count }));

test('one shared first name always matches', () => assert.equal(percent(clashChance(rows(24), 24, 3)), '100'));
test('birthday problem: 23 people, 365 days', () => assert.ok(Math.abs(clashChance(rows(...Array(365).fill(1)), 365, 23) - 0.5073) < 1e-4));
test('more people than names is certain', () => assert.equal(clashChance(rows(1, 1), 2, 3), 1));
test('formula agrees with simulation', () => {
  const answers = rows(12, 6, 3, 3).flatMap((r) => Array(r.count).fill({ first: r }));
  const { rows: r, total } = firstNames(answers);
  let hit = 0;
  for (let i = 0; i < 60000; i++) if (new Set(gather(answers, 3).map((a) => a.first.slug)).size < 3) hit++;
  assert.ok(Math.abs(hit / 60000 - clashChance(r, total, 3)) < 0.01);
});
test('almost certain is not printed as 100', () => assert.equal(percent(0.9996), '99'));
test('names are compared without spaces and marks', () => assert.equal(norm(' 가상 홍삼! '), '가상홍삼'));
