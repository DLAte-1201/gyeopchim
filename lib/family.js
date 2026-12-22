// The family's page: a parent's medicines, what was given before, and the family days. No names, no phone numbers, no login.
import { MEDS, kindsIn } from '../public/assets/meds.js';

const id = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const KEEP = 800 * 864e5; // two family years without a visit, then the page is removed

const ANSWERS = [...MEDS.map((m) => m.id), 'none', 'unsure'];
const medList = (v) => (Array.isArray(v) ? [...new Set(v.map(String))].filter((x) => ANSWERS.includes(x)) : []);

export async function createFamily(env, body) {
  const meds = medList(body.meds);
  const f = { id: id(14), ask: id(14) };
  await env.DB.batch([
    env.DB.prepare('DELETE FROM given WHERE family IN (SELECT id FROM family WHERE touched < ?)').bind(Date.now() - KEEP),
    env.DB.prepare('DELETE FROM family WHERE touched < ?').bind(Date.now() - KEEP),
    env.DB.prepare('INSERT INTO family (id, ask, label, meds, birthday, touched) VALUES (?, ?, ?, ?, ?, ?)').bind(f.id, f.ask, '', meds.length ? meds.join() : null, null, Date.now()),
  ]);
  return f;
}

export async function getFamily(env, key) {
  const f = await env.DB.prepare('SELECT * FROM family WHERE id = ?').bind(key).first();
  if (!f) return null;
  const { results } = await env.DB.prepare('SELECT n, day, gift FROM given WHERE family = ? ORDER BY day DESC, n DESC').bind(key).all();
  return { id: f.id, ask: f.ask, label: f.label, birthday: f.birthday, meds: f.meds === null ? null : f.meds.split(','), given: results.map((g) => ({ ...g, kinds: kindsIn(g.gift) })) };
}

export async function changeFamily(env, key, act, body) {
  const f = await env.DB.prepare('SELECT id FROM family WHERE id = ?').bind(key).first();
  if (!f) return { error: 'family' };
  const run = (sql, ...v) => env.DB.prepare(sql).bind(...v).run();
  await run('UPDATE family SET touched = ? WHERE id = ?', Date.now(), key);
  if (act === 'given') {
    const gift = clean(body.gift, 40);
    const day = String(body.day || '');
    if (!gift) return { error: 'gift' };
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(day) || day > today().slice(0, 7)) return { error: 'day' };
    const { c } = await env.DB.prepare('SELECT COUNT(*) AS c FROM given WHERE family = ?').bind(key).first();
    if (c >= 200) return { error: 'full' };
    await run('INSERT INTO given (family, day, gift) VALUES (?, ?, ?)', key, day, gift);
  } else if (act === 'ungive') await run('DELETE FROM given WHERE family = ? AND n = ?', key, Number(body.n) || 0);
  else if (act === 'set') {
    if ('label' in body) await run('UPDATE family SET label = ? WHERE id = ?', clean(body.label, 12), key);
    if ('birthday' in body) {
      const b = String(body.birthday || '');
      if (b && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(b)) return { error: 'birthday' };
      await run('UPDATE family SET birthday = ? WHERE id = ?', b || null, key);
    }
    if ('meds' in body) await run('UPDATE family SET meds = ? WHERE id = ?', medList(body.meds).join() || null, key);
  } else if (act === 'delete') {
    await env.DB.batch([env.DB.prepare('DELETE FROM given WHERE family = ?').bind(key), env.DB.prepare('DELETE FROM family WHERE id = ?').bind(key)]);
  } else return { error: 'path' };
  return { ok: true };
}

// The parent's address can only write the medicines. It cannot read anything, so it never shows that a gift is planned.
export const askExists = (env, ask) => env.DB.prepare('SELECT 1 AS x FROM family WHERE ask = ?').bind(ask).first();
export async function answerAsk(env, ask, body) {
  const meds = medList(body.meds);
  if (!meds.length) return { error: 'meds' };
  const r = await env.DB.prepare('UPDATE family SET meds = ?, touched = ? WHERE ask = ?').bind(meds.join(), Date.now(), ask).run();
  return r.meta.changes ? { ok: true } : { error: 'family' };
}

// Lunar days fixed by the Korean calendar, 2027 to 2031.
const DAYS = [
  ...['2027-02-07', '2028-01-27', '2029-02-13', '2030-02-03', '2031-01-23'].map((day) => ({ day, name: '설날' })),
  ...['2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12', '2031-10-01'].map((day) => ({ day, name: '추석' })),
  ...[2027, 2028, 2029, 2030, 2031].map((y) => ({ day: `${y}-05-08`, name: '어버이날' })),
];
export function nextDays(family, from = today(), n = 4) {
  const y = Number(from.slice(0, 4));
  const own = family?.birthday ? [y, y + 1].map((x) => ({ day: `${x}-${family.birthday}`, name: '생신' })).filter((d) => new Date(`${d.day}T00:00Z`).toISOString().slice(0, 10) === d.day) : [];
  return [...DAYS, ...own].filter((d) => d.day >= from).sort((a, b) => (a.day < b.day ? -1 : 1)).slice(0, n);
}

// A feed, not a file: the calendar app reads this address again by itself, so gifts added later show up in it.
export function feed(family, origin, S) {
  const text = (s) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const fold = (s) => { const out = []; let line = ''; for (const c of s) { if (new TextEncoder().encode(line + c).length > 73) { out.push(line); line = ' '; } line += c; } return [...out, line].join('\r\n'); };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const url = `${origin}/f/${family.id}`;
  const events = nextDays(family, today(), 8).flatMap((d) => {
    const next = new Date(Date.parse(d.day) + 864e5).toISOString().slice(0, 10);
    return ['BEGIN:VEVENT', `UID:${d.day}-${d.name}-${family.id.slice(0, 6)}@gyeopchim`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d.day.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${next.replaceAll('-', '')}`,
      `SUMMARY:${text(S.feed.title(d.name))}`, `DESCRIPTION:${text(S.feed.text(family.given.slice(0, 3), url))}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P10D', `DESCRIPTION:${text(S.feed.title(d.name))}`, 'END:VALARM', 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gyeopchim//KO', `X-WR-CALNAME:${S.feed.name}`, 'REFRESH-INTERVAL;VALUE=DURATION:P1D', 'X-PUBLISHED-TTL:P1D', ...events, 'END:VCALENDAR'].map(fold).join('\r\n');
}
