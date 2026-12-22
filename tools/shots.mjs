// Share images (public/assets) and README captures (docs). node tools/shots.mjs [base]
import { open, close, sleep } from './cdp.mjs';
const share = async (path, file, big, rows) => {
  const t = await open(path, 1200, 630);
  await t.js(`(()=>{const c=${JSON.stringify(rows)};document.body.innerHTML=document.querySelector('.sprite').outerHTML+'<div style="height:630px;padding:64px 76px;background:linear-gradient(#dfe7e3 0 0) top/100% 440px no-repeat,#c9d6d0;display:flex;flex-direction:column;justify-content:space-between"><p style="font:800 82px/1.2 var(--display);letter-spacing:-.03em">${big}</p><div style="display:flex;align-items:end;gap:30px">'+c.map(x=>'<svg class="bundle c'+x+'" style="max-width:225px" viewBox="0 0 120 116"><use href="#bojagi"/></svg>').join('')+'<b style="margin-left:auto;font:800 40px/1 var(--display);color:var(--red)">겹침주의</b></div></div>'})()`);
  await sleep(300);
  await t.shot(`public/assets/${file}`);
};
const page = async (path, file, w, h) => { const t = await open(path, w, h); await t.shot(`docs/${file}`); };
await Promise.all([
  share('/', 'share.png', '각자 AI에게 물으면,<br>선물이 겹칩니다', [0, 0, 0]),
  share('/', 'share-room.png', '뭘 사는지는 비밀,<br>겹치는지만 확인', [5, 5, 5]),
  share('/', 'share-gift.png', '이 선물,<br>또 누가 사 올까요?', [0, 1, 0]),
  page('/', 'phone-390.png', 390, 844),
  page('/', 'desktop-1280.png', 1280, 800),
]);
await close();
