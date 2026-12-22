import { clashChance, percent, gather, clothsFor, short } from './math.js';
import { S } from './ko.js';

const $ = (s) => document.querySelector(s);
const state = JSON.parse($('#state').textContent);
const toast = (text, ms = 2600) => {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = !text;
  clearTimeout(toast.t);
  if (text && ms) toast.t = setTimeout(() => { t.hidden = true; }, ms);
};
// Any wait longer than two seconds is said out loud on the page.
const slowNotice = () => setTimeout(() => toast(S.state.slow, 0), 2000);
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' });

async function post(url, body) {
  const slow = slowNotice();
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const out = await res.json();
    if (res.status >= 500) throw new Error('server');
    return out;
  } finally {
    clearTimeout(slow);
    toast('');
  }
}

if (state.kind === 'topic') {
  let n = state.n;
  const ask = $('#ask');
  const go = () => {
    slowNotice();
    location.href = `/g/${encodeURIComponent(ask.topic.value)}?n=${n}`;
  };
  ask.topic.addEventListener('change', go);
  ask.addEventListener('submit', (e) => { e.preventDefault(); go(); });

  const draw = (move) => {
    const party = gather(state.answers, n);
    const times = {};
    for (const a of party) times[a.first.slug] = (times[a.first.slug] || 0) + 1;
    const cloths = clothsFor(state.rows, party.map((a) => a.first.slug));
    const ul = $('#stage');
    ul.dataset.n = n;
    ul.replaceChildren(...party.map((a, i) => {
      const same = times[a.first.slug] > 1;
      const li = el('li', '', `${same ? 'same' : ''} ${move ? 'drop' : ''}`);
      li.style.setProperty('--i', i);
      li.innerHTML = `<svg class="bundle c${cloths.get(a.first.slug)}" viewBox="0 0 120 116" aria-hidden="true"><use href="#bojagi"/></svg>`;
      li.append(el('b', short(a.said.name)), el('small', S.stage.from(a.ai, a.week)));
      if (same) li.append(el('em', S.stage.same));
      return li;
    }));
    const k = Math.max(0, ...Object.values(times));
    $('#round').textContent = k > 1 ? S.stage.some(k) : S.stage.none;
  };
  if (state.total) {
    const show = () => {
      $('#n').textContent = S.ask.count(n);
      $('#p').textContent = percent(clashChance(state.rows, state.total, n));
      $('#vt').textContent = S.verdict.text(n);
      $('#mk').people.value = n;
      history.replaceState(null, '', `${location.pathname}?n=${n}${location.hash}`);
    };
    document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
      const next = Math.min(10, Math.max(2, n + Number(b.dataset.step)));
      if (next === n) return;
      n = next;
      show();
      draw(true);
    }));
    $('#again').addEventListener('click', () => draw(true));

    // Back after a new week: say what this question was last time.
    try {
      const k = `seen:${state.slug}`;
      const was = JSON.parse(localStorage.getItem(k) || 'null');
      const p3 = percent(clashChance(state.rows, state.total, 3));
      if (was && was.week < state.week) $('#round').textContent = S.verdict.since(was.week, was.p, p3);
      localStorage.setItem(k, JSON.stringify({ week: state.week, p: p3 }));
    } catch { /* no storage: nothing to compare with */ }

    const mk = $('#mk');
    const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    mk.day.min = kst;
    document.querySelectorAll('[data-take]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      mk.take.value = a.dataset.take;
      $('#make').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      mk.title.focus({ preventScroll: true });
    }));
    mk.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = mk.querySelector('.msg');
      const button = mk.querySelector('button');
      msg.textContent = '';
      button.disabled = true;
      try {
        const r = await post('/api/rooms', Object.fromEntries(new FormData(mk)));
        if (r.room) location.href = `/r/${r.room}${mk.take.value ? `#${encodeURIComponent(mk.take.value)}` : ''}`;
        else msg.textContent = S.make.error[r.error] || S.state.send;
      } catch { msg.textContent = S.state.send; }
      button.disabled = false;
    });
  }
}

if (state.kind === 'room') {
  $('#share').addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) return await navigator.share({ title: state.title, text: S.room.shareText(state.title), url });
      await navigator.clipboard.writeText(url);
      toast(S.room.copied);
    } catch (err) { if (err.name !== 'AbortError') prompt(S.room.share, url); }
  });
  const f = $('#pickform');
  if (f) {
    const store = `gift:${state.id}`;
    let token = null;
    try { token = localStorage.getItem(store); } catch { /* private mode: the token lives for this visit */ }
    const known = Boolean(token);
    token ||= crypto.randomUUID();
    const msg = f.querySelector('.msg');
    const seats = (chosen) => {
      const total = Math.max(state.people, chosen);
      $('#chosen').textContent = S.room.chosen(chosen, total);
      [...$('#table').children].forEach((li, i) => li.classList.toggle('seat', i >= chosen));
    };
    const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const warn = () => {
      const g = norm(f.gift.value);
      const hit = g.length > 1 && state.rows.find((r) => { const x = norm(r.name); return x.includes(g) || g.includes(x); });
      $('#warn').textContent = hit ? S.room.warn(hit.count, state.total) : '';
    };
    f.gift.addEventListener('input', warn);
    if (location.hash) {
      try { f.gift.value = decodeURIComponent(location.hash.slice(1)).slice(0, 40); } catch { /* not a gift name */ }
      warn();
    }
    const me = () => post(`/api/rooms/${state.id}/me`, { token });
    if (known) me().then((r) => {
      if (!r.mine) return;
      f.nick.value = r.mine.nick;
      f.gift.value = r.mine.gift;
      f.querySelector('button').textContent = S.room.change;
      msg.className = 'msg good';
      msg.textContent = S.room.mine(r.mine.gift);
      warn();
    }).catch(() => {});
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const button = f.querySelector('button');
      button.disabled = true;
      msg.textContent = '';
      try {
        const r = await post(`/api/rooms/${state.id}/pick`, { token, nick: f.nick.value, gift: f.gift.value });
        msg.className = `msg ${r.ok ? 'good' : ''}`;
        msg.textContent = r.ok ? S.room.ok : r.clash ? S.room.clash : S.room.error[r.error] || S.state.send;
        $('#table').classList.toggle('bump', Boolean(r.clash));
        if (r.ok) {
          try { localStorage.setItem(store, token); } catch { /* see above */ }
          button.textContent = S.room.change;
          seats((await me()).chosen);
        }
        if (r.clash) { $('#warn').textContent = ''; f.gift.select(); }
      } catch { msg.className = 'msg'; msg.textContent = S.state.send; }
      button.disabled = false;
    });
  }
}
