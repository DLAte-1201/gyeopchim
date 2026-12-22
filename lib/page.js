import { S, aiName } from '../public/assets/ko.js';
import { link } from './genrank.js';
import { rareNames } from './data.js';
import { firstNames, clashChance, percent, clothOf, clothsFor, short, shown } from '../public/assets/math.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const ext = (href, text, cls = '') => `<a class="src ${cls}" href="${esc(href)}" rel="noopener" target="_blank">${esc(text)}</a>`;
const shop = (name) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(name)}`;

// One wrapping-cloth bundle. Cloth 0..7 sets colour and weave in CSS.
export const bundle = (cloth, cls = '') => `<svg class="bundle c${cloth} ${cls}" viewBox="0 0 120 116" aria-hidden="true"><use href="#bojagi"/></svg>`;
const SPRITE = `<svg width="0" height="0" class="sprite" aria-hidden="true"><defs>
<clipPath id="body"><path d="M13 64C11 52 26 47 60 47s49 5 47 17l-5 37c-1 8-8 11-42 11s-41-3-42-11Z"/></clipPath>
<symbol id="bojagi" viewBox="0 0 120 116">
<path d="M13 64C11 52 26 47 60 47s49 5 47 17l-5 37c-1 8-8 11-42 11s-41-3-42-11Z" fill="var(--cloth)"/>
<g clip-path="url(#body)"><path d="M0 60h120M0 76h120M0 92h120" stroke="var(--weave)" stroke-width="var(--row,0)"/><path d="M24 40v80M48 40v80M72 40v80M96 40v80" stroke="var(--weave)" stroke-width="var(--col,0)"/>
<path d="M60 47C46 66 30 84 14 98L8 50Z" fill="#000" opacity=".1"/><path d="M60 47c14 19 30 37 46 51l8-48Z" fill="#000" opacity=".2"/></g>
<path d="M60 47C47 65 32 81 17 93M60 47c13 18 28 34 43 46M60 50c-3 20-4 40-2 61" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1.6" stroke-linecap="round"/>
<path d="M58 45C40 43 22 30 13 8c20 1 41 13 50 33Z" fill="var(--cloth)"/><path d="M62 45c18-2 36-15 45-37-20 1-41 13-50 33Z" fill="var(--cloth)"/>
<path d="M58 45C44 36 30 23 13 8M62 45c14-9 28-22 45-37" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="1.6"/>
<path d="M49 42c0-7 5-10 11-10s11 3 11 10-5 11-11 11-11-4-11-11Z" fill="var(--cloth)" stroke="#000" stroke-opacity=".3" stroke-width="1.6"/><path d="M55 36c3 4 3 9 1 14M64 35c-2 5-1 10 2 14" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="1.4"/>
</symbol></defs></svg>`;

export function layout({ title, desc, path, origin, image = 'share.png', body, state = {}, live, late, week, data }) {
  const url = origin + path;
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${S.brand}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${origin}/assets/${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#dfe7e3">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@600;800&family=IBM+Plex+Sans+KR:wght@400;600&display=swap">
<link rel="stylesheet" href="/assets/style.css">${data ? `<script type="application/ld+json">${json(data)}</script>` : ''}</head>
<body>${SPRITE}
<header class="top"><a class="brand" href="/">${S.brand}</a><span>${S.tagline}</span></header>
${live ? '' : `<p class="notice">${S.state.sample}</p>`}${late ? `<p class="notice">${S.state.late(week)}</p>` : ''}
<main>${body}</main>
<footer><p><a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">${S.foot.source}</a></p><p>${S.foot.note}</p></footer>
<p id="toast" role="status" aria-live="polite" hidden></p>
<script id="state" type="application/json">${json(state)}</script><script type="module" src="/assets/app.js"></script>
</body></html>`;
}

const stageItem = (a, cloth, same) => {
  return `<li class="${same ? 'same' : ''}">${bundle(cloth)}<b>${esc(short(a.said.name))}</b><small>${esc(S.stage.from(a.ai, a.week))}</small>${same ? `<em>${S.stage.same}</em>` : ''}</li>`;
};

export function topicBody({ topic, index, n, others, take, home }) {
  const { total, rows } = firstNames(topic.answers);
  const p = percent(clashChance(rows, total, n));
  const picks = topic.answers.filter((a) => a.first).slice(0, n);
  const cloths = clothsFor(rows, picks.map((a) => a.first.slug));
  const times = (slug) => picks.filter((a) => a.first.slug === slug).length;
  const rare = rareNames(topic.answers, rows);

  const count = (week, slug) => topic.answers.filter((a) => a.week === week && a.first && (!slug || a.first.slug === slug)).length;
  const [w0, w1] = topic.weeks;
  const lead = rows[0];
  const change = lead && w1 && count(w1) ? S.firsts.change(lead.name, count(w0, lead.slug), count(w0), count(w1, lead.slug), count(w1)) : lead ? S.firsts.now(lead.name, count(w0, lead.slug), count(w0)) : '';

  const options = index.topics.map((t) => `<option value="${esc(t.slug)}"${t.slug === topic.slug ? ' selected' : ''}>${esc(t.text)}</option>`).join('');
  const h1 = home ? S.home.h1.map((x) => `<span>${x}</span>`).join(' ') : `<span>${esc(topic.text)}</span>`;
  const ask = `<section class="ask"><h1${home ? '' : ' class="q"'}>${h1}</h1><p class="lead">${S.home.lead}</p>
<form action="/" method="get" id="ask"><label class="pick"><span>${S.ask.question}</span><select name="topic">${options}</select></label>
<div class="people"><span id="pl">${S.ask.people}</span><button type="button" data-step="-1" aria-label="${S.ask.less}">−</button><output id="n" aria-labelledby="pl">${S.ask.count(n)}</output><button type="button" data-step="1" aria-label="${S.ask.more}">+</button></div>
<noscript><input type="number" name="n" min="2" max="10" value="${n}"><button>${S.ask.go}</button></noscript></form></section>`;
  if (!total) return `${ask}<p class="empty">${S.state.empty}</p>${othersList(others, topic.slug)}`;

  return `${ask}
<section class="gather" aria-label="${S.stage.label}">
<ul id="stage" data-n="${n}">${picks.map((a) => stageItem(a, cloths.get(a.first.slug), times(a.first.slug) > 1)).join('')}</ul>
<div class="verdict"><strong><span id="p">${p}</span>%</strong><p><span id="vt">${S.verdict.text(n)}</span></p></div>
${change ? `<p class="change">${esc(change)}</p>` : ''}
<p class="basis">${S.verdict.basis(total, topic.weeks, topic.answers.length)} ${ext(link.question(topic.slug), S.verdict.source)}</p>
${topic.partial ? `<p class="basis">${S.state.partial}</p>` : ''}
<div class="acts"><button type="button" id="again">${S.stage.again}</button><a class="main" href="#make">${S.stage.room}</a></div>
<p id="round" role="status" aria-live="polite"></p></section>
${home ? othersList(others) : ''}
<section class="cols"><div><h2>${S.firsts.h}</h2><p>${S.firsts.lead}</p>
${firstList(rows, total, w0)}
</div>
<div><h2>${S.rare.h}</h2><p>${S.rare.lead}</p>
${rare.length ? `<ul class="rare">${rare.map((r) => `<li><div><a href="/i/${encodeURIComponent(r.slug)}">${esc(shown(r.name))}</a><small>${S.firsts.count(r.count, topic.answers.length)}, ${S.firsts.until(esc(w0))} ${ext(link.entity(r.slug), 'GenRank')}</small></div><span class="do"><a href="${shop(shown(r.name))}" rel="noopener" target="_blank">${S.rare.shop}</a><a href="?take=${encodeURIComponent(shown(r.name))}#make" data-take="${esc(shown(r.name))}">${S.rare.take}</a></span></li>`).join('')}</ul>` : `<p>${S.rare.none}</p>`}</div></section>

${makeForm(topic.slug, n, take)}
${home ? '' : othersList(others, topic.slug)}
<section class="proof"><details><summary>${S.raw.h(total)}</summary><p>${ext(link.question(topic.slug), S.raw.link)}</p><table><thead><tr>${S.raw.cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${topic.answers.map((a) => `<tr><td>${esc(a.week)}</td><td>${esc(aiName(a.ai))}</td><td>${a.said ? ext(link.entity(a.said.slug), a.said.name, 'wrap') : S.raw.noName}</td></tr>`).join('')}</tbody></table></details>
<h2>${esc(S.quote.q(topic.text, 3))}</h2><p>${esc(S.quote.a(topic, 3, percent(clashChance(rows, total, 3)), total, rows[0]))} ${ext(link.question(topic.slug), S.verdict.source)}</p>
<h2>${S.how.h}</h2>${S.how.p.map((x) => `<p>${x}</p>`).join('')}</section>`;
}

const makeForm = (topic, n, take) => `<section class="make" id="make"><div><h2>${S.make.h}</h2><p>${S.make.lead}</p><ol class="steps">${S.make.steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>
<form id="mk"><input type="hidden" name="topic" value="${esc(topic)}"><input type="hidden" name="take" value="${esc(take || '')}">
<label><span>${S.make.title}</span><input name="title" maxlength="30" required placeholder="${S.make.titleHint}" autocomplete="off"></label>
<label><span>${S.make.day}</span><input name="day" type="date" required></label>
<label><span>${S.make.people}</span><input name="people" type="number" min="2" max="10" value="${n}" required></label>
<button class="main">${S.make.submit}</button><p class="msg" role="alert"></p></form></section>`;

// One gift, the number of answers that begin with it, and the exact names behind the number, each linked to its GenRank page.
const firstItem = (rows, r, total, week) => `<li><a href="/i/${encodeURIComponent(r.slug)}">${esc(r.name)}</a><span class="tally c${clothOf(rows, r.slug)}" aria-hidden="true">${'<i></i>'.repeat(r.count)}</span><small>${S.firsts.count(r.count, total)}, ${S.firsts.until(esc(week))} ${ext(link.entity(r.slug), 'GenRank')}</small>${r.variants.length > 1 ? `<small>${S.firsts.parts} ${r.variants.map((v) => `${ext(link.entity(v.slug), short(v.name), 'wrap')} ${v.count}`).join(', ')}</small>` : ''}</li>`;

function firstList(rows, total, week) {
  const many = rows.filter((r) => r.count > 1);
  const top = many.length ? many : rows.slice(0, 5);
  const once = rows.filter((r) => !top.includes(r));
  const items = (list) => `<ol class="firsts">${list.map((r) => firstItem(rows, r, total, week)).join('')}</ol>`;
  return items(top) + (once.length ? `<details><summary>${S.firsts.once(once.length)}</summary>${items(once)}</details>` : '');
}

// Every gift question, most likely to clash first.
const othersList = (all, now) => {
  const known = all.filter((o) => o.p !== null).sort((a, b) => b.chance - a.chance);
  const list = [...known, ...all.filter((o) => o.p === null)].filter((o) => o.slug !== now);
  if (!list.length) return '';
  const hi = known[0], lo = known.at(-1);
  return `<section class="others"><h2>${S.others.h}</h2><p>${S.others.lead}</p>
<ol>${list.map((o) => `<li><b${o.p === null ? ' class="wait"' : ''}>${o.p === null ? S.others.wait : `${o.p}%`}</b><div><a href="/g/${encodeURIComponent(o.slug)}">${esc(o.text)}</a>${o.top ? `<small>${S.others.top} ${esc(o.top.name)}, ${S.firsts.count(o.top.count, o.total)} ${ext(link.question(o.slug), 'GenRank')}</small>` : ''}</div></li>`).join('')}</ol>
${known.length > 1 ? `<p class="basis">${esc(S.others.sum(known.length, known.reduce((n, o) => n + o.total, 0), hi.weeks[0], hi.text, hi.p, lo.text, lo.p))}</p>` : ''}</section>`;
};

export function giftBody(gift) {
  return `<section class="ask"><h1 class="q"><span>${esc(S.gift.h(gift.name))}</span></h1><p>${ext(link.entity(gift.slug), S.gift.source)}</p></section>
<section class="seen">${gift.seen.map((s) => `<article>${bundle(s.firsts ? 0 : 4)}<div><h2><a href="/g/${encodeURIComponent(s.topic.slug)}">${esc(s.topic.text)}</a></h2>
<p>${S.gift.named(s.count, s.total)} ${S.gift.first(s.firsts, s.named)}</p><p>${esc(S.gift.ais(s.ais))}</p>
<small>${S.gift.until(esc(s.week))} ${ext(link.question(s.topic.slug), S.verdict.source)}</small></div></article>`).join('')}
<p class="acts"><a class="main" href="/g/${encodeURIComponent(gift.seen[0].topic.slug)}?take=${encodeURIComponent(gift.name)}#make">${S.gift.room}</a><a href="${shop(gift.name)}" rel="noopener" target="_blank">${S.rare.shop}</a></p></section>`;
}

export function roomBody(room, topic, left) {
  const { total, rows } = topic ? firstNames(topic.answers) : { total: 0, rows: [] };
  const seats = Math.max(room.people, room.chosen);
  const table = room.open
    ? room.gifts.map((g, i) => `<li>${bundle(i % 8)}<b>${esc(g.gift)}</b><small>${esc(g.nick)}</small></li>`).join('')
    : Array.from({ length: seats }, (_, i) => `<li class="${i < room.chosen ? '' : 'seat'}">${bundle(5)}</li>`).join('');
  return `<section class="ask"><h1 class="q"><span>${esc(room.title)}</span></h1><p class="lead">${S.room.day(room.day, left)}. <span id="chosen">${S.room.chosen(room.chosen, seats)}</span></p>${room.open ? '' : `<p class="say">${S.room.lead}</p>`}</section>
<section class="gather"><ul id="table" data-n="${Math.min(10, Math.max(2, room.open ? room.gifts.length : seats))}">${table}</ul>
${room.open ? `<h2>${S.room.openH}</h2>${room.gifts.length ? '' : `<p>${S.room.openNone}</p>`}` : `<p class="basis">${S.room.closed(room.day)}</p>
<form id="pickform"><label><span>${S.room.nick}</span><input name="nick" placeholder="${S.room.nickHint}" maxlength="12" required autocomplete="nickname"></label>
<label><span>${S.room.gift}</span><input name="gift" placeholder="${S.room.giftHint}" maxlength="40" required autocomplete="off"></label><p class="hint" id="warn" aria-live="polite"></p>
<button class="main">${S.room.submit}</button><p class="msg" role="alert"></p></form>`}
<div class="acts"><button type="button" id="share">${S.room.share}</button><a href="/r/${room.id}.ics">${S.room.ics}</a></div></section>
${!room.open && total ? `<section class="proof"><details><summary>${S.room.hintH}</summary><ol class="firsts">${rows.slice(0, 5).map((r) => firstItem(rows, r, total, topic.weeks[0])).join('')}</ol><p class="basis">${ext(link.question(topic.slug), S.verdict.source)}</p></details></section>` : ''}`;
}

export const messageBody = (h, p, href, text) => `<section class="ask"><h1 class="q"><span>${esc(h)}</span></h1><p class="lead">${esc(p)}</p><p class="acts"><a class="main" href="${esc(href)}">${esc(text)}</a></p></section>`;
