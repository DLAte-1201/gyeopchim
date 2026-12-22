// Minimal Chrome DevTools client: own headless Chrome, temporary profile, muted, no GPU.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = process.argv[2] || 'http://127.0.0.1:8791';
const chromePath = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = mkdtempSync(join(tmpdir(), 'gift-'));
mkdirSync('tmp', { recursive: true });
const chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
const ws = new WebSocket(wsUrl);
await new Promise((ok) => { ws.onopen = ok; });
let seq = 0;
const waits = new Map();
const events = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { if (!waits.has(m.id)) return; const [ok, no] = waits.get(m.id); waits.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else events.push(m);
};
// Every call has a limit, so a lost answer becomes an error with a name instead of a silent wait.
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const id = ++seq;
  const limit = setTimeout(() => { waits.delete(id); no(new Error(`no answer in 25 s: ${method} ${String(params.expression || '').slice(0, 80)}`)); }, 25000);
  waits.set(id, [(v) => { clearTimeout(limit); ok(v); }, (e) => { clearTimeout(limit); no(e); }]);
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open(path, w, h, own = false, scale = w < 500 ? 2 : 1) {
  const ctx = own ? (await send('Target.createBrowserContext')).browserContextId : undefined;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId: ctx });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  await Promise.all([s('Page.enable'), s('Runtime.enable'), s('Log.enable'), s('Network.enable')]);
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: w < 500 });
  const js = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (cond, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await js(cond).catch(() => false)) return true; return false; };
  const go = async (p) => { await s('Page.navigate', { url: BASE + p }); await until("document.readyState==='complete' && location.href!=='about:blank'"); await js('document.fonts.ready.then(()=>1)'); await sleep(200); };
  const key = async (k, code, text) => { await s('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: code, text }); await s('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code }); };
  const shot = async (file, full) => writeFileSync(file, Buffer.from((await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full, ...(full ? { clip: { x: 0, y: 0, width: w, height: await js('document.documentElement.scrollHeight'), scale: 1 } } : {}) })).data, 'base64'));
  const errors = () => events.filter((e) => e.sessionId === sessionId && (e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))).map((e) => e.params.entry?.text || e.params.exceptionDetails?.exception?.description || 'console');
  if (path) await go(path);
  return { s, js, until, go, key, shot, errors };
}

export async function close(code = 0) {
  await send('Browser.close').catch(() => {});
  await sleep(600);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still hold a file */ }
  process.exit(code);
}
