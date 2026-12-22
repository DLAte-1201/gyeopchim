import { S, aiName } from '../public/assets/ko.js';
import { link } from './genrank.js';
import { MEDS, kindBy, medBy, LIST_HOME, SOURCES_READ } from '../public/assets/meds.js';
import { esc, bundle, ext, tableHtml, quotesHtml } from '../public/assets/view.js';
import { today } from './family.js';

export { esc };
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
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

export function layout({ title, desc, path, origin, image = 'share.png', body, state = {}, live, late, week, data, bare }) {
  const url = origin + path;
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${bare ? '' : S.brand}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${origin}/assets/${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#dfe7e3">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@600;800&family=IBM+Plex+Sans+KR:wght@400;600&display=swap">
<link rel="stylesheet" href="/assets/style.css">${data ? `<script type="application/ld+json">${json(data)}</script>` : ''}</head>
<body${bare ? ' class="bare"' : ''}>${SPRITE}
${bare ? '' : `<header class="top"><a class="brand" href="/">${S.brand}</a><span>${S.tagline}</span></header>`}
${live || bare ? '' : `<p class="notice">${S.state.sample}</p>`}${late ? `<p class="notice">${S.state.late(week)}</p>` : ''}
<main>${body}</main>
${bare ? '' : `<footer><p><a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">${S.foot.source}</a>, <a href="${LIST_HOME}" rel="noopener" target="_blank">${S.foot.mfds}</a></p><p>${S.foot.note}</p></footer>`}
<p id="toast" role="status" aria-live="polite" hidden></p>
<script id="state" type="application/json">${json(state)}</script><script type="module" src="/assets/app.js"></script>
</body></html>`;
}

// One square per answer; a filled square is an answer that names a medicine.
const squares = (list) => `<span class="sq" aria-hidden="true">${[...list].sort((a, b) => Boolean(b.drug) - Boolean(a.drug)).map((a) => `<i${a.drug ? ' class="on"' : ''}></i>`).join('')}</span><span class="n">${list.filter((a) => a.drug).length}/${list.length}</span>`;
const basis = (data, all) => `<p class="basis">${S.table.basis(all.total, data.weeks)} ${data.topics.filter((t) => t.role === 'gift').map((t, n) => ext(link.question(t.slug), S.table.src[n])).join(' ')}</p>`;

export function homeBody({ all, chosen, med, facts: f, data }) {
  const ais = [...new Set([...f.brand.answers, ...f.suppl.answers].map((a) => a.ai))];
  const b = S.fact.big(f);
  const two = `<div class="two now"><p>${S.fact.of(b.t)} ${ext(link.question(f.brand.slug), 'GenRank')}</p><dl><div><dt>${S.fact.a}</dt><dd>${b.a}</dd></div><div class="zero"><dt>${S.fact.b}</dt><dd>${b.b}</dd></div></dl></div>`;
  return `<section class="ask"><h1>${(med ? S.med.h1(med.name) : S.home.h1).map((x) => `<span>${x}</span>`).join(' ')}</h1>
${med ? '' : two}
<nav id="meds" aria-label="${S.home.meds}">${MEDS.map((m) => `<a href="/m/${encodeURIComponent(m.path)}" data-med="${m.id}" role="button" aria-pressed="${chosen.includes(m.id)}"><b>${m.name}</b>${m.hint ? `<small>${m.hint}</small>` : ''}</a>`).join('')}<button type="button" id="unknown">${S.home.unknown}</button></nav></section>
<section class="gather"><p id="hint"${chosen.length ? ' hidden' : ''}>${S.table.all(all.total)}</p><div id="table" aria-live="polite">${tableHtml(all.rows, all.total, chosen)}</div></section>
<section class="quotes" id="quotes">${quotesHtml(all.rows, chosen)}</section>
${med ? '' : `<section class="fact"><h2>${S.fact.h(f).map((x) => `<span>${x}</span>`).join(' ')}</h2><p class="lead">${S.fact.lead(f)}</p>
<table><caption>${S.fact.caption}</caption><thead><tr>${S.fact.cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${ais.map((ai) => `<tr><th scope="row">${esc(aiName(ai))}</th>${[f.brand, f.suppl].map((t) => `<td>${squares(t.answers.filter((a) => a.ai === ai))}</td>`).join('')}</tr>`).join('')}</tbody></table>
<p class="basis">${S.fact.general(f)} ${S.fact.weeks(data.weeks)} ${ext(link.question(f.brand.slug), S.fact.src[0])} ${ext(link.question(f.suppl.slug), S.fact.src[1])}</p></section>`}
<section class="make"><h2>${S.save.h}</h2><p>${S.save.lead}</p><button type="button" class="main" id="save">${S.save.make}</button></section>
${med ? '' : othersList(data)}
<section class="proof">${basis(data, all)}<h2>${S.how.h}</h2>${S.how.p.map((x) => `<p>${x}</p>`).join('')}<p>${S.how.read(SOURCES_READ)} ${ext(LIST_HOME, S.how.list)}</p></section>`;
}

const othersList = (data, now) => `<section class="others"><h2>${S.others.h}</h2><p>${S.others.lead([Math.min(...data.topics.map((t) => t.drug)), Math.max(...data.topics.map((t) => t.drug))], data.topics)}</p><ol>${data.topics.filter((t) => t.slug !== now).sort((a, b) => a.drug / a.total - b.drug / b.total).map((t) => `<li><b>${t.drug}<small>/${t.total}</small></b><div><a href="/g/${encodeURIComponent(t.slug)}">${esc(t.text)}</a><small>${ext(link.question(t.slug), 'GenRank')}</small></div></li>`).join('')}</ol></section>`;

export function topicBody({ topic, data }) {
  const said = topic.answers.filter((a) => a.drug);
  return `<section class="ask"><h1 class="q">${esc(S.topic.q(topic.text))}</h1></section>
<section class="two"><dl><div class="${topic.drug ? '' : 'zero'}"><dt>${S.topic.big}</dt><dd>${topic.drug}<small>/${topic.total}</small></dd></div></dl><p>${S.topic.count(topic.total, topic.drug, topic.general)}</p><p class="basis">${S.topic.source(data.weeks)} ${ext(link.question(topic.slug), S.topic.link)}</p></section>
<section class="said"><h2>${S.topic.said}</h2>${said.length ? `<ul>${said.slice(0, 12).map((a) => `<li><blockquote>${esc(a.drug)}</blockquote><small>${S.topic.from(a.ai, a.week)} ${ext(link.question(topic.slug), 'GenRank')}</small></li>`).join('')}</ul>` : `<p>${S.topic.none}</p>`}</section>
${topic.rows.length ? `<section class="gather named"><h2>${S.topic.named}</h2><div>${tableHtml(topic.rows, topic.total, [])}</div></section>` : ''}
${othersList(data, topic.slug)}`;
}

export function kindBody({ kind: k, data }) {
  const seen = data.topics.map((t) => ({ t, count: t.rows.find((r) => r.id === k.id)?.count || 0 })).filter((x) => x.count).sort((a, b) => b.count - a.count);
  return `<section class="ask kind">${bundle(k.cloth)}<h1 class="q">${esc(S.kind.h(k.name))}</h1></section>
<section class="quotes">${k.cautions ? `<h2>${S.quotes.h}</h2><ul>${k.cautions.map((c) => `<li><h3>${medBy(c.med) ? `<a href="/m/${encodeURIComponent(medBy(c.med).path)}">${medBy(c.med).name}</a>` : esc(c.drug)}</h3><blockquote cite="${esc(c.url)}"><b>${esc(c.drug)}</b>“${esc(c.quote)}”${c.as ? `<small>${S.quotes.as(c.as)}</small>` : ''} ${ext(c.url, S.quotes.from)}</blockquote></li>`).join('')}</ul>` : `<p>${S.kind.none} ${ext(LIST_HOME, S.how.list)}</p>`}<p class="basis">${S.quotes.note}</p></section>
<section class="others"><h2>${S.kind.asked}</h2><ol>${seen.map(({ t, count }) => `<li><b>${count}<small>/${t.total}</small></b><div><a href="/g/${encodeURIComponent(t.slug)}">${esc(t.text)}</a><small>${ext(link.question(t.slug), 'GenRank')}</small></div></li>`).join('')}</ol><p class="basis">${S.topic.source(data.weeks)}</p>
<p class="acts"><a class="main" href="/">${S.kind.go}</a></p></section>`;
}

export function familyBody({ family: f, days, all, data, moved }) {
  const meds = (f.meds || []).filter((m) => medBy(m));
  const since = `${Number(today().slice(0, 4)) - 1}${today().slice(4, 7)}`;
  const given = {};
  for (const g of f.given) if (g.day >= since) for (const k of g.kinds) given[k] ||= g.day;
  const left = (d) => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
  const newest = data?.topics[0].answers.filter((a) => a.week === data.weeks[0]) || [];
  const field = (name, label, hint, value = '', more = '') => `<label><span>${label}</span><input name="${name}" placeholder="${hint}" value="${esc(value || '')}" autocomplete="off" ${more}></label>`;
  return `<section class="ask"><h1 class="q">${esc(S.family.h(f.label))}</h1><p class="lead">${S.family.keep}</p><p class="acts"><button type="button" id="share">${S.family.share}</button></p></section>
${f.meds === null ? `<section class="wait"><h2>${S.family.waitH}</h2><p>${S.family.wait}</p><p class="acts"><button type="button" class="main" id="askparent">${S.family.send}</button><a href="/a/${f.ask}" target="_blank" rel="noopener">${S.family.see}</a></p><p class="msg good">${S.family.waiting}</p></section>` : `<section class="gather"><p class="medline"><span>${S.family.meds}</span> ${meds.map((m) => `<b>${medBy(m).name}</b>`).join(' ')}${f.meds.includes('none') ? S.family.none : ''}${f.meds.includes('unsure') ? S.family.unsure : ''} <button type="button" id="reask">${S.family.change}</button></p>
${all ? `<div id="table">${tableHtml(all.rows, all.total, meds, given)}</div><p class="basis">${S.family.week(data.weeks[0], newest.length, newest.filter((a) => a.kinds.includes('ginseng')).length, newest.filter((a) => a.drug).length)} ${moved.length ? S.family.moved(moved.map((x) => ({ ...x, name: kindBy(x.id).name }))) : S.family.same} ${ext(link.question(data.topics[0].slug), S.table.src[0])}</p>` : `<p>${S.state.noData}</p>`}</section>
<section class="quotes">${all ? quotesHtml(all.rows, meds) : ''}</section>`}
<section class="given"><h2>${S.family.given}</h2>${f.given.length ? `<ul>${f.given.map((g) => `<li><time>${g.day.replace('-', '. ')}</time><b>${esc(g.gift)}</b><button type="button" data-n="${g.n}">${S.family.remove}</button></li>`).join('')}</ul>` : `<p>${S.family.empty}</p>`}
<form id="give">${field('gift', S.family.gift, S.family.giftHint, '', 'maxlength="40" required')}<label><span>${S.family.day}</span><input name="day" type="month" max="${today().slice(0, 7)}" value="${today().slice(0, 7)}" required></label><button class="main">${S.family.add}</button><p class="msg" role="alert"></p></form></section>
<section class="days"><h2>${S.family.days}</h2><ol>${days.map((d) => `<li><b>${d.name}</b><span>${d.day.replaceAll('-', '. ')}</span><em>${S.family.left(left(d.day))}</em></li>`).join('')}</ol><p>${S.family.feed}</p><p class="acts"><a class="main" id="feed" href="/f/${f.id}.ics">${S.family.subscribe}</a><a id="gcal" href="/f/${f.id}.ics" target="_blank" rel="noopener">${S.family.google}</a></p>
<form id="set">${field('label', S.family.label, S.family.labelHint, f.label, 'maxlength="12"')}${field('birthday', S.family.birthday, S.family.birthdayHint, f.birthday, 'maxlength="5" inputmode="numeric"')}<button>${S.family.save}</button><p class="msg" role="alert"></p></form></section>
<section class="proof"><button type="button" class="plain" id="delete">${S.family.delete}</button></section>`;
}

export const askBody = () => `<section class="parent"><h1>${S.ask.h}</h1><p>${S.ask.lead}</p><button type="button" id="listen" hidden>${S.ask.listen}</button>
<form id="answer">${MEDS.map((m) => `<label><input type="checkbox" name="meds" value="${m.id}"><span><b>${m.name}</b>${m.hint ? `<small>${m.hint}</small>` : ''}</span></label>`).join('')}<label><input type="checkbox" name="meds" value="none"><span><b>${S.ask.none}</b></span></label><label><input type="checkbox" name="meds" value="unsure"><span><b>${S.ask.unsure}</b></span></label>
<button class="main">${S.ask.send}</button><p class="msg" role="alert"></p></form><p class="basis">${S.ask.privacy}</p></section>`;

export const messageBody = (h, p, href, text) => `<section class="ask"><h1 class="q">${esc(h)}</h1><p class="lead">${esc(p)}</p><p class="acts"><a class="main" href="${esc(href)}">${esc(text)}</a></p></section>`;
