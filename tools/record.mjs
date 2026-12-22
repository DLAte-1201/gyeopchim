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
setTimeout(() => { note('stopped: over 8 minutes'); ff.kill(); close(1); }, 8 * 60e3).unref();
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
const msg = "document.querySelector('#pickform .msg').textContent";

const sec = (x) => Math.round(x * FPS);
const answered = async (t, text) => { await t.until(`${msg}.includes(${JSON.stringify(text)})`); await sleep(400); };

try {
const a = await phone('/');
await a.frame(sec(3.4));          // the result comes first
await a.tap('#again');
await a.frame(sec(3));
await a.tap('[data-step="1"]');
await a.frame(sec(1.8));
await a.tap('[data-step="-1"]');
await a.frame(sec(1.6));
await a.scrollTo('.others', 14, 34);
await a.frame(sec(6.5));            // which question clashes most
await a.scrollTo('.rare', 150, 44);
await a.frame(sec(2.6));
const pick = await a.js("document.querySelector('[data-take]').dataset.take");
await a.tap('[data-take]');
await sleep(900);
await a.js("document.activeElement.blur()");
await a.scrollTo('#make', 20, 10);
await a.frame(sec(3.4));
await a.type('#mk [name=title]', '엄마 생신');
await a.js("document.querySelector('#mk').day.value = new Date(Date.now()+12*864e5).toISOString().slice(0,10)");
await a.frame(sec(0.8));
await a.tap('#mk button');
await a.until("location.pathname.startsWith('/r/') && document.readyState==='complete' && document.querySelector('#pickform')");
await a.js('document.fonts.ready.then(()=>1)');
await a.ready();
await a.frame(sec(3.4));
const room = await a.js('location.pathname');
const top = await a.js("JSON.parse(document.querySelector('#state').textContent).rows[0].name");
await a.scrollTo('#pickform', 150, 18);
await a.type('#pickform [name=nick]', '첫째');
await a.tap('#pickform button');
await answered(a, '안 겹쳐요');
await a.frame(sec(2.2));

const turn = async (nick, gift) => { // another person's phone
  const t = await phone(room);
  await t.frame(sec(1.2));
  await t.scrollTo('#pickform', 150, 18);
  await t.type('#pickform [name=nick]', nick);
  await t.type('#pickform [name=gift]', gift);
  await t.tap('#pickform button');
  return t;
};
const b = await turn('둘째', top);
await answered(b, '안 겹쳐요');
await b.frame(sec(3.4));

const c = await turn('막내', `${pick} 스카프`);
await answered(c, '이미 누가');
await c.frame(sec(4));
await c.js("document.querySelector('#pickform').gift.value=''");
await c.type('#pickform [name=gift]', '가족사진 액자');
await c.tap('#pickform button');
await answered(c, '안 겹쳐요');
await c.frame(sec(1.6));
await c.scrollTo('h1', 90, 24);
await c.frame(sec(3));

} catch (e) { note(e.stack); ff.kill(); await close(1); }
note('encode');
ff.stdin.end();
await encoded;
console.log(`frames=${frames} seconds=${(frames / FPS).toFixed(1)}`);
await close();
