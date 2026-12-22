// The table of gifts and the ministry's sentences. Drawn by the server in the first HTML and again by the browser after a tap.
import { S } from './ko.js';
import { MEDS, NOTES, kindBy, cautionsFor, sort } from './meds.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const bundle = (cloth) => `<svg class="bundle c${cloth}" viewBox="0 0 120 116" aria-hidden="true"><use href="#bojagi"/></svg>`;
export const ext = (href, text) => `<a class="src" href="${esc(href)}" rel="noopener" target="_blank">${esc(text)}</a>`;

// given: { kind id: "2026-09" } for gifts of the last twelve months
export function tableHtml(rows, total, meds, given = {}) {
  const item = (r) => `<li data-k="${r.id}"><a href="/i/${encodeURIComponent(kindBy(r.id).name)}">${bundle(kindBy(r.id).cloth)}<b>${esc(kindBy(r.id).name)}</b></a><small>${given[r.id] ? `<em>${S.table.given(given[r.id])}</em>` : S.table.count(r.count, total)}</small></li>`;
  const list = (l) => `<ul>${l.map(item).join('')}</ul>`;
  const { aside, rest } = sort(rows, meds);
  if (!aside.length) return `<div class="rest all">${list(rest)}</div>`;
  return `<div class="aside"><h2>${S.table.aside}</h2>${meds.includes('pressure') ? `<p>${S.table.byDrug}</p>` : ''}${list(aside)}</div><div class="rest"><h3>${S.table.rest}</h3>${list(rest)}<p>${S.table.unsafe}${meds.includes('blood') && rest.some((r) => r.id === 'vitamin') ? ` ${S.table.vitaminK} <a href="/g/health-vitamins-best-multivitamin-2">${S.table.vitaminLink}</a>` : ''}</p></div>`;
}

export function quotesHtml(rows, meds) {
  const list = rows.map((r) => kindBy(r.id)).map((k) => ({ k, c: cautionsFor(k, meds) })).filter((x) => x.c.length);
  if (!list.length) return '';
  return `<h2>${S.quotes.h}</h2><ul>${list.map(({ k, c }) => `<li><h3>${esc(k.name)}</h3>${c.map((x) => `<blockquote cite="${esc(x.url)}"><b>${esc(x.drug)}</b>“${esc(x.quote)}”${x.as ? `<small>${S.quotes.as(x.as)}</small>` : ''} ${ext(x.url, S.quotes.from)}</blockquote>`).join('')}</li>`).join('')}</ul>${meds.filter((m) => NOTES[m]).map((m) => `<p class="note">${NOTES[m].text} ${ext(NOTES[m].url, S.quotes.from)}</p>`).join('')}
<button type="button" class="main" data-copy="${esc(S.quotes.text(meds.map((m) => MEDS.find((x) => x.id === m)?.name).filter(Boolean), list.map((x) => x.k.name)))}">${S.quotes.ask}</button><p class="basis">${S.quotes.note}</p>`;
}
