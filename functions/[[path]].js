import { S } from '../public/assets/ko.js';
import { isLive } from '../lib/genrank.js';
import { getIndex, getTopic, getGift, chances } from '../lib/data.js';
import { createRoom, getRoom, choose, calendar, today } from '../lib/rooms.js';
import { link } from '../lib/genrank.js';
import { layout, topicBody, giftBody, roomBody, messageBody, esc } from '../lib/page.js';
import { firstNames, clashChance, percent } from '../public/assets/math.js';

const html = (body, status = 200, headers = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers },
});
const reply = (v, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const decode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
const people = (v) => Math.min(10, Math.max(2, Math.round(Number(v)) || 3));

export async function onRequest({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const origin = url.origin;
  const path = url.pathname.replace(/(.)\/$/, '$1');
  const live = isLive(env);
  const page = (p, status, headers) => html(layout({ origin, live, path, ...p }), status, headers);
  const lost = () => page({ title: `${S.state.lostH} | ${S.brand}`, desc: S.state.lost, body: messageBody(S.state.lostH, S.state.lost, '/', S.state.back) }, 404);

  try {
    let m;
    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      if (path === '/api/rooms') {
        const r = await createRoom(env, body, (await getIndex(env, waitUntil)).topics);
        return reply(r, r.error ? 400 : 201);
      }
      m = path.match(/^\/api\/rooms\/([a-z0-9]{12})\/(pick|me)$/);
      if (m && m[2] === 'pick') {
        const r = await choose(env, m[1], body);
        return reply(r, r.error ? 400 : 200);
      }
      if (m) {
        const r = await getRoom(env, m[1], String(body.token || ''));
        return r ? reply({ mine: r.mine, chosen: r.chosen, people: r.people }) : reply({ error: 'room' }, 404);
      }
      return reply({ error: 'path' }, 404);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply({ error: 'method' }, 405);

    if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);

    m = path.match(/^\/r\/([a-z0-9]{12})(\.ics)?$/);
    if (m) {
      const room = await getRoom(env, m[1]);
      if (!room) return lost();
      if (m[2]) return new Response(calendar(room, origin), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="gift.ics"' } });
      // A room works even when GenRank does not answer; only the hint list is missing then.
      const topic = await getIndex(env, waitUntil).then((i) => getTopic(env, i, room.topic, waitUntil)).catch(() => null);
      const { total, rows } = topic ? firstNames(topic.answers) : { total: 0, rows: [] };
      const left = Math.round((Date.parse(room.day) - Date.parse(today())) / 864e5);
      return page({ title: S.room.title(room.title), desc: S.room.desc, image: 'share-room.png', body: roomBody(room, topic, left),
        state: { kind: 'room', id: room.id, title: room.title, people: room.people, total, rows } });
    }

    const index = await getIndex(env, waitUntil);
    const week = index.weeks[0];

    if (path === '/sitemap.xml') {
      const { gifts } = await chances(env, index);
      const urls = ['/', ...index.topics.map((t) => `/g/${encodeURIComponent(t.slug)}`), ...gifts.map((g) => `/i/${encodeURIComponent(g)}`)];
      return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(origin + u)}</loc><lastmod>${week}</lastmod></url>`).join('')}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    }

    // Plain text for AI search: the same numbers, with week and source.
    if (path === '/llms.txt') {
      const { topics } = await chances(env, index);
      const lines = topics.filter((t) => t.p !== null).sort((a, b) => b.chance - a.chance).map((t) => `- [${t.text}](${origin}/g/${encodeURIComponent(t.slug)}): ${S.quote.a(t, 3, t.p, t.total, t.top)} ${link.question(t.slug)}`);
      return new Response(`# ${S.brand}\n\n> ${S.home.desc}\n\n${S.state.llms}\n\n## ${S.others.h}\n\n${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    if (path === '/' && url.searchParams.has('topic')) {
      return Response.redirect(`${origin}/g/${encodeURIComponent(url.searchParams.get('topic'))}?n=${people(url.searchParams.get('n'))}`, 302);
    }

    m = path.match(/^\/g\/(.+)$/);
    if (path === '/' || m) {
      const topic = await getTopic(env, index, m ? decode(m[1]) : index.topics[0].slug, waitUntil);
      if (!topic) return lost();
      const all = await chances(env, index);
      // Warm one unread question per visit, so the list fills without a burst of calls.
      const cold = all.topics.find((t) => t.cold && t.slug !== topic.slug);
      if (cold) waitUntil(getTopic(env, index, cold.slug).catch(() => {}));
      const n = people(url.searchParams.get('n'));
      const { total, rows } = firstNames(topic.answers);
      const p = percent(clashChance(rows, total, n));
      return page({
        title: m ? S.topic.title(topic.text, n, p) : S.home.title,
        desc: m ? S.topic.desc(topic.text, n, p, total, topic.weeks[0]) : S.home.desc,
        late: index.late, week: topic.weeks[0] || week,
        body: topicBody({ topic, index, n, others: all.topics, take: url.searchParams.get('take')?.slice(0, 40), home: !m }),
        state: { kind: 'topic', slug: topic.slug, week: topic.weeks[0], n, total, rows, answers: topic.answers.filter((a) => a.first).map(({ ai, week: w, first, said }) => ({ ai, week: w, first, said })) },
        data: { '@context': 'https://schema.org', '@graph': [
          { '@type': 'WebApplication', name: S.brand, url: `${origin}/`, description: S.home.desc, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: 'ko', isBasedOn: 'https://www.genrank.com/ko-kr', offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' } },
          ...(total ? [{ '@type': 'FAQPage', url: origin + path, inLanguage: 'ko', dateModified: topic.weeks[0], citation: link.question(topic.slug), mainEntity: [
            { '@type': 'Question', name: S.quote.q(topic.text, 3), acceptedAnswer: { '@type': 'Answer', text: S.quote.a(topic, 3, percent(clashChance(rows, total, 3)), total, rows[0]) } }] }] : []),
        ] },
      });
    }

    m = path.match(/^\/i\/(.+)$/);
    if (m) {
      const gift = await getGift(env, index, decode(m[1]));
      if (!gift) return lost();
      const s = gift.seen[0];
      return page({ title: S.gift.title(gift.name), desc: S.gift.desc(gift.name, s.count, s.total, s.week), image: 'share-gift.png', late: index.late, week, body: giftBody(gift) });
    }
    return lost();
  } catch (err) {
    console.error(err.code || err.name, err.status || '', path);
    if (request.method === 'POST') return reply({ error: 'server' }, 503);
    const wait = Math.min(3600, err.retryAfter || 60);
    return page({ title: `${S.state.failH} | ${S.brand}`, desc: S.home.desc, body: messageBody(S.state.failH, S.state.fail(wait), path, S.state.retry) }, 503, { 'Retry-After': String(wait) });
  }
}
