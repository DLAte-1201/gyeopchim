// Shared by the server (first HTML) and the browser (after a control changes).

// "정관장 (KGC인삼공사 브랜드)" is shown as "정관장"; the full name stays on GenRank.
export const short = (name) => name.replace(/\s*\([^()]*\)\s*$/, '').trim() || name;
// One brand, two spellings in the answers. Checked by hand against the names in the measured weeks.
const SPELLINGS = [['godiva', '고디바'], ['osulloc', '오설록'], ['lego building system', '레고'], ['lego', '레고'], ['hermès', '에르메스'], ['stone henge', '스톤헨지'],
  ['hanyul', '한율'], ['송월타월', '송월타올'], ['로시땅', '록시땅'], ['파카', '파커'], ['티파니앤코', '티파니'], ['ilkwang lighting', '일광전구'], ['chanel', '샤넬']];
const key = (name) => {
  const k = short(name).normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const s = SPELLINGS.find(([from]) => k === from || k.startsWith(`${from} `));
  return s ? s[1] + k.slice(s[0].length) : k;
};
export const shown = (name) => (SPELLINGS.some(([from]) => from === short(name).normalize('NFC').toLowerCase()) ? key(name) : short(name));
// "정관장" and "정관장 에브리타임" are one gift: the shorter name opens the longer one, word for word.
const opens = (a, b) => a === b || b.startsWith(`${a} `);
export const countsAs = (head, name) => opens(key(head), key(name));
export const sameGift = (x, y) => { const a = key(x), b = key(y); return opens(a, b) || opens(b, a); };

// Adds to every answer: said = the name the AI gave first, first = the gift it counts as.
export function group(answers) {
  const heads = [...new Map(answers.filter((a) => a.names[0]).map((a) => [a.names[0].slug, a.names[0]])).values()]
    .sort((x, y) => key(x.name).length - key(y.name).length || (x.slug < y.slug ? -1 : 1));
  return answers.map((a) => {
    const said = a.names[0] || null;
    const root = said && heads.find((h) => opens(key(h.name), key(said.name)));
    return { ...a, said, first: root && { slug: root.slug, name: shown(root.name) } };
  });
}

// Returns the number of answers that begin with each gift, with the exact names behind the number.
export function firstNames(answers) {
  const by = new Map();
  let total = 0;
  for (const a of answers) {
    if (!a.first) continue;
    total++;
    const row = by.get(a.first.slug) || { ...a.first, count: 0, variants: [] };
    row.count++;
    const said = a.said || a.first;
    const v = row.variants.find((x) => x.slug === said.slug);
    if (v) v.count++; else row.variants.push({ ...said, count: 1 });
    by.set(a.first.slug, row);
  }
  for (const r of by.values()) r.variants.sort((x, y) => y.count - x.count);
  return { total, rows: [...by.values()].sort((x, y) => y.count - x.count || x.name.localeCompare(y.name, 'ko')) };
}

// Each of n people receives one of the measured answers at random and buys its first name.
// P(nobody matches) = n! * e_n(p), with e_n the elementary symmetric polynomial of the shares.
export function clashChance(rows, total, n) {
  if (!total || n < 2) return 0;
  const e = new Array(n + 1).fill(0);
  e[0] = 1;
  for (const r of rows) for (let k = n; k >= 1; k--) e[k] += e[k - 1] * (r.count / total);
  let none = e[n];
  for (let k = 2; k <= n; k++) none *= k;
  return Math.min(1, Math.max(0, 1 - none));
}

// 100 and 0 are printed only when they are exact.
export function percent(p) {
  if (p >= 1 - 1e-9) return '100';
  if (p <= 1e-9) return '0';
  return String(Math.min(99, Math.max(1, Math.round(p * 100))));
}

export function gather(answers, n, rnd = Math.random) {
  const pool = answers.filter((a) => a.first);
  return Array.from({ length: n }, () => pool[Math.floor(rnd() * pool.length)]);
}

const CLOTHS = 10;
// Stable cloth per gift in a list: the most common first name always takes cloth 0. Past ten, plain.
export function clothOf(rows, slug) {
  const i = rows.findIndex((r) => r.slug === slug);
  return i < 0 || i >= CLOTHS ? 5 : i;
}
// On one table two different gifts never share a cloth: up to ten people, ten cloths.
export function clothsFor(rows, slugs) {
  const out = new Map();
  const free = new Set(Array.from({ length: CLOTHS }, (_, i) => i));
  const order = [...new Set(slugs)].sort((a, b) => rows.findIndex((r) => r.slug === a) - rows.findIndex((r) => r.slug === b));
  for (const slug of order) {
    const want = rows.findIndex((r) => r.slug === slug) % CLOTHS;
    const c = free.has(want) ? want : [...free][0];
    free.delete(c);
    out.set(slug, c);
  }
  return out;
}
