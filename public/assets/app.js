import { tableHtml, quotesHtml } from './view.js';
import { S } from './ko.js';
import { medBy } from './meds.js';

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

async function post(url, body = {}, quiet) {
  const slow = quiet ? 0 : slowNotice();
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    if (res.status >= 500) throw new Error('server');
    return await res.json();
  } finally { if (!quiet) { clearTimeout(slow); toast(''); } }
}
async function share(title, text, url) {
  try {
    if (navigator.share) return await navigator.share({ title, text, url });
    await navigator.clipboard.writeText(url);
    toast(S.family.copied);
  } catch (err) { if (err.name !== 'AbortError') prompt(title, url); }
}
// Runs one request for a button: no double taps, failures are said on the page.
const once = (button, job) => async (e) => {
  e?.preventDefault();
  button.disabled = true;
  try { await job(); } catch { toast(S.state.send, 5000); }
  button.disabled = false;
};

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); toast(S.quotes.copied); } catch { prompt(S.quotes.ask, b.dataset.copy); }
});

if (state.kind === 'home') {
  let chosen = new Set(state.chosen);
  const table = $('#table');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Every bundle travels from where it lay to where it belongs now.
  const draw = () => {
    const was = new Map([...table.querySelectorAll('[data-k]')].map((li) => [li.dataset.k, li.getBoundingClientRect()]));
    const meds = [...chosen];
    table.innerHTML = tableHtml(state.rows, state.total, meds);
    $('#quotes').innerHTML = quotesHtml(state.rows, meds);
    $('#hint').hidden = meds.length > 0;
    document.querySelectorAll('[data-med]').forEach((a) => a.setAttribute('aria-pressed', chosen.has(a.dataset.med)));
    if (calm.matches) return;
    [...table.querySelectorAll('[data-k]')].forEach((li, n) => {
      const from = was.get(li.dataset.k);
      const to = li.getBoundingClientRect();
      const aside = Boolean(li.closest('.aside'));
      const start = from ? `translate(${from.x - to.x}px, ${from.y - to.y}px)` : 'translateY(-40px)';
      li.animate([{ transform: start, opacity: from ? 1 : 0 }, { transform: 'none', opacity: 1 }], { duration: aside ? 620 : 380, delay: aside ? n * 70 : 0, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  };
  $('#meds').addEventListener('click', (e) => {
    const a = e.target.closest('[data-med]');
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const id = a.dataset.med;
    if (chosen.has(id)) chosen.delete(id); else chosen.add(id);
    history.replaceState(null, '', chosen.size === 1 ? `/m/${encodeURIComponent(medBy([...chosen][0]).path)}` : '/');
    draw();
  });
  $('#meds').addEventListener('keydown', (e) => { if (e.key === ' ' && e.target.matches('[data-med]')) { e.preventDefault(); e.target.click(); } });
  const make = async (meds) => { const f = await post('/api/family', { meds }); if (!f.id) throw new Error('family'); location.href = `/f/${f.id}`; };
  $('#unknown').addEventListener('click', once($('#unknown'), () => make([])));
  $('#save').addEventListener('click', once($('#save'), () => make([...chosen])));
}

if (state.kind === 'ask') {
  const form = $('#answer');
  const msg = form.querySelector('.msg');
  const boxes = [...form.querySelectorAll('input')];
  // "안 먹어요" and "잘 모르겠어요" stand alone.
  form.addEventListener('change', (e) => {
    const alone = ['none', 'unsure'].includes(e.target.value);
    if (e.target.checked) for (const b of boxes) if (b !== e.target && (alone || ['none', 'unsure'].includes(b.value))) b.checked = false;
    msg.textContent = '';
  });
  if ('speechSynthesis' in window) {
    $('#listen').hidden = false;
    $('#listen').addEventListener('click', () => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(S.ask.voice);
      u.lang = 'ko-KR';
      u.rate = 0.85;
      const v = speechSynthesis.getVoices().find((x) => x.lang.replace('_', '-') === 'ko-KR');
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    });
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const meds = boxes.filter((b) => b.checked).map((b) => b.value);
    if (!meds.length) { msg.textContent = S.ask.pick; return; }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const r = await post(`/api/ask/${state.id}`, { meds });
      if (!r.ok) throw new Error('ask');
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      $('.parent').replaceChildren(Object.assign(document.createElement('h1'), { textContent: S.ask.done, tabIndex: -1 }));
      $('.parent h1').focus();
    } catch { msg.textContent = S.state.send; button.disabled = false; }
  });
}

if (state.kind === 'family') {
  const api = (act, body, quiet) => post(`/api/family/${state.id}/${act}`, body, quiet);
  const here = `${location.origin}/f/${state.id}`;
  $('#share').addEventListener('click', () => share(S.family.title, S.family.shareText, here));
  $('#feed').href = `webcal://${location.host}/f/${state.id}.ics`;
  $('#gcal').href = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${location.host}/f/${state.id}.ics`)}`;
  $('#askparent')?.addEventListener('click', () => share(S.ask.title, S.family.askText, `${location.origin}/a/${state.ask}`));
  $('#reask')?.addEventListener('click', (e) => once(e.currentTarget, async () => { await api('set', { meds: [] }); location.reload(); })());
  if (state.waiting) {
    const look = async () => {
      if (!document.hidden) { const r = await api('look', {}, true).catch(() => null); if (r?.meds) return location.reload(); }
      setTimeout(look, 4000);
    };
    setTimeout(look, 3000);
  }
  const send = (form, act) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('.msg');
    const button = form.querySelector('button');
    button.disabled = true;
    msg.textContent = '';
    try {
      const r = await api(act, Object.fromEntries(new FormData(form)));
      if (r.ok) return location.reload();
      msg.textContent = S.family.error[r.error] || S.state.send;
    } catch { msg.textContent = S.state.send; }
    button.disabled = false;
  });
  send($('#give'), 'given');
  send($('#set'), 'set');
  document.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', once(b, async () => { await api('ungive', { n: b.dataset.n }); location.reload(); })));
  $('#delete').addEventListener('click', async () => {
    if (!confirm(S.family.sure)) return;
    await once($('#delete'), async () => { await api('delete'); toast(S.family.gone); setTimeout(() => { location.href = '/'; }, 900); })();
  });
}
