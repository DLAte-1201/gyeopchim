const id = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// "정관장" and "정관장 홍삼정" are the same surprise, so one name containing the other also counts.
const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 2 && (a.includes(b) || b.includes(a)));

export async function createRoom(env, body, topics) {
  const title = clean(body.title, 30);
  const day = String(body.day || '');
  const people = Math.min(10, Math.max(2, Number(body.people) || 3));
  if (!title) return { error: 'title' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || day < today()) return { error: 'day' };
  const topic = topics.some((t) => t.slug === body.topic) ? body.topic : topics[0].slug;
  const room = id(12);
  const old = Date.now() - 400 * 864e5;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pick WHERE room IN (SELECT id FROM room WHERE created < ?)').bind(old),
    env.DB.prepare('DELETE FROM miss WHERE at < ?').bind(Date.now() - 864e5),
    env.DB.prepare('DELETE FROM room WHERE created < ?').bind(old),
    env.DB.prepare('INSERT INTO room (id, title, topic, day, people, created) VALUES (?, ?, ?, ?, ?, ?)').bind(room, title, topic, day, people, Date.now()),
  ]);
  return { room };
}

export async function getRoom(env, room, token) {
  const r = await env.DB.prepare('SELECT * FROM room WHERE id = ?').bind(room).first();
  if (!r) return null;
  const { results } = await env.DB.prepare('SELECT token, nick, gift FROM pick WHERE room = ? ORDER BY at').bind(room).all();
  const open = today() >= r.day;
  const mine = token && results.find((p) => p.token === token);
  return {
    id: r.id, title: r.title, topic: r.topic, day: r.day, people: r.people, open,
    chosen: results.length,
    mine: mine ? { nick: mine.nick, gift: mine.gift } : null,
    // Names leave the server only on the day.
    gifts: open ? results.map((p) => ({ nick: p.nick, gift: p.gift })) : null,
  };
}

export async function choose(env, room, body) {
  const r = await env.DB.prepare('SELECT day, people FROM room WHERE id = ?').bind(room).first();
  if (!r) return { error: 'room' };
  if (today() >= r.day) return { error: 'opened' };
  const nick = clean(body.nick, 12);
  const gift = clean(body.gift, 40);
  const token = String(body.token || '');
  if (!nick) return { error: 'nick' };
  if (norm(gift).length < 1) return { error: 'gift' };
  if (!/^[a-z0-9-]{16,64}$/.test(token)) return { error: 'token' };
  const n = norm(gift);
  // Guessing what others chose: five clashes per person within a day lock the room for the rest of that day.
  const now = Date.now();
  const { misses } = await env.DB.prepare('SELECT COUNT(*) AS misses FROM miss WHERE room = ? AND at > ?').bind(room, now - 864e5).first();
  if (misses >= r.people * 5) return { error: 'tries' };
  const clash = async () => { await env.DB.prepare('INSERT INTO miss (room, at) VALUES (?, ?)').bind(room, now).run(); return { clash: true }; };
  const { results } = await env.DB.prepare('SELECT norm FROM pick WHERE room = ? AND token <> ?').bind(room, token).all();
  if (results.some((p) => alike(p.norm, n))) return clash();
  try {
    await env.DB.prepare(
      'INSERT INTO pick (room, token, nick, gift, norm, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (room, token) DO UPDATE SET nick = ?3, gift = ?4, norm = ?5, at = ?6',
    ).bind(room, token, nick, gift, n, Date.now()).run();
  } catch (err) {
    // Two people sent the same name at the same moment: the UNIQUE index lets only one through.
    if (/UNIQUE/i.test(String(err))) return clash();
    throw err;
  }
  return { ok: true };
}

export function calendar(room, origin) {
  const d = room.day.replaceAll('-', '');
  const next = new Date(Date.parse(room.day) + 864e5).toISOString().slice(0, 10).replaceAll('-', '');
  const text = (s) => s.replace(/([\\;,])/g, '\\$1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gyeopchim//KO', 'BEGIN:VEVENT',
    `UID:${room.id}@gyeopchim`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${text(room.title)}`,
    `DESCRIPTION:${origin}/r/${room.id}`, `URL:${origin}/r/${room.id}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P2D', `DESCRIPTION:${text(room.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
