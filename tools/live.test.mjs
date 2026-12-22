// Live-key path against tools/mock-api.mjs: refresh, reuse, failure pages. Starts and stops its own servers.
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
const state = 'tmp/live-state';
rmSync(state, { recursive: true, force: true });
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const sh = { shell: true, stdio: 'ignore' };
execFileSync(npx, ['--yes', 'wrangler', 'd1', 'execute', 'gyeopchim', '--local', '--persist-to', state, '--file', 'schema.sql'], sh);
const api = spawn(process.execPath, ['tools/mock-api.mjs'], { stdio: 'inherit' });
const site = spawn(npx, ['--yes', 'wrangler', 'pages', 'dev', '--port', '8792', '--persist-to', state, '--binding', 'GENRANK_API_KEY=test-key', 'GENRANK_BASE=http://127.0.0.1:8793'], sh);
const at = (p) => fetch(`http://127.0.0.1:8792${p}`).then(async (r) => ({ status: r.status, retry: r.headers.get('Retry-After'), text: await r.text() }));
const mock = (p) => fetch(`http://127.0.0.1:8793${p}`).then((r) => r.json());
let bad = 0;
const expect = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${note}`); };
try {
  for (let i = 0; i < 100; i++) { try { await at('/robots.txt'); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  await mock('/_mode?m=down'); await mock('/_log');
  let r = await at('/');
  expect('API down with nothing kept: 503 page with retry', r.status === 503 && r.text.includes('다시 받기') && r.retry === '30', `${r.status} retry=${r.retry}`);
  await mock('/_mode?m=limit');
  r = await at('/');
  expect('rate limit: page tells the wait', r.status === 503 && r.text.includes('23초'));
  await mock('/_mode?m=ok'); await mock('/_log');
  r = await at('/');
  const first = await mock('/_log');
  expect('live page has the result and no sample label', r.status === 200 && r.text.includes('id="table"') && !r.text.includes('예시 데이터'));
  expect('calls of the first visit', first.length > 0 && first.length < 50, `n=${first.length}`);
  for (let i = 0; i < 6; i++) { await at('/'); await new Promise((ok) => setTimeout(ok, 700)); }
  await mock('/_log');
  await Promise.all([at('/'), at('/'), at('/')]);
  expect('kept answers are reused', (await mock('/_log')).length === 0);
  await mock('/_mode?m=down');
  r = await at('/');
  expect('API down with a kept copy: page still works', r.status === 200);
  expect('key never reaches the page', !(await at('/')).text.includes('test-key') && !(await at('/assets/app.js')).text.includes('test-key'));
} finally {
  api.kill();
  if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(site.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } } else site.kill();
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
