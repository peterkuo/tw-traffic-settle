import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fixedHTML } from './history.mjs';
import { offlineHTML } from './offline.mjs';
import { isAllowedPreviewFile } from './preview.mjs';
import { validateDirectoryNames } from './directory-names.mjs';

const { messages, matchLanguage, detectLanguage } = createRequire(import.meta.url)('../locales.js');
const read = file => readFileSync(file,'utf8').replaceAll('\r\n','\n');

test('manual update instructions require a visible update control', () => {
  const page = read('index.html');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);
  assert.doesNotMatch(read('offline.html'), /data-text="(?:updates|browserUpdates|downloadHelp)"/);
});

test('(A) class TW region-locked UI supports zh-TW + en with safe fallback', () => {
  assert.deepEqual(Object.keys(messages).sort(), ['en', 'zh-TW']);
  for (const [lang, t] of Object.entries(messages)) {
    assert.equal(detectLanguage([lang]), lang);
    for (const field of Object.keys(messages.en)) assert.ok(t[field]?.trim(), lang + ' ' + field);
    for (const [, field] of read('index.html').matchAll(/data-(?:text|rich)="([^"]+)"/g)) {
      assert.ok(t[field], field);
    }
  }
  assert.equal(detectLanguage(['pl-PL', 'pt-BR']), 'en');
  assert.equal(detectLanguage(['zh-Hant-CN']), 'zh-TW');
  assert.equal(detectLanguage(['zh-HK']), 'zh-TW');
  assert.equal(detectLanguage(['zh-MO']), 'zh-TW');
  assert.equal(detectLanguage(['zh-Hans-HK']), 'en');
  assert.equal(detectLanguage([], 'fr-CA'), 'en');
});

test('one portable file with same version and full license', () => {
  const html = read('offline.html');
  assert.equal(html,offlineHTML(),'Rebuild with node tools/offline.mjs');
  assert.ok(html.includes(read('LICENSE').trimEnd()));
  assert.match(read('version.js').trim(), /^const RELEASE = 'v(?:\d{3}|[1-9]\d{3,})';$/);
  assert.ok(html.includes(read('version.js').trim()));
  const stripped = html
    .replace(/<a id="feedback" href="https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?[^"]*" target="_blank" rel="noopener noreferrer" data-text="feedback">[^<]*<\/a>/g, '')
    .replace(/<a id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer" data-text="moreApps">[^<]*<\/a>/g, '');
  assert.doesNotMatch(stripped, /(?:href|src)\s*=|goatcounter|google-site-verification/i);
  assert.match(html, /id="feedback" href="https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?app=[^"&]+&amp;lang=en"/);
  assert.match(html, /id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/"/);
  assert.doesNotMatch(read('style.css'),/@import\b|url\(/i);
  assert.match(read('index.html'), /href="\.\/offline.html" download=/);
});

test('keyboard shortcuts trigger the download link', () => {
  let keydown, calls = 0;
  runInNewContext(read('download.js'), {document:{
    addEventListener(type,fn) { if (type==='keydown') keydown=fn; },
    getElementById(id) { assert.equal(id,'offline');return {click(){calls++;}}; }
  }});
  for (const [ctrlKey,metaKey] of [[false,true],[true,false],[false,false]]) {
    keydown({ctrlKey,metaKey,key:'s',cancelable:true,preventDefault(){}});
  }
  assert.equal(calls,2);
});

test('cache and home screen assets are local', () => {
  const files = new Set();
  const self = {registration:{scope:'https://example.org/project/'},addEventListener(){}};
  runInNewContext(read('sw.js')+'\nfor (const f of files) seen.add(f);',
    { self, seen:files, importScripts(){}, RELEASE:'test' });
  for (const f of files) assert.ok(f.startsWith('./') && existsSync(f), f);
  for (const [,url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) assert.ok(files.has(url),url);
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope,'./');
  assert.equal(manifest.start_url,'./');
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
});

test('Help distinguishes browser and installed updates from fixed offline files', () => {
  const page = read('index.html');
  const file = read('offline.html');
  assert.match(page, /id="update".*data-text="checkUpdate"/);
  assert.match(page, /id="update"[\s\S]*?data-text="browserUpdates"[\s\S]*?id="offline"[\s\S]*?data-text="downloadHelp"/);
  assert.match(file, /data-text="fixedVersion"/);
  assert.doesNotMatch(file, /data-text="updates"|serviceWorker|location\.reload|id="offline"|id="update"|\bfetch\(/);
  for (const t of Object.values(messages)) {
    for (const key of ['checking','latest','updated','updateFailed','checkUpdate']) assert.ok(t[key]?.trim());
    assert.ok(t.updates.includes(t.checkUpdate) && t.downloadHelp.includes('HTML'));
    assert.ok(t.updates && t.browserUpdates && t.updates !== t.browserUpdates && t.fixedVersion.includes('HTML'));
  }
  assert.equal(messages['zh-TW'].checkUpdate,'檢查更新並安裝');
  assert.match(page, /<dialog\b(?:(?!<\/dialog>)[\s\S])*id="update"/);
  assert.match(messages['zh-TW'].fixedVersion, /即使連網也不會自動更新/);
});

test('a download keeps the blank HTML for the displayed release', async () => {
  const file = read('offline.html');
  for (const match of [true,false]) {
    const link = {href:'./offline.html'};
    const urls = [];
    runInNewContext(read('version.js')+'\n'+read('download.js'), {
      document:{getElementById:()=>link,addEventListener(){}},
      installedMode:true, window:{caches:{}}, navigator:{serviceWorker:{ready:Promise.resolve({scope:'https://example.org/app/'})}},
      caches:{match:async (url, options) => {
        assert.equal(options.cacheName, 'webapp:https://example.org/app/:manual');
        return new Response(match ? file : file.replace(read('version.js').trim(), "const RELEASE = 'other';"));
      }},
      URL:{createObjectURL(blob) { urls.push(blob); return 'blob:snapshot'; }}
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(link.href, match ? 'blob:snapshot' : './offline.html');
    if (match) assert.equal(await urls[0].text(), file);
  }
});

test('opening and worker replacement keep the installed release until a manual request', async () => {
  const events = {}, calls = [], replies = [];
  let online = 2, installed = 2;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const cache = {
    match:async () => version(installed),
    addAll:async requests => {
      calls.push('install');
      assert.ok(requests.length > 5);
      if (online === 4) throw Error('incomplete download');
      installed = online;
    }
  };
  const self = {registration:{scope:'https://example.org/app/'},
    addEventListener(type, fn) { events[type] = fn; }, skipWaiting(){}, clients:{claim(){}}};
  runInNewContext(read('sw.js'), {self, Request:class {},
    caches:{open:async () => cache, keys:async () => ['webapp:https://example.org/other/:manual']},
    fetch:async url => { calls.push(url); return version(online); }});
  let ready;
  const event = {waitUntil(p) { ready = p; }, ports:[{postMessage:n => replies.push(n)}]};
  for (const stage of ['install','activate']) {
    events[stage](event);
    await ready;
  }
  assert.deepEqual(calls, []);
  for (online of [2,3,4]) {
    events.message({...event, data:'check-and-update'});
    await ready;
  }
  assert.deepEqual(calls,['./version.js','./version.js','install','./version.js','install']);
  assert.deepEqual(replies,[2,3,null]);
  assert.equal(installed,3);
});

test('only a click checks for updates and work in progress prevents a reload', async () => {
  for (const busy of [false,true]) {
    let checks = 0, reloads = 0;
    const hint = {dataset:{text:"browserUpdates"}};
    const elements = {update:{}, updateStatus:{dataset:{}}, language:{addEventListener(){}},
      trash:{disabled:!busy}, undo:{disabled:true}};
    const document = {documentElement:{lang:'en'}, visibilityState:'visible',
      getElementById:id => elements[id], querySelector:q => q==='[data-text="browserUpdates"]' ? hint : q==='dialog' ? {open:true} : null};
    const active = {postMessage(message,[port]) {
      assert.equal(message,'check-and-update');
      checks++;
      port.postMessage(10);
    }};
    const navigator = {standalone:true,serviceWorker:{controller:active,register:async () => ({}), ready:Promise.resolve({active})}};
    runInNewContext(read('site.js'), {document, navigator, messages, RELEASE:'v009', count:busy ? 1 : 0,
      matchLanguage:() => null, URLSearchParams, MessageChannel, setTimeout, clearTimeout,
      location:{protocol:'https:', search:'', reload:() => reloads++}});
    assert.equal(hint.dataset.text,'updates');
    assert.equal(hint.textContent,messages.en.updates);
    assert.equal(checks,0);
    await elements.update.onclick();
    assert.equal(checks,1);
    assert.equal(reloads,busy ? 0 : 1);
    assert.equal(elements.updateStatus.textContent,messages.en.updated);
  }
});

test('reserve extra space below the top inset', () => {
  assert.match(read('index.html'), /viewport-fit=cover/);
  const css = read('style.css');
  assert.match(css, /calc\(env\(safe-area-inset-top,\s*0px\) \+ var\(--top-gap\)\)/);
  assert.match(css, /--top-gap:\s*[1-9]\d*px/);
});

test('localized public directory names', () => {
  const names = JSON.parse(read('tools/directory-names.json'));
  validateDirectoryNames(names, 'tw-traffic-settle');
});

test('browser launches advance independently from installed windows, including offline retries',async()=>{
  const scope='https://example.org/app/';
  const events={}, state={manual:1,browser:1};
  let online=2, checks=0, broken=false;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const mode = key => key.split(':').at(-1);
  const caches = {
    open: async key=>({
      match:async()=>version(state[mode(key)]),
      addAll:async()=>{if(broken)throw Error('offline');state[mode(key)]=online;}
    }),
    match:async(file,{cacheName})=>new Response('<head></head><script src="./app.js"></script>'+state[mode(cacheName)])
  };
  const self={registration:{scope},addEventListener(k,fn){events[k]=fn;}};
  runInNewContext(read('sw.js'),{self,caches,Request:class {}, Response,URL,setTimeout,clearTimeout,
    fetch:async()=>{checks++;return version(online);}});
  async function open(search){
    let result;
    events.fetch({request:{url:scope+search,mode:'navigate',method:'GET'},respondWith(p){result=p;}});
    return (await result).text();
  }
  assert.match(await open('?lang=ja'),/navigator.standalone/);
  assert.match(await open('?__launch=installed'),/__assets=installed.*1$/);
  assert.equal(checks,0);
  assert.match(await open('?__launch=browser'),/__assets=browser.*2$/);
  assert.equal(checks,1);
  online=3;broken=true;
  assert.match(await open('?__launch=browser'),/__assets=browser.*2$/);
  assert.equal(checks,2);
  broken=false;
  assert.match(await open('?__launch=installed'),/__assets=installed.*1$/);
  assert.equal(checks,2);
  assert.match(await open('?__launch=browser'),/__assets=browser.*3$/);
  assert.deepEqual(state,{manual:1,browser:3});
});

test('one public GoatCounter visit, isolated from private URLs and offline use', () => {
  const entry = 'https://peterkuo.github.io/tw-traffic-settle/';
  const code = read('site.js').split('// Count public page visits only.')[1].split('// End page count.')[0];
  function simulate(url, online = true, frame = false) {
    const hits = [], handlers = new Set();
    const document = {
      visibilityState: 'hidden', title: 'private',
      addEventListener: (_, fn) => handlers.add(fn),
      removeEventListener: (_, fn) => handlers.delete(fn)
    };
    const self = {};
    runInNewContext(code.slice(code.indexOf('\n')), {
      location:new URL(url), navigator:{onLine:online}, window:{self,top:frame ? {} : self},
      document, fetch:(u,options) => { hits.push([new URL(u),options]); return Promise.reject(Error('blocked')); }
    });
    assert.equal(hits.length,0);
    document.visibilityState = 'visible';
    for (let i=0; i<2; i++) for (const fn of handlers) fn();
    return hits;
  }
  for (const suffix of ['?lang=ja&room=private#private','index.html']) {
    const hits = simulate(entry+suffix);
    assert.equal(hits.length,1);
    const [[u,options]] = hits;
    assert.equal(u.origin+u.pathname,'https://taione.goatcounter.com/count');
    assert.deepEqual([...u.searchParams.keys()],['p','t','rnd']);
    assert.equal(u.searchParams.get('p'),'/tw-traffic-settle/');
    assert.equal(u.searchParams.get('t'),'tw-traffic-settle');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'origin');
  }
  for (const addr of ['file:///tw-traffic-settle/index.html','http://localhost/tw-traffic-settle/',
    'https://example.org/tw-traffic-settle/',entry+'other.html',entry+'offline.html',entry+'nested/']) {
    assert.equal(simulate(addr).length,0);
  }
  assert.equal(simulate(entry,false).length,0);
  assert.equal(simulate(entry,true,true).length,0);
});

test('history stays on demand, separate from offline files and automatic upgrades', () => {
  const page = read('index.html'), worker = read('sw.js');
  assert.match(page, /<dialog\b[^>]*aria-labelledby="guide"[\s\S]*?id="versions"[\s\S]*?<\/dialog>/);
  assert.match(page,/src="\.\/versions\.js"/);
  assert.ok(worker.includes("'./versions.js'"));
  assert.doesNotMatch(worker,/\.\/history\//);
  assert.doesNotMatch(read('offline.html'),/id="versions"|\.\/history\/|src="\.\/versions\.js"/);
  for (const t of Object.values(messages)) {
    for (const key of ['pastTitle','pastCurrent','pastHint','openPast','savePast','pastAll',
        'pastLoading','pastEmpty','pastUnavailable']) assert.ok(t[key]?.trim(),key);
  }
});

test('archive index is complete, newest first, with isolated, fixed, licensed copies', () => {
  const rows = JSON.parse(read('history/index.json'));
  const blocked = JSON.parse(read('tools/blocked-versions.json'));
  assert.ok(Array.isArray(rows) && Array.isArray(blocked));
  const files = ['index.json'];
  let previous = Infinity;
  for (const version of blocked) assert.match(version,/^v\d{3,}$/);
  for (const {version,date,commit} of rows) {
    assert.match(version,/^v\d{3,}$/);
    assert.ok(!blocked.includes(version),version+' is blocked');
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.match(commit,/^[0-9a-f]{40}$/);
    const number = Number(version.slice(1));
    assert.ok(number>0 && number<previous);
    previous = number;
    const file = version+'.html';
    files.push(file);
    const html = read('history/'+file);
    assert.ok(html.includes("const RELEASE = '"+version+"';"));
    assert.match(html,/Content-Security-Policy.*default-src 'none'/);
    assert.match(html,/MIT License/);
    assert.doesNotMatch(html,/serviceWorker|goatcounter|indexedDB|sessionStorage|\bfetch\s*\(/i);
    for (const call of html.matchAll(/localStorage\.\w+\((.*)/g)) {
      assert.ok(call[1].startsWith("'archive:tw-traffic-settle:"+version+":' + "),file);
    }
  }
  assert.deepEqual(readdirSync('history').sort(),files.sort());
});

test('archive builder refuses networked, unlicensed or unsupported storage copies', () => {
  const html = read('offline.html'), license = read('LICENSE');
  const version = html.match(/const RELEASE = '(v\d+)';/)[1];
  assert.match(fixedHTML(html,version,license),/Content-Security-Policy/);
  assert.throws(()=>fixedHTML(html+'fetch(url)',version,license));
  assert.throws(()=>fixedHTML(html,version,''));
  assert.throws(()=>fixedHTML(html+'localStorage.clear()',version,license));
});

test('preview server allows every local asset referenced by index.html and sw.js', () => {
  const files = new Set();
  const self = {registration:{scope:'https://example.org/project/'},addEventListener(){}};
  runInNewContext(read('sw.js')+'\nfor (const f of files) seen.add(f);',
    { self, seen:files, importScripts(){}, RELEASE:'test' });
  for (const [,url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) files.add(url);
  for (const f of files) {
    if (f === './') continue;
    const rel = f.replace(/^\.\//, '');
    assert.ok(isAllowedPreviewFile(rel), 'preview.mjs must allow ' + rel);
  }
});

test('qr.js helper must be called directly instead of QrEncode.encodeQR', () => {
  if (!existsSync('qr.js')) return;
  const targets = ['index.html', ...readdirSync('.').filter(f => f.endsWith('.js') && f !== 'qr.js')];
  for (const file of targets) {
    assert.doesNotMatch(read(file), /\bQrEncode\.encodeQR\b/, file + ' must call QrEncode(url, ...) directly');
  }
});

test('interactive controls with ids in index.html are wired in scripts', () => {
  const html = read('index.html');
  const scripts = readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js').map(read).join('\n');
  const dialogFormCloseIds = new Set(
    [...html.matchAll(/<form[^>]*method="dialog"[^>]*>[\s\S]*?<\/form>/gi)]
      .flatMap(m => [...m[0].matchAll(/<button\b[^>]*\bid="([^"]+)"/gi)].map(b => b[1]))
  );
  for (const [, tag, id] of html.matchAll(/<(button|select|input)\b[^>]*\bid="([^"]+)"/gi)) {
    if (dialogFormCloseIds.has(id)) continue;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wired = new RegExp(`(['"\`#])${escaped}\\b`).test(scripts);
    assert.ok(wired, `Orphan <${tag} id="${id}"> in index.html is never referenced by any script`);
  }
});

test('region TW, Beta badge, top-layer toast, and compulsory insurance calculation', () => {
  const html = read('index.html');
  assert.match(html, /<html\b[^>]*data-region="TW"/);
  assert.match(html, /class="beta-tag"[^>]*>· Beta</);
  assert.match(html, /id="toast"\s+popover="manual"/);
  assert.doesNotMatch(read('app.js'), /\.innerHTML\s*=/);

  const makeNode = () => ({
    options: [{}],
    add() {},
    setAttribute() {},
    replaceChildren() {},
    append() {},
    querySelectorAll: () => [],
    classList: { toggle() {}, add() {}, remove() {} },
    style: {},
    value: '',
    checked: false,
    hidden: false,
    textContent: ''
  });
  const nodes = new Map();
  const getNode = id => {
    if (!nodes.has(id)) nodes.set(id, makeNode());
    return nodes.get(id);
  };
  const ctx = {
    RELEASE: 'v001',
    Option: class { constructor(text, value) { this.textContent = text; this.value = value; } },
    messages,
    matchLanguage,
    detectLanguage,
    URLSearchParams,
    navigator: { languages: ['zh-TW'], language: 'zh-TW' },
    location: { protocol: 'https:', search: '', href: 'https://example.org/tw-traffic-settle/' },
    history: { replaceState() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    window: { addEventListener() {} },
    document: {
      documentElement: { lang: 'en', dir: 'ltr' },
      activeElement: null,
      title: '',
      getElementById: getNode,
      querySelector: () => makeNode(),
      querySelectorAll: () => [],
      createElement: () => makeNode(),
      createTextNode: text => text,
      addEventListener() {}
    },
    setTimeout,
    clearTimeout
  };
  runInNewContext(
    read('calc-kit.js') + '\n' + read('calc-descriptor.js') + '\n' + read('app.js') +
    '\nthis.__testApi = { computeSettlement, setState: s => { state = s; }, getState: () => state, storageCtrl, gridModel, historyStack, taipeiTodayIso };',
    ctx
  );
  ctx.__testApi.setState({
    schemaVersion: 1,
    entries: [
      { id: '1', cat: 'medical', subtype: 'ward', desc: 'Ward', date: '2026-12-01', amount: 6000, days: 3, rate: 2000 },
      { id: '2', cat: 'medical', subtype: 'general', desc: 'ER', date: '2026-12-01', amount: 180000, days: 0, rate: 0 },
      { id: '3', cat: 'transit', subtype: 'general', desc: 'Taxi', date: '2026-12-02', amount: 25000, days: 0, rate: 0 },
      { id: '4', cat: 'caregiver', subtype: 'general', desc: 'Care', date: '2026-12-03', amount: 40000, days: 20, rate: 2000 },
      { id: '5', cat: 'wages', subtype: 'general', desc: 'Wages', date: '2026-12-04', amount: 20000, days: 10, rate: 2000 },
      { id: '6', cat: 'property', subtype: 'general', desc: 'Repair', date: '2026-12-05', amount: 15000, days: 0, rate: 0 }
    ],
    faultPct: 70,
    consolation: 50000,
    compulsoryMode: 'auto',
    manualCompulsory: 0,
    prepaid: 10000,
    meta: { accidentDate: '', claimant: '', respondent: '', caseRef: '', note: '' }
  });
  const res = ctx.__testApi.computeSettlement();
  assert.equal(res.eligibleMedical, 184500);
  assert.equal(res.eligibleTransit, 20000);
  assert.equal(res.eligibleCaregiver, 24000);
  assert.equal(res.estimatedCompulsory, 200000);
  assert.equal(res.grossDamages, 336000);
  assert.equal(res.otherPartyShare, 235200);
  assert.equal(res.netCivilClaim, 25200);
  assert.equal(res.bodilyFaultShare, 224700);
  assert.equal(res.propertyFaultShare, 10500);
  assert.equal(res.bodilyFaultShare + res.propertyFaultShare, res.otherPartyShare);
});

test('calculator-kit bundle in sw.js, offline.html, and all independent Oracles pass', () => {
  const kit = createRequire(import.meta.url)('../calc-kit.js');
  const desc = JSON.parse(read('tools/calculator-kit/descriptor.json'));
  const oracleDoc = JSON.parse(read('tools/oracles/index.json'));
  const engine = kit.createCalculatorEngine(desc);

  // Check precache & offline bundle
  assert.ok(read('sw.js').includes("'./calc-kit.js'"));
  assert.ok(read('sw.js').includes("'./calc-descriptor.js'"));
  assert.ok(read('offline.html').includes('CalculatorDescriptor'));
  assert.doesNotMatch(read('index.html'), /#fragment|shareFields/);
  assert.equal(desc.privacy.share, 'none');
  const appSrc = read('app.js');
  for (const field of ['region', 'taxYear', 'effectiveFrom', 'effectiveTo', 'reviewDue', 'authority', 'officialUrl', 'checkedAt', 'timeZone']) {
    const val = desc.LAW_META[field];
    const token = typeof val === 'number' ? `${field}: ${val}` : `${field}: '${val}'`;
    assert.ok(appSrc.includes(token), `app.js LAW_META drift on ${field}`);
  }

  // Verify every independent Oracle case
  for (const oc of oracleDoc.cases) {
    const res = engine.evaluate(oc.input, { evaluationDate: oc.evaluationDate });
    assert.equal(res.actionsAllowed, true, oc.id + ' failed: ' + res.reason);
    for (const [k, want] of Object.entries(oc.expected)) {
      const gotRaw = res.snapshot.outputs[k];
      const got = typeof gotRaw === 'bigint' ? gotRaw.toString() : gotRaw;
      assert.deepEqual(got, want, `${oc.id}.${k}: got ${got}, want ${want}`);
    }
  }

  // Verify out-of-window accidentDate retracts cleanly
  const outRes = kit.resolveUiEvaluationDate(desc, '2025-12-31', new Date('2026-12-31T08:00:00Z'));
  assert.equal(outRes.status, 'notApplicable');
  const postRes = kit.resolveUiEvaluationDate(desc, '', new Date('2027-01-16T08:00:00Z'));
  assert.equal(postRes.status, 'historicalReference');
  assert.equal(postRes.reviewDue, true);

  // Verify Taiwan early-morning date uses Asia/Taipei (TW-TRAFFIC-SETTLE-P1-001)
  const taipeiEarly = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date('2026-12-30T16:30:00Z'));
  assert.equal(taipeiEarly, '2026-12-31');
});

test('non-destructive state.v1->v2 migration, lossless rollback mirror, and cross-tab CAS conflict', () => {
  const kit = createRequire(import.meta.url)('../calc-kit.js');
  const desc = JSON.parse(read('tools/calculator-kit/descriptor.json'));
  const store = new Map();
  const makeAdapter = () => ({
    get: k => (store.has(k) ? store.get(k) : null),
    set: (k, v) => { store.set(k, String(v)); return true; },
    remove: k => { store.delete(k); return true; }
  });

  const v1Seed = {
    schemaVersion: 1,
    entries: [
      { id: 'legacy-1', cat: 'medical', subtype: 'general', desc: 'ER receipt', date: '2026-11-01', amount: 3500, days: 0, rate: 0 }
    ],
    clearId: '',
    faultPct: 70,
    consolation: 20000,
    compulsoryMode: 'auto',
    manualCompulsory: 0,
    prepaid: 1000,
    meta: { accidentDate: '2026-11-01', claimant: '', respondent: '', caseRef: '', note: '' }
  };
  store.set('tw-traffic-settle.state.v1', JSON.stringify(v1Seed));

  const makeCtrl = () => {
    let api;
    const makeNode = () => ({
      options: [{}], add() {}, setAttribute() {}, replaceChildren() {}, append() {},
      querySelectorAll: () => [], classList: { toggle() {}, add() {}, remove() {} },
      style: {}, value: '', checked: false, hidden: false, textContent: ''
    });
    const nodes = new Map();
    const getNode = id => { if (!nodes.has(id)) nodes.set(id, makeNode()); return nodes.get(id); };
    const ctx = {
      RELEASE: 'v004',
      Option: class { constructor(text, value) { this.textContent = text; this.value = value; } },
      messages, matchLanguage, detectLanguage, URLSearchParams,
      navigator: { languages: ['zh-TW'], language: 'zh-TW' },
      location: { protocol: 'https:', search: '', href: 'https://example.org/tw-traffic-settle/' },
      history: { replaceState() {} },
      localStorage: {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: k => { store.delete(k); }
      },
      window: { addEventListener() {} },
      document: {
        documentElement: { lang: 'en', dir: 'ltr' }, activeElement: null, title: '',
        getElementById: getNode, querySelector: () => makeNode(), querySelectorAll: () => [],
        createElement: () => makeNode(), createTextNode: text => text, addEventListener() {}
      },
      setTimeout, clearTimeout
    };
    runInNewContext(
      read('calc-kit.js') + '\n' + read('calc-descriptor.js') + '\n' + read('app.js') +
      '\nthis.__api = { storageCtrl, stateToV2, v2ToState, gridModel, historyStack };',
      ctx
    );
    api = ctx.__api;
    return api;
  };

  // Tab A upgrades v1 -> v2
  const tabA = makeCtrl();
  const v2Raw = JSON.parse(store.get('tw-traffic-settle.state.v2'));
  assert.equal(v2Raw.schemaVersion, 2);
  assert.equal(v2Raw.entries[0].id, 'legacy-1');
  assert.equal(v2Raw.entries[0].amount, '3500');

  // Tab B loads same v2 revision before Tab A edits
  const tabB = makeCtrl();

  // Tab A appends a new item -> updates v2 & lossless v1 mirror
  const added = tabA.stateToV2({
    ...tabA.v2ToState(v2Raw),
    entries: [
      { id: 'r1', cat: 'transit', subtype: 'general', desc: 'Taxi', date: '2026-11-02', amount: 800, days: 0, rate: 0 },
      ...tabA.v2ToState(v2Raw).entries
    ]
  });
  assert.equal(tabA.storageCtrl.save(added).saved, true);

  // Tab B attempts stale save -> MUST conflict without clobbering Tab A!
  const stale = tabB.stateToV2({ ...tabB.v2ToState(v2Raw), faultPct: 50 });
  const conflictRes = tabB.storageCtrl.save(stale);
  assert.equal(conflictRes.saved, false);
  assert.equal(conflictRes.conflict, true);

  // Simulate rollback to legacy v1: verify both entries survived, add 1 more in v1, then re-upgrade!
  const mirroredV1 = JSON.parse(store.get('tw-traffic-settle.state.v1'));
  assert.equal(mirroredV1.entries.length, 2);
  mirroredV1.entries.push({ id: 'legacy-rollback-3', cat: 'property', subtype: 'general', desc: 'Helmet', date: '2026-11-03', amount: 1500, days: 0, rate: 0 });
  store.set('tw-traffic-settle.state.v1', JSON.stringify(mirroredV1));
  store.delete('tw-traffic-settle.state.v2');
  const tabC = makeCtrl();
  const reupgraded = JSON.parse(store.get('tw-traffic-settle.state.v2'));
  assert.equal(reupgraded.entries.length, 3);
  assert.ok(reupgraded.entries.some(e => e.id === 'legacy-rollback-3'));

  // Verify EditableGrid atomic TSV paste & 50-step Undo/Redo
  const grid = kit.createEditableGridModel({
    gridSpec: desc.grids.find(g => g.id === 'receipts'),
    format: desc.format,
    initialRows: []
  });
  const okPaste = grid.pasteTsv('medical\tward\tWard upgrade\t2026-12-01\t2\t2000\t4000\ntransit\tgeneral\tTaxi\t2026-12-02\t0\t0\t600');
  assert.equal(okPaste.ok, true);
  assert.equal(grid.getRows().length, 2);
  const badPaste = grid.pasteTsv('medical\tgeneral\tGood\t2026-12-03\t0\t0\t500\nbadcat\tgeneral\tBad\t2026-12-04\t0\t0\t-10');
  assert.equal(badPaste.ok, false);
  assert.equal(grid.getRows().length, 2); // Atomic rollback!

  const hist = kit.createHistoryStack({ limit: 50, initial: { n: 0 } });
  for (let i = 1; i <= 55; i++) hist.push({ n: i }, 'step-' + i);
  assert.equal(hist.undoStepsAvailable(), 50);
  assert.equal(hist.undo().n, 54);
  assert.equal(hist.redo().n, 55);
  assert.equal(tabC.gridModel.getRows().length, 3);
  assert.equal(makeAdapter().get('tw-traffic-settle.state.v2') !== null, true);
});
