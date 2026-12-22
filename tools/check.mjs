// Browser check over the Chrome DevTools protocol. node tools/check.mjs [base]
import { open, sleep, close } from './cdp.mjs';

const results = [];
const expect = (name, ok, note = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${note !== '' ? ` | ${note}` : ''}`); };

const wide = 'document.documentElement.scrollWidth - innerWidth';
const names = (sel) => `[...document.querySelectorAll('${sel} [data-k] b')].map(b=>b.textContent).join()`;

async function layout() {
  await Promise.all([[390, 844], [320, 640], [1280, 800]].map(async ([w, h]) => {
    const t = await open('/', w, h);
    expect(`home ${w}px no sideways scroll`, (await t.js(wide)) <= 0, await t.js(wide));
    await t.shot(`tmp/home-${w}.png`);
    await t.shot(`tmp/home-${w}-full.png`, true);
    if (w === 390) {
      const small = await t.js("[...document.querySelectorAll('button,.main,#meds a,select,input:not([type=hidden])')].filter(e=>e.getBoundingClientRect().height<44).map(e=>e.textContent.slice(0,12)).join()");
      expect('touch targets at least 44px', small === '', small);
      const y = await t.js("document.querySelector('#table li:last-child').getBoundingClientRect().bottom - (document.querySelector('.notice')?.offsetHeight || 0)"); // the sample banner is not on the live site
      expect('question, answers and gifts fit the first phone screen', y <= 844, Math.round(y));
    }
    await t.js("document.querySelector('[data-med=diabetes]').click()");
    await sleep(1500);
    expect(`${w}px one tap sets 홍삼 aside`, (await t.js(names('.aside'))).includes('홍삼'), await t.js(names('.aside')));
    expect(`${w}px official sentence is shown`, (await t.js("document.querySelector('#quotes').textContent")).includes('당뇨치료제 및 혈액 항응고제 복용 시 섭취에 주의'));
    expect(`${w}px result no sideways scroll`, (await t.js(wide)) <= 0);
    await t.shot(`tmp/med-${w}.png`);
    await t.shot(`tmp/med-${w}-full.png`, true);
    expect(`home ${w}px console clean`, t.errors().length === 0, t.errors().join(' ; '));
  }));
}

async function family() {
  const a = await open('/', 390, 844, true);
  for (const med of ['pressure', 'blood', 'lipid']) {
    const b = `document.querySelector('[data-med=${med}]')`;
    await a.js(`${b}.focus()`); await a.key('Enter', 13, '\r');
    expect(`${med}: keyboard sets something aside`, await a.until("document.querySelector('.aside li')"), await a.js(names('.aside')));
    await a.js(`${b}.click()`);
  }
  await a.js("document.querySelector('#unknown').click()");
  expect('"몰라요" opens the family page', await a.until("location.pathname.startsWith('/f/') && document.querySelector('#askparent')"));
  await sleep(400);
  await a.shot('tmp/family-wait-390.png', true);
  const st = JSON.parse(await a.js("document.querySelector('#state').textContent"));
  const p = await open(`/a/${st.ask}`, 390, 844, true);
  const words = await p.js("document.documentElement.outerHTML.replace(/<script type=.module[^]*/,'')");
  expect('the parent page never mentions a gift', !/선물|홍삼|겹침주의/.test(words));
  expect('the parent page does not hold the family address', !words.includes(st.id));
  expect('parent page no sideways scroll', (await p.js(wide)) <= 0);
  await p.shot('tmp/ask-390.png', true);
  await p.js("document.querySelector('#answer').requestSubmit()");
  expect('empty answer is explained', (await p.js("document.querySelector('.msg').textContent")).includes('하나 이상'));
  await p.js("document.querySelector('input[value=none]').click();document.querySelector('input[value=diabetes]').click()");
  expect('"안 먹어요" stands alone', (await p.js("[...document.querySelectorAll('input:checked')].map(i=>i.value).join()")) === 'diabetes');
  await p.js("document.querySelector('#answer').requestSubmit()");
  expect('parent is thanked', await p.until("document.body.textContent.includes('잘 받았어요')"));
  expect('the family page changes by itself', await a.until("document.querySelector('.medline')?.textContent.includes('당뇨약')", 12000));
  await a.until("document.readyState==='complete'");
  expect('홍삼 is set aside for this family', (await a.js(names('.aside'))).includes('홍삼'));
  await a.js("(()=>{const f=document.querySelector('#give');f.gift.value='<b>풀리오 안마기</b>';f.requestSubmit()})()");
  expect('a given gift is kept and marked on the table', await a.until("document.querySelector('.given li') && document.querySelector('[data-k=massager] em')?.textContent.includes('드림')"));
  expect('written text stays text', (await a.js("document.querySelector('.given li b').textContent")) === '<b>풀리오 안마기</b>');
  await a.until("document.readyState==='complete' && document.querySelector('#set')");
  await sleep(300);
  await a.js("(()=>{const f=document.querySelector('#set');f.label.value='엄마';f.birthday.value='05-21';f.requestSubmit()})()");
  expect('birthday joins the family days', await a.until("document.querySelector('.days').textContent.includes('생신') && document.querySelector('h1').textContent.includes('엄마')"));
  await a.shot('tmp/family-390.png', true);
  expect('family page no sideways scroll', (await a.js(wide)) <= 0);
  const ics = (await a.js("fetch(location.pathname+'.ics').then(r=>r.text())")).replace(/\r\n /g, '');
  expect('calendar feed holds the days and the given gift', ics.includes('설날') && ics.includes('생신') && ics.includes('풀리오') && ics.includes('VALARM'));
  expect('calendar link subscribes', (await a.js("document.querySelector('#feed').href")).startsWith('webcal://'));
  const head = await a.js("fetch(location.pathname).then(r=>r.headers.get('X-Robots-Tag'))");
  expect('family page is kept out of search', head === 'noindex');
  const bad = await a.js(`fetch('/api/family/${st.id}/given',{method:'POST',body:JSON.stringify({gift:'x',day:'2099-01'})}).then(r=>r.status)`);
  expect('a future month is refused', bad === 400);
  await sleep(300);
  await a.js("document.querySelector('[data-n]').click()");
  expect('a given gift can be removed', await a.until("document.querySelector('.given') && !document.querySelector('.given li') && document.readyState==='complete'"));
  const gone = await a.js(`fetch('/api/family/${st.id}/delete',{method:'POST',body:'{}'}).then(()=>fetch('/f/${st.id}')).then(r=>r.status)`);
  expect('delete removes the page', gone === 404);
  expect('family console clean', a.errors().filter((e) => !/40[04]/.test(e)).length + p.errors().length === 0, [...a.errors(), ...p.errors()].join(' ; '));
}

async function pages() {
  const t = await open('/', 390, 844);
  const list = ['/', '/m/당뇨약', '/g/products-best-general-2', '/i/홍삼'];
  const metas = await t.js(`Promise.all(${JSON.stringify(list)}.map(p=>fetch(p).then(r=>r.text()).then(h=>{const d=new DOMParser().parseFromString(h,'text/html');return {title:d.title,desc:d.querySelector('[name=description]').content,text:d.querySelector('main').textContent.replace(/\\s+/g,'').length,src:d.querySelectorAll('main a[href*="genrank.com/ko-kr/"]').length,gov:d.querySelectorAll('main a[href*="mfds.go.kr"]').length,week:/20\\d\\d-\\d\\d-\\d\\d/.test(d.querySelector('main').textContent),faq:!!d.querySelector('[type="application/ld+json"]')&&JSON.stringify(JSON.parse(d.querySelector('[type="application/ld+json"]').textContent)).includes('FAQPage')}})))`);
  expect('each page has its own title and description', new Set(metas.map((m) => m.title)).size === 4 && new Set(metas.map((m) => m.desc)).size === 4);
  for (const m of metas) expect(`first HTML: ${m.title.slice(0, 26)}`, m.text > 100 && m.src > 0 && m.week && m.faq, `chars=${m.text} genrank=${m.src} mfds=${m.gov}`);
  const map = await t.js("fetch('/sitemap.xml').then(r=>r.text()).then(x=>Promise.all([...x.matchAll(/<loc>([^<]+)/g)].map(m=>fetch(new URL(m[1]).pathname).then(r=>r.status)))).then(a=>JSON.stringify([a.length,a.filter(s=>s!==200).length]))");
  expect('every sitemap address opens', JSON.parse(map)[1] === 0 && JSON.parse(map)[0] > 20, map);
  await Promise.all(list.slice(2).map(async (p, n) => { const x = await open(p, 390, 844); expect(`${p} no sideways scroll`, (await x.js(wide)) <= 0); await x.shot(`tmp/page${n}-390.png`, true); }));
  await t.go('/nothing');
  expect('404 page', (await t.js('document.body.textContent')).includes('없는 주소'));
  const s = await open('/', 390, 844);
  await s.s('Network.emulateNetworkConditions', { offline: false, latency: 3500, downloadThroughput: 5e4, uploadThroughput: 5e4 });
  await s.js("document.querySelector('#save').click()");
  expect('slow answer is announced', await s.until("!document.querySelector('#toast').hidden && document.querySelector('#toast').textContent.includes('오래')", 3400));
  await s.until("location.pathname.startsWith('/f/')", 15000);
  await s.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await s.js("fetch('/api/family/'+location.pathname.split('/')[2]+'/delete',{method:'POST',body:'{}'}).then(r=>r.status)").catch(() => {});
  const o = await open('/', 390, 844);
  await o.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await o.js("document.querySelector('#save').click()");
  expect('lost connection is announced', await o.until("document.querySelector('#toast').textContent.includes('보내지 못했어요')"));
}

const done = await Promise.allSettled([layout(), family(), pages()]);
for (const d of done) if (d.status === 'rejected') expect('check ran to the end', false, d.reason.stack);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await close(results.every(Boolean) ? 0 : 1);
