// Local stand-in for GenRank.com API v2: documented routes, key check and failures, invented names.
// GET /_mode?m=ok|down|slow|limit|newweek switches behaviour; GET /_log lists the calls received.
import http from 'node:http';
import { sampleGet } from '../lib/sample.js';
let mode = 'ok';
let log = [];
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (s, v, h = {}) => { res.writeHead(s, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(v)); };
  if (url.pathname === '/_mode') { mode = url.searchParams.get('m'); return send(200, { mode }); }
  if (url.pathname === '/_log') { const l = log; log = []; return send(200, l); }
  log.push(url.pathname + url.search);
  if (req.headers.authorization !== 'Bearer test-key') return send(401, { error: 'key', code: 'UNAUTHORIZED' });
  if (mode === 'down') return send(503, { error: 'x', code: 'UNAVAILABLE' }, { 'Retry-After': '30' });
  if (mode === 'limit') return send(429, { error: 'x', code: 'RATE_LIMITED' }, { 'Retry-After': '23' });
  if (mode === 'slow') await new Promise((r) => setTimeout(r, 3500));
  try { send(200, sampleGet(url.pathname, url.searchParams)); } catch (e) { send(e.status || 500, { error: 'x', code: e.code }); }
}).listen(8793, '127.0.0.1');
