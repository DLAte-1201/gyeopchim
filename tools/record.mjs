// Records real use of the site as docs/demo.mp4 (1080x1920, 30 fps). node tools/record.mjs [base]
// The page is really operated. Time is stepped frame by frame, so motion is even on any computer.
import { spawn } from 'node:child_process';
import { open, sleep, close } from './cdp.mjs';

const FPS = 30;
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'docs/demo.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
const encoded = new Promise((ok) => ff.on('close', ok));
let frames = 0;
const began = Date.now();
const note = (text) => console.log(`${((Date.now() - began) / 1000).toFixed(0)}s frame=${frames} ${text}`);
setTimeout(() => { note("stopped: over 8 minutes"); ff.kill(); close(1); }, 8 * 60e3).unref();
process.on('unhandledRejection', (e) => { note(e.stack); ff.kill(); close(1); });

const STEP = `window.__step = (ms) => { for (const a of document.getAnimations()) { if (a.__t === undefined) { a.pause(); a.__t = 0; } a.__t += ms; const end = a.effect.getComputedTiming().endTime; if (a.__t >= end) a.finish(); else a.currentTime = a.__t; } };
window.__dot = (x, y, s) => { let d = document.querySelector('#tapdot'); if (!d) { d = document.createElement('div'); d.id = 'tapdot'; d.style.cssText = 'position:fixed;z-index:99;width:44px;height:44px;margin:-22px;border-radius:50%;background:rgb(23 33 29 / .32);pointer-events:none'; document.body.append(d); } d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.transform = 'scale(' + s + ')'; d.style.opacity = s ? 1 : 0; };`;

async function phone(path) {
  const t = await open(path, 405, 720, true, 8 / 3);
  const frame = async (n = 1) => {
    let still = null;
    for (let i = 0; i < n; i++) {
      if (!still) {
        await t.js(`__step(${1000 / FPS})`);
        const { data } = await t.s('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true });
        const shot = Buffer.from(data, 'base64');
        if (await t.js('document.getAnimations().length === 0')) still = shot; // nothing moves: the same picture is held
        if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
      } else if (!ff.stdin.write(still)) await new Promise((r) => ff.stdin.once('drain', r));
      frames++;
    }
  };
  const ready = () => t.js(STEP + "document.querySelectorAll('.notice').length");
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const scrollTo = async (sel, top, n = 26) => {
    const [from, to] = await t.js(`[scrollY, Math.max(0, Math.min(document.documentElement.scrollHeight-innerHeight, scrollY + document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top - ${top}))]`);
    for (let i = 1; i <= n; i++) { await t.js(`scrollTo(0, ${from + (to - from) * ease(i / n)})`); await frame(); }
  };
  const tap = async (sel) => {
    note(`tap ${sel}`);
    const [x, y] = await t.js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    for (const s of [0.5, 0.85, 1, 0.8]) { await t.js(`__dot(${x},${y},${s})`); await frame(); }
    for (const type of ['mousePressed', 'mouseReleased']) await t.s('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    for (const s of [0.6, 0.3, 0]) { await t.js(`window.__dot && __dot(${x},${y},${s})`).catch(() => {}); if (await t.js('!!window.__step')) await frame(); }
  };
  const type = async (sel, text) => { await tap(sel); for (const c of text) { await t.s('Input.insertText', { text: c }); await frame(3); } await frame(6); };
  await ready();
  return { ...t, frame, ready, scrollTo, tap, type };
}
const sec = (x) => Math.round(x * FPS);
// Captions are drawn over the page for the film only.
const cap = (t, text, top = false) => t.js(`(()=>{let c=document.querySelector('#cap');if(!c){c=document.createElement('p');c.id='cap';document.body.append(c)}c.style.cssText='position:fixed;z-index:98;left:0;right:0;${top ? 'top:0' : 'bottom:0'};margin:0;padding:16px 20px 18px;background:#17211d;color:#fff;font:800 25px/1.35 var(--display);letter-spacing:-.02em;word-break:keep-all;text-align:center';c.innerHTML=${JSON.stringify(text)};c.hidden=!c.innerHTML})()`);
// A full-screen card built from the numbers on the page.
const card = async (t, html) => t.js(`(()=>{document.querySelector('#card')?.remove();if(!${JSON.stringify(html)})return;const c=document.createElement('div');c.id='card';c.style.cssText='position:fixed;z-index:97;inset:0;background:var(--ground);display:flex;flex-direction:column;justify-content:center;padding:0 26px;font:800 33px/1.3 var(--display);letter-spacing:-.03em;word-break:keep-all';c.innerHTML=${JSON.stringify(html)};document.body.append(c)})()`);
const big = (n, red) => `<span style="display:block;font-size:190px;line-height:1;letter-spacing:-.06em;${red ? 'color:var(--red)' : ''}">${n}</span>`;

try {
const a = await phone('/');
const [ginseng, drug] = await a.js("[...document.querySelectorAll('.two dd')].map(d=>d.textContent)");
const total = await a.js("document.querySelector('.two p').textContent.match(/(\\d+)개/)[1]");
await card(a, `AI에게 부모님 선물을<br>물었습니다. 답 ${total}개.${big(ginseng)}개가 홍삼.`);
await a.frame(sec(2.2));
await card(a, `그 홍삼과 함께<br>조심할 약을 말한 답은${big(drug, true)}개.`);
await a.frame(sec(3));
await card(a, '');
await cap(a, '사기 전에, 이것만 누르세요.');
await a.frame(sec(1.6));
await a.tap('[data-med=diabetes]');
await cap(a, '아버지는 당뇨약');
await a.frame(sec(3));
await cap(a, '식약처가 적어 둔 문장 그대로');
await a.scrollTo('#quotes', 10, 30);
await a.frame(sec(4));
await cap(a, '같은 AI에게<br>“중장년 영양제”를 물으면?');
await a.scrollTo('.fact', 6, 40);
await a.frame(sec(2.4));
await cap(a, '약 이름을 말합니다.<br>부모님 선물 답에서는 0개.');
await a.scrollTo('.fact table', 40, 24);
await a.frame(sec(4.6));
await cap(a, '무슨 약을 드시는지 모른다면');
await a.js("document.querySelector('[data-med=diabetes]').click()");
await a.scrollTo('h1', 60, 34);
await a.frame(sec(1.4));
await a.tap('#unknown');
await a.until("location.pathname.startsWith('/f/') && document.readyState==='complete' && document.querySelector('#askparent')");
await a.js('document.fonts.ready.then(()=>1)');
await a.ready();
await a.js('window.confirm=()=>true');
const st = JSON.parse(await a.js("document.querySelector('#state').textContent"));
await cap(a, '선물 얘기 없이 여쭤봅니다.');
await a.scrollTo('.wait', 60, 20);
await a.frame(sec(2.2));

const p = await phone(`/a/${st.ask}`); // the parent's phone
await cap(p, '어머니 휴대폰');
await p.frame(sec(3));
await p.tap('input[value=pressure]');
await p.frame(sec(0.5));
await p.tap('input[value=blood]');
await p.frame(sec(0.9));
await p.scrollTo('#answer .main', 420, 16);
await p.tap('#answer .main');
await p.until("document.body.textContent.includes('잘 받았어요')");
await p.frame(sec(1.6));

await a.until("document.querySelector('.medline') && document.readyState==='complete'", 15000);
await a.js('document.fonts.ready.then(()=>1)');
await a.ready();
await cap(a, '내 화면이 저절로 바뀝니다.');
await a.scrollTo('.medline', 40, 14);
await a.frame(sec(3.6));
await cap(a, '드린 선물은 적어 두면');
await a.scrollTo('.given', 20, 26);
await a.type('#give [name=gift]', '풀리오 안마기');
await a.tap('#give button');
await a.until("document.querySelector('.given li') && document.readyState==='complete'");
await a.js('document.fonts.ready.then(()=>1)');
await a.ready();
await cap(a, '다음 명절에 겹치지 않게');
await a.scrollTo('[data-k=massager]', 260, 10);
await a.frame(sec(3));
await cap(a, '설 열흘 전, 달력이 먼저 알려 줍니다.');
await a.scrollTo('.days', 40, 34);
await a.frame(sec(3.2));
await cap(a, '');
await card(a, `<span style="font-size:58px;color:var(--red)">겹침주의</span>선물이 약과<br>겹치지 않게<span style="margin-top:34px;font:600 19px/1.6 var(--text);letter-spacing:0">gyeopchim.pages.dev<br>AI 답: GenRank.com<br>주의 문장: 식품의약품안전처</span>`);
await a.frame(sec(3));
await a.js(`fetch('/api/family/${st.id}/delete',{method:'POST',body:'{}'}).then(r=>r.status)`);
} catch (e) { note(e.stack); ff.kill(); await close(1); }
note('encode');
ff.stdin.end();
await encoded;
console.log(`frames=${frames} seconds=${(frames / FPS).toFixed(1)}`);
await close();
