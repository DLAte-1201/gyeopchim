// Browser check over the Chrome DevTools protocol. node tools/check.mjs [base]
import { open, sleep, close } from './cdp.mjs';

const results = [];
const expect = (name, ok, note = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${note !== '' ? ` | ${note}` : ''}`); };

const wide = 'document.documentElement.scrollWidth - innerWidth';

async function layout() {
  await Promise.all([[390, 844], [320, 640], [1280, 800]].map(async ([w, h]) => {
    const t = await open('/', w, h);
    expect(`home ${w}px no sideways scroll`, (await t.js(wide)) <= 0, await t.js(wide));
    await t.shot(`tmp/home-${w}.png`);
    await t.shot(`tmp/home-${w}-full.png`, true);
    if (w === 390) {
      const small = await t.js("[...document.querySelectorAll('button,.main,.do a,select,input:not([type=hidden])')].filter(e=>e.getBoundingClientRect().height<44).map(e=>e.textContent.slice(0,12)).join()");
      expect('touch targets at least 44px', small === '', small);
      const y = await t.js("document.querySelector('.verdict').getBoundingClientRect().bottom");
      expect('result visible on the first phone screen', y <= 844, Math.round(y));
      await t.js("document.querySelector('[data-step=\"1\"]').click()");
      expect('one more person changes the result', (await t.js("document.querySelector('#n').textContent+document.querySelectorAll('#stage li').length")) === '4명4');
      for (let i = 0; i < 6; i++) await t.js("document.querySelector('[data-step=\"1\"]').click()");
      await sleep(1600);
      expect('10 people fit', (await t.js(wide)) <= 0, await t.js("document.querySelectorAll('#stage li').length"));
      await t.shot('tmp/home-390-ten.png');
    }
    expect(`home ${w}px console clean`, t.errors().length === 0, t.errors().join(' ; '));
  }));
}

async function rooms() {
  const a = await open('/', 390, 844, true);
  // Keyboard only: reach the form, fill it, submit.
  await a.js("document.querySelector('#again').focus()");
  await a.key('Enter', 13, '\r');
  await sleep(200);
  expect('Enter replays the gathering', (await a.js("document.querySelector('#round').textContent.length")) > 0);
  // The link beside the result jumps over the lists: Tab, Enter, then a few Tabs.
  await a.key('Tab', 9);
  await a.key('Enter', 13, '\r');
  await sleep(200);
  let steps = 0;
  while ((await a.js('document.activeElement.name')) !== 'title' && steps++ < 6) await a.key('Tab', 9);
  expect('Tab reaches the room form', steps < 6, `${steps} tabs`);
  expect('focus is visible', (await a.js("getComputedStyle(document.activeElement).outlineStyle")) === 'solid');
  await a.s('Input.insertText', { text: '엄마 생신' });
  await a.js("document.querySelector('#mk').day.value = new Date(Date.now()+12*864e5).toISOString().slice(0,10)");
  await a.key('Enter', 13, '\r');
  expect('room opens', await a.until("location.pathname.startsWith('/r/')"));
  await a.until("document.querySelector('#pickform') && document.readyState==='complete'");
  await sleep(300);
  const room = await a.js('location.pathname');
  const fill = (t, nick, gift) => t.js(`(()=>{const f=document.querySelector('#pickform');f.nick.value=${JSON.stringify(nick)};f.gift.value=${JSON.stringify(gift)};f.gift.dispatchEvent(new Event('input'));f.requestSubmit()})()`);
  const msg = "document.querySelector('#pickform .msg').textContent";
  const top = await a.js("JSON.parse(document.querySelector('#state').textContent).rows[0].name");
  await fill(a, '첫째', top);
  expect('first pick is kept', await a.until(`${msg}.includes('안 겹쳐요')`), await a.js(msg));
  expect('an obvious gift is flagged from AI answers', (await a.js("document.querySelector('#warn').textContent")).includes('맨 먼저'));
  const b = await open(room, 390, 844, true);
  await fill(b, '둘째', `${top} 세트`);
  expect('second person is told only that it clashes', await b.until(`${msg}.includes('이미 누가')`), await b.js(msg));
  const src = await b.js("fetch(location.pathname).then(r=>r.text())");
  expect('page never leaks who chose', !src.includes('첫째'));
  await sleep(600);
  await b.shot('tmp/room-390.png', true);
  await fill(b, '둘째', '찻잔');
  expect('another gift is accepted', await b.until(`${msg}.includes('안 겹쳐요')`));
  expect('count is updated', await b.until("document.querySelector('#chosen').textContent.includes('3명 중 2명')"), await b.js("document.querySelector('#chosen').textContent"));
  await a.go(room);
  expect('own pick returns on the next visit', await a.until(`${msg}.includes(${JSON.stringify(top)})`), await a.js(msg));
  const ics = await a.js("fetch(location.pathname+'.ics').then(r=>r.text())");
  expect('calendar file', ics.includes('BEGIN:VALARM') && ics.includes(room));
  // Same gift from two people at the same moment.
  const race = await a.js(`Promise.all(['x','y'].map(c=>fetch('/api'+location.pathname.replace('/r/','/rooms/')+'/pick',{method:'POST',body:JSON.stringify({token:c.repeat(20),nick:c,gift:'동시선물'})}).then(r=>r.json()))).then(r=>JSON.stringify(r))`);
  expect('simultaneous picks: one accepted, one clash', race.includes('"ok"') && race.includes('"clash"'), race);
  const lock = await a.js(`(async()=>{let last;for(let i=0;i<16;i++)last=await(await fetch('/api'+location.pathname.replace('/r/','/rooms/')+'/pick',{method:'POST',body:JSON.stringify({token:'z'.repeat(20),nick:'z',gift:'동시선물'})})).json();return JSON.stringify(last)})()`);
  expect('guessing locks the room', lock.includes('tries'), lock);
  const bad = await a.js(`fetch('/api/rooms',{method:'POST',body:JSON.stringify({title:'<img src=x>',day:'2020-01-01'})}).then(async r=>r.status+(await r.text()))`);
  expect('past date refused', bad.startsWith('400'), bad);
  expect('room console clean', a.errors().filter((e) => !e.includes('400')).length + b.errors().length === 0, [...a.errors(), ...b.errors()].join(' ; '));
}

async function pages() {
  const t = await open('/', 390, 844);
  const topic = await t.js("document.querySelector('.others a').getAttribute('href')");
  const gift = await t.js("document.querySelector('.firsts a').getAttribute('href')");
  await t.go(topic);
  await t.shot('tmp/topic-390.png', true);
  const metas = await t.js(`Promise.all(['/','${topic}','${gift}'].map(p=>fetch(p).then(r=>r.text()).then(h=>{const d=new DOMParser().parseFromString(h,'text/html');return {title:d.title,desc:d.querySelector('[name=description]').content,og:d.querySelector('[property="og:image"]').content,text:d.querySelector('main').textContent.replace(/\\s+/g,'').length,src:d.querySelectorAll('main a[href*="genrank.com/ko-kr/"]').length,week:/20\\d\\d-\\d\\d-\\d\\d/.test(d.querySelector('main').textContent)}})))`);
  expect('each page has its own title and description', new Set(metas.map((m) => m.title)).size === 3 && new Set(metas.map((m) => m.desc)).size === 3);
  for (const m of metas) expect(`first HTML: ${m.title.slice(0, 24)}`, m.text > 100 && m.src > 0 && m.week, `chars=${m.text} genrankLinks=${m.src}`);
  await t.go(gift);
  await t.shot('tmp/gift-390.png', true);
  await t.go('/nothing');
  expect('404 page', (await t.js('document.body.textContent')).includes('없는 주소'));
  // Slow network: the page says so while a request is pending.
  const s = await open('/', 390, 844);
  await s.s('Network.emulateNetworkConditions', { offline: false, latency: 3500, downloadThroughput: 5e4, uploadThroughput: 5e4 });
  await s.js("(()=>{const f=document.querySelector('#mk');f.title.value='느린 방';f.day.value=new Date(Date.now()+864e5*3).toISOString().slice(0,10);f.requestSubmit()})()");
  expect('slow answer is announced', await s.until("!document.querySelector('#toast').hidden && document.querySelector('#toast').textContent.includes('오래')", 3400));
  await s.until("location.pathname.startsWith('/r/')", 15000);
  const o = await open('/', 390, 844);
  await o.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await o.js("(()=>{const f=document.querySelector('#mk');f.title.value='끊긴 방';f.day.value=new Date(Date.now()+864e5*3).toISOString().slice(0,10);f.requestSubmit()})()");
  expect('lost connection is announced', await o.until("document.querySelector('#mk .msg').textContent.includes('보내지 못했어요')"));
}

const done = await Promise.allSettled([layout(), rooms(), pages()]);
for (const d of done) if (d.status === 'rejected') expect('check ran to the end', false, d.reason.stack);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await close(results.every(Boolean) ? 0 : 1);
