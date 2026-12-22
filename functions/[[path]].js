// Every address of the site. Each GET is answered with complete HTML made on the server:
//   /            homeBody     the parent's medicine, and the AI gifts sorted by it
//   /m/{약}      homeBody     the same page with one medicine already chosen
//   /g/{질문}    topicBody    one GenRank question: what the AIs named, who named a medicine
//   /i/{선물}    kindBody     one gift: which medicines the ministry lists beside it
//   /f/{집}      familyBody   the family's own page (+ .ics calendar feed)
//   /a/{주소}    askBody      the page the parent answers on
import { S } from '../public/assets/ko.js';
import { isLive, link } from '../lib/genrank.js';
import { load, topicBy, gifts, moved, TOPICS } from '../lib/data.js';
import { createFamily, getFamily, changeFamily, answerAsk, askExists, feed, nextDays } from '../lib/family.js';
import { layout, homeBody, topicBody, kindBody, familyBody, askBody, messageBody, esc } from '../lib/page.js';
import { MEDS, KINDS, medBy, kindBy, cautionsFor } from '../public/assets/meds.js';

const html = (body, status = 200, headers = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers },
});
const reply = (v, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const decode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
const PRIVATE = { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };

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
      if (path === '/api/family') return reply(await createFamily(env, body), 201);
      m = path.match(/^\/api\/ask\/([a-z0-9]{14})$/);
      if (m) { const r = await answerAsk(env, m[1], body); return reply(r, r.error ? 400 : 200); }
      m = path.match(/^\/api\/family\/([a-z0-9]{14})\/(set|given|ungive|delete|look)$/);
      if (m && m[2] === 'look') { const f = await getFamily(env, m[1]); return f ? reply({ meds: f.meds }) : reply({ error: 'family' }, 404); }
      if (m) { const r = await changeFamily(env, m[1], m[2], body); return reply(r, r.error ? 400 : 200); }
      return reply({ error: 'path' }, 404);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply({ error: 'method' }, 405);

    if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /\nDisallow: /f/\nDisallow: /a/\n\nSitemap: ${origin}/sitemap.xml\n`);

    m = path.match(/^\/a\/([a-z0-9]{14})$/);
    if (m) {
      if (!(await askExists(env, m[1]))) return lost();
      return page({ title: S.ask.title, desc: S.ask.desc, image: 'share-ask.png', bare: true, body: askBody(), state: { kind: 'ask', id: m[1] } }, 200, PRIVATE);
    }
    m = path.match(/^\/f\/([a-z0-9]{14})(\.ics)?$/);
    if (m) {
      const family = await getFamily(env, m[1]);
      if (!family) return lost();
      if (m[2]) return new Response(feed(family, origin, S), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
      // The family's own list opens even when GenRank does not answer; only the table of gifts is missing then.
      const data = await load(env, waitUntil).catch(() => null);
      return page({ title: S.family.title, desc: S.family.desc, image: 'share.png', late: data?.late, week: data?.weeks[0],
        body: familyBody({ family, days: nextDays(family), all: data && gifts(data), data, moved: data ? moved(data) : [], origin }),
        state: { kind: 'family', id: family.id, ask: family.ask, waiting: family.meds === null } }, 200, PRIVATE);
    }

    const data = await load(env, waitUntil);
    const week = data.weeks[0];
    const [brand, suppl, health] = TOPICS.slice(0, 3).map((t) => t.slug).map((s) => topicBy(data, s));
    const facts = { brand, suppl, health, ginseng: brand.rows.find((r) => r.id === 'ginseng')?.count || 0, weeks: data.weeks };

    if (path === '/sitemap.xml') {
      const urls = ['/', ...MEDS.map((x) => `/m/${x.path}`), ...KINDS.map((k) => `/i/${k.name}`), ...data.topics.map((t) => `/g/${t.slug}`)];
      return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(origin + encodeURI(u))}</loc><lastmod>${week}</lastmod></url>`).join('')}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    }

    // Plain text for AI search: the same numbers and the same official sentences, with week and source.
    if (path === '/llms.txt') {
      const lines = data.topics.map((t) => `- [${t.text}](${origin}/g/${t.slug}): ${S.topic.count(t.total, t.drug, t.general)} ${link.question(t.slug)}`);
      const rules = MEDS.map((x) => `### ${x.name}\n${KINDS.flatMap((k) => cautionsFor(k, [x.id]).map((c) => `- ${k.name}: "${c.quote}" (${c.drug}) ${c.url}`)).join('\n')}`);
      return new Response(`# ${S.brand}\n\n> ${S.home.desc}\n\n${S.fact.long(facts)}\n\n${S.state.llms}\n\n## ${S.others.h}\n\n${lines.join('\n')}\n\n## ${S.state.llmsList}\n\n${rules.join('\n\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    m = path.match(/^\/m\/(.+)$/);
    const med = m && medBy(decode(m[1]));
    if (path === '/' || med) {
      const all = gifts(data);
      const chosen = med ? [med.id] : [];
      const named = med ? KINDS.filter((k) => cautionsFor(k, chosen).length) : [];
      const faq = [{ q: S.fact.q, a: S.fact.long(facts) }, ...(med ? [{ q: S.med.q(med.name), a: S.med.a(med.name, named.map((k) => `${k.name}: “${cautionsFor(k, chosen)[0].quote}”`)) }] : [])];
      return page({
        title: med ? S.med.title(med.name) : S.home.title, desc: med ? S.med.desc(med.name, named.map((k) => k.name)) : S.home.desc,
        late: data.late, week,
        body: homeBody({ all, chosen, med, facts, data }),
        state: { kind: 'home', rows: all.rows, total: all.total, chosen },
        data: { '@context': 'https://schema.org', '@graph': [
          { '@type': 'WebApplication', name: S.brand, url: `${origin}/`, description: S.home.desc, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: 'ko', isBasedOn: ['https://www.genrank.com/ko-kr', 'https://data.mfds.go.kr/hid/opeaa01/drugUsjntIntkAttnMttrLst.do'], offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' } },
          { '@type': 'FAQPage', url: origin + encodeURI(decode(path)), inLanguage: 'ko', dateModified: week, citation: [link.question(brand.slug), link.question(suppl.slug)], mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) },
        ] },
      });
    }

    m = path.match(/^\/g\/(.+)$/);
    const topic = m && topicBy(data, decode(m[1]));
    if (topic) return page({ title: S.topic.title(topic.text, topic.total, topic.drug), desc: S.topic.desc(topic.text, S.topic.count(topic.total, topic.drug, topic.general), data.weeks), late: data.late, week, body: topicBody({ topic, data }),
      data: { '@context': 'https://schema.org', '@type': 'FAQPage', url: origin + path, inLanguage: 'ko', dateModified: week, citation: link.question(topic.slug), mainEntity: [{ '@type': 'Question', name: S.topic.q(topic.text), acceptedAnswer: { '@type': 'Answer', text: `${S.topic.count(topic.total, topic.drug, topic.general)} ${S.topic.source(data.weeks)}` } }] } });

    m = path.match(/^\/i\/(.+)$/);
    const kind = m && kindBy(decode(m[1]));
    if (kind) return page({ title: S.kind.title(kind.name), desc: S.kind.desc(kind), late: data.late, week, body: kindBody({ kind, data }),
      data: { '@context': 'https://schema.org', '@type': 'FAQPage', url: origin + path, inLanguage: 'ko', dateModified: week, citation: kind.on || undefined, mainEntity: [{ '@type': 'Question', name: S.kind.q(kind.name), acceptedAnswer: { '@type': 'Answer', text: S.kind.a(kind) } }] } });
    return lost();
  } catch (err) {
    console.error(err.code || err.name, err.status || '', err.message);
    if (request.method === 'POST') return reply({ error: 'server' }, 503);
    const wait = Math.min(3600, err.retryAfter || 60);
    return page({ title: `${S.state.failH} | ${S.brand}`, desc: S.home.desc, body: messageBody(S.state.failH, S.state.fail(wait), path, S.state.retry) }, 503, { 'Retry-After': String(wait) });
  }
}
