// Share images (public/assets) and README captures (docs). node tools/shots.mjs [base]
import { open, close, sleep } from './cdp.mjs';
const share = async (path, file, big, rows) => {
  const t = await open(path, 1200, 630);
  await t.js(`(()=>{const c=${JSON.stringify(rows)};document.body.innerHTML=document.querySelector('.sprite').outerHTML+'<div style="height:630px;padding:64px 76px;background:linear-gradient(#dfe7e3 0 0) top/100% 440px no-repeat,#c9d6d0;display:flex;flex-direction:column;justify-content:space-between"><p style="font:800 82px/1.2 var(--display);letter-spacing:-.03em">${big}</p><div style="display:flex;align-items:end;gap:30px">'+c.map(x=>'<svg class="bundle c'+x+'" style="max-width:225px" viewBox="0 0 120 116"><use href="#bojagi"/></svg>').join('')+'<b style="margin-left:auto;font:800 40px/1 var(--display);color:var(--red)">${rows.length ? '겹침주의' : ''}</b></div></div>'})()`);
  await sleep(300);
  await t.shot(`public/assets/${file}`);
};
const page = async (path, file, w, h, act) => { const t = await open(path, w, h, true); if (act) { await t.js(act); await sleep(1500); } await t.shot(`docs/${file}`); return t; };
const make = async () => {
  const t = await page('/', 'phone-1-first.png', 390, 844);
  const f = await t.js("fetch('/api/family',{method:'POST',body:JSON.stringify({meds:['pressure','blood']})}).then(r=>r.json())");
  await t.js(`fetch('/api/family/${f.id}/given',{method:'POST',body:JSON.stringify({gift:'풀리오 안마기',day:'2026-09'})}).then(r=>r.status)`);
  await Promise.all([page(`/a/${f.ask}`, 'phone-3-parent.png', 390, 844), page(`/f/${f.id}`, 'phone-4-family.png', 390, 844, "document.querySelector('.medline').scrollIntoView()")]);
  await t.js(`fetch('/api/family/${f.id}/delete',{method:'POST',body:'{}'}).then(r=>r.status)`);
};
await Promise.all([
  share('/', 'share.png', '홍삼 사기 전에,<br>부모님 무슨 약 드세요?', [0, 2, 9]),
  share('/', 'share-ask.png', '요즘 매일 드시는 약이<br>있으세요?', []),
  make(),
  page('/m/%EB%8B%B9%EB%87%A8%EC%95%BD', 'phone-2-result.png', 390, 844),
  page('/m/%EB%8B%B9%EB%87%A8%EC%95%BD', 'desktop-1280.png', 1280, 800),
]);
await close();
