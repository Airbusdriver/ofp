// 실제 브라우저 검사: PDF 열기, 모든 탭, 고장 격리, 도구, 오프라인
// 사용: node test/browser.mjs chromium|webkit   (webkit = iPad Safari·Chrome과 같은 계열 엔진)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import pw from 'playwright';
import { DEMO, ROOT, read } from './helpers.mjs';

const kind = process.argv[2] || 'chromium';
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
const server = http.createServer(async (q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!p.startsWith('/ofp/') || p.includes('..')) { s.writeHead(404).end(); return; }
  const f = p.slice(5) + (p.endsWith('/') ? 'index.html' : '');
  try { const b = await readFile(new URL(f, ROOT)); s.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(b); } catch { s.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/ofp/`;

// 가상 OFP를 PDF로 만든다 (Courier, 60줄/쪽)
function makePdf(txt) {
  const L = txt.replaceAll('◼', '\x95').split('\n'), pages = []; while (L.length) pages.push(L.splice(0, 60));
  const obj = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding>>'];
  pages.forEach((p, i) => {
    const s = `BT /F1 9 Tf 12 TL 40 800 Td\n${p.map(l => `(${l.replace(/[\\()]/g, '\\$&')}) Tj T*`).join('\n')}\nET`;
    obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`);
  });
  let out = '%PDF-1.4\n'; const at = obj.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return n; }), x = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
const pdf = { name: 'demo.pdf', mimeType: 'application/pdf', buffer: makePdf(DEMO) };

const browser = await pw[kind].launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let fail = 0;
async function step(name, fn) { try { await fn(); console.log(`ok   ${kind} ${name}`); } catch (e) { fail++; console.log(`FAIL ${kind} ${name}\n     ${e.message}`); } }
async function open(patch) {
  const c = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true }), g = await c.newPage(), errs = [];
  g.setDefaultTimeout(20000);
  g.on('pageerror', e => errs.push(e.message)); g.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  if (patch) await g.route(`**/ofp/${patch.file}`, r => r.fulfill({ body: patch.body, contentType: 'text/javascript' }));
  await g.goto(URL0); await g.setInputFiles('#file', pdf); await g.waitForSelector('#tabs button');
  return { c, g, errs };
}
const tabIds = g => g.$$eval('#tabs button', b => b.map(x => x.dataset.t));
const tab = async (g, t) => { await g.click(`#tabs button[data-t="${t}"]`); await g.waitForSelector(`#tabs button.on[data-t="${t}"]`); return g.innerText('#result'); };

await step('PDF를 열고 모든 탭이 오류 없이 뜬다', async () => {
  const { c, g, errs } = await open(), ids = await tabIds(g);
  assert.ok(ids.length >= 17, `탭 ${ids.length}개`);
  for (const t of ids) assert.ok((await tab(g, t)).length > 200, t);
  await g.waitForTimeout(500); assert.deepEqual(errs, []); await c.close();
});
await step('화면 값: FUEL·INIT·SR·NOTAM 개수', async () => {
  const { c, g } = await open();
  const fuel = await g.click('#tabs button[data-t="fuel"]').then(() => g.innerHTML('#fuel')); for (const v of ['400.0', '123.0', '100.0', '522.0', '422.0', '22.0']) assert.ok(fuel.includes(v), `FUEL ${v}`);
  const init = await tab(g, 'init'); for (const v of ['KAL9901', 'R99', 'FL350', 'TL012']) assert.ok(init.includes(v), `INIT ${v}`);
  assert.ok((await tab(g, 'sr')).includes('DEMOB'));
  await tab(g, 'all'); assert.equal(await g.$$eval('#list .card', x => x.length), 10);
  await c.close();
});
await step('이륙시간을 넣으면 ETA가 바뀐다', async () => {
  const { c, g } = await open(); await g.fill('#tko', '0200'); await g.waitForFunction(() => /ETA\s*0900Z/.test(document.querySelector('#result').innerText)); await c.close();
});
await step('지도: 항공기 위치 (이륙·ATO·GPS 유실·백그라운드·권한 거부)', async () => {
  const { c, g, errs } = await open();
  await g.evaluate(() => { // 가짜 GPS와 빠르게 감는 시계
    const D0 = Date.now.bind(Date), etd = Date.UTC(2030, 0, 15, 1, 0) - D0(); window.__sh = etd; Date.now = () => D0() + window.__sh;
    window.__w = new Map(); let id = 0;
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: (a, b) => { __w.set(++id, [a, b]); return id; }, clearWatch: i => __w.delete(i) } });
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    window.__fix = (la, lo, h = null) => { for (const [a] of [...__w.values()]) a({ coords: { latitude: la, longitude: lo, heading: h, accuracy: 10 }, timestamp: Date.now() }); };
    window.__err = code => { for (const [, b] of [...__w.values()]) b({ code }); };
  });
  await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await g.click('#paDone'); // ETD 무렵이라 clearance 알림이 떠 있다
  const src = () => g.innerText('#lvSrc'), is = async (t, m) => { await g.waitForFunction(x => document.querySelector('#lvSrc')?.textContent === x, t).catch(() => {}); assert.equal(await src(), t, m); }, watches = () => g.evaluate(() => __w.size);
  await g.click('#tabs button[data-t="map"]'); await g.waitForSelector('.mp-svg'); await is('위치 없음'); assert.ok(!await g.isVisible('.lv-plane'));
  await g.fill('#lvTko', '0100'); await is('OFP 추정', '이륙 입력'); assert.equal(await g.inputValue('#tko'), '0100'); assert.equal(await g.innerText('#lvWarn'), 'OFP 추정, 항법 사용 금지');
  const p0 = await g.getAttribute('.lv-plane', 'transform'); await g.evaluate(() => { __sh += 90 * 60000; }); await g.waitForFunction(p => document.querySelector('.lv-plane').getAttribute('transform') !== p, p0); assert.match(await g.innerText('#lvInfo'), /→/);
  await g.click('#lvAto'); await g.click('#lvPass'); if (/한 번 더/.test(await g.innerText('#lvMsg'))) await g.click('#lvPass'); assert.match(await g.innerText('#lvInfo'), /기준/); await g.click('#lvClr'); assert.doesNotMatch(await g.innerText('#lvInfo'), /기준/);
  await g.click('#lvGps'); await is('GPS 대기 → OFP 추정'); await g.evaluate(() => __fix(20, 120, 45)); await is('GPS 활성'); assert.match(await g.getAttribute('.lv-plane', 'transform'), /rotate\(45\)/);
  await g.evaluate(() => { __sh += 25000; }); await is('GPS 유실 → OFP 추정'); await g.evaluate(() => __fix(20, 120, 45)); await is('GPS 활성', '복귀');
  await g.click('#tabs button[data-t="wx"]'); await g.waitForFunction(() => __w.size === 0); await g.click('#tabs button[data-t="map"]'); await g.waitForFunction(() => __w.size === 1); assert.equal(await watches(), 1);
  await g.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await watches(), 0, '백그라운드');
  await g.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await watches(), 1, '복귀');
  await g.evaluate(() => __err(1)); await is('OFP 추정', '권한 거부'); assert.equal(await watches(), 0); assert.match(await g.innerText('#lvMsg'), /거부/);
  await g.evaluate(() => { __sh += 20 * 3600000; }); await g.waitForFunction(() => /도착 예정 시각/.test(document.querySelector('#lvInfo').innerText));
  assert.deepEqual(errs, []); await c.close();
});
await step('PA 알림: 도착 40분 전·TOD 팝업, 다시 알림, 완료 유지, ETA·TOD 수정, 도구 화면·야간', async () => {
  const { c, g, errs } = await open(), clock = (h, m) => g.evaluate(([h, m]) => { window.__D0 ??= Date.now.bind(Date); const d = Date.UTC(2030, 0, 15, h, m, 5) - __D0(); Date.now = () => __D0() + d; document.dispatchEvent(new Event('visibilitychange')); }, [h, m]);
  const shown = () => g.isVisible('#paDlg'), dlg = () => g.innerText('#paDlg'), shot = async n => { if (process.env.SHOTPA) await g.screenshot({ path: `${process.env.SHOTPA}-${n}.png` }); };
  assert.equal(await g.innerText('#pa-a'), '0720Z', '이륙시간이 없으면 계획 ETD 기준'); await clock(7, 21); assert.match(await dlg(), /39분 전 · ETA 0800Z[\s\S]*계획 ETD/); await shot(0); await g.click('#paDone');
  await clock(8, 25); assert.ok(!await shown(), '계획 ETA가 지나면 뜨지 않는다');
  await g.fill('#tko', '0200'); await g.waitForFunction(() => /0820Z/.test(document.querySelector('#paBar').innerText)); assert.ok(await shown(), '늦게 열어도 뜬다'); assert.match(await dlg(), /35분 전 · ETA 0900Z[\s\S]*도착 안내방송 할 시간입니다/); assert.doesNotMatch(await dlg(), /계획 ETD/); await shot(1);
  await g.keyboard.press('Escape'); assert.ok(await shown(), 'Esc로 닫히지 않는다');
  await g.click('#paSnooze'); assert.ok(!await shown()); await clock(8, 29); assert.ok(!await shown()); await clock(8, 31); assert.ok(await shown(), '5분 뒤');
  await g.click('#paDone'); assert.ok(!await shown()); assert.match(await g.innerText('#pa-a'), /완료/); assert.match(await g.innerText('#pa-t'), /^약 083\dZ$/); await shot(2);
  await clock(8, 41); assert.match(await dlg(), /TOD 약 083\dZ · ETA 0900Z[\s\S]*CABIN CREW,\s*PREPARE FOR LANDING/); await g.evaluate(() => document.documentElement.classList.add('night')); await g.setViewportSize({ width: 1180, height: 820 }); await shot(3);
  await g.click('#paSnooze'); assert.ok(!await shown()); await g.fill('#paFix-tod', '0850'); assert.equal(await g.innerText('#pa-t'), '0850Z');
  await clock(8, 51); assert.match(await dlg(), /TOD 0850Z/); await g.click('#paDone');
  await g.click('#tkoClr'); await clock(8, 10); await g.fill('#tko', '0201'); await g.waitForFunction(() => /0821Z/.test(document.querySelector('#pa-a').textContent)); assert.equal(await g.innerText('#pa-a'), '0821Z', '이륙시간이 바뀌면 새로 시작');
  const tod0 = await g.innerText('#pa-t'); await g.fill('#paFix-eta', '0931'); assert.equal(await g.innerText('#pa-a'), '0851Z'); assert.notEqual(await g.innerText('#pa-t'), tod0); assert.match(await g.innerText('#result'), /ETA\s*0901Z/, '다른 화면의 ETA는 그대로');
  await g.click('#viewSeg [data-view=addons]'); await clock(9, 15); assert.match(await dlg(), /CABIN CREW/, '겹치면 TOD부터'); await g.click('#paDone'); assert.match(await dlg(), /도착 안내방송/, '도구 화면 위'); await clock(9, 32); assert.ok(!await shown(), '도착 뒤에는 닫는다');
  await g.click('#viewSeg [data-view=ofp]'); assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#paFix-eta'); assert.equal(await g.inputValue('#paFix-eta'), '0931', '다시 열어도 유지');
  assert.deepEqual(errs, []); await c.close();
});
await step('할 일: 지금·다음, 완료, 숨김, ATO 보정, 휴식 계획, 다시 열기, 가로·야간', async () => {
  const { c, g, errs } = await open(), clock = (h, m) => g.evaluate(([h, m]) => { window.__D0 ??= Date.now.bind(Date); const d = Date.UTC(2030, 0, 15, h, m, 5) - __D0(); Date.now = () => __D0() + d; document.dispatchEvent(new Event('visibilitychange')); }, [h, m]);
  const txt = () => g.innerText('#todo'), shot = async n => { if (process.env.SHOTTD) await g.screenshot({ path: `${process.env.SHOTTD}-${n}.png`, fullPage: true }); }, wide = () => g.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await tab(g, 'todo'); assert.match(await txt(), /전체 목록/); await clock(0, 40); assert.match(await txt(), /이륙 0:\d\d 전[\s\S]*다음 · 10분 뒤[\s\S]*ATC clearance 요청/); await shot(0);
  await clock(3, 10); await g.evaluate(() => document.querySelector('#paDlg')?.close?.()); assert.match(await txt(), /이륙시간을 입력하지 않아[\s\S]*다음 · 20분 뒤/); await g.fill('#tko', '0100'); await g.waitForFunction(() => /입력한 이륙시간/.test(document.querySelector('#todo').innerText)); await shot(1);
  const ck = g.locator('#todo .td-l .td-ck:not([disabled])').first(), id = await ck.getAttribute('data-tdid'); await ck.click(); assert.ok(await g.evaluate(i => !!JSON.parse(localStorage.getItem('nf.todo')).done[i], id));
  await g.click('#todo [data-tdk="fir"]'); assert.doesNotMatch(await txt(), /VHHK.*진입/); await g.click('#todo [data-tdk="fir"]'); assert.match(await txt(), /VHHK.*진입/);
  await g.click('#todo [data-td="map"]'); await g.waitForSelector('#mpLive'); if (!await g.isVisible('#lvFix')) await g.click('#lvAto'); await g.selectOption('#lvFix', { label: await g.$eval('#lvFix', e => [...e.options].find(o => /DEMOB/.test(o.textContent)).textContent) }); await g.fill('#lvAtoIn', '0237'); await g.click('#lvSet');
  await tab(g, 'todo'); assert.match(await txt(), /ATO DEMOB 0237Z \(\+7분\)[\s\S]*0337Z/); await g.click('#todo [data-td="rest"]'); await g.waitForFunction(() => /휴식 시각은 교대 휴식 플래너의 값/.test(document.querySelector('#todo').innerText)); await g.click('#todo [data-td="all"]'); assert.match(await txt(), /휴식 (교대|시작)/); assert.deepEqual(await g.$$eval('#tabs .tl', l => l.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)), [], '탭 이름이 잘리지 않는다'); await shot(2);
  await g.click('#todo [data-td="past"]'); await g.setViewportSize({ width: 1180, height: 820 }); await g.evaluate(() => document.documentElement.classList.add('night')); await shot(3); assert.equal(await wide(), 0); await g.setViewportSize({ width: 390, height: 800 }); await shot(4); assert.equal(await wide(), 0);
  await g.setViewportSize({ width: 820, height: 1180 }); await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#tabs button'); await tab(g, 'todo'); await g.waitForFunction(() => /플래너의 값/.test(document.querySelector('#todo').innerText));
  assert.deepEqual(errs, []); await c.close();
});
await step('clearance 요청 알림: ETD·TOBT 기준, 완료, 이륙 뒤 숨김, 자료 갱신, 자료 없는 공항', async () => {
  const { c, g, errs } = await open(), clock = (h, m) => g.evaluate(([h, m]) => { window.__D0 ??= Date.now.bind(Date); const d = Date.UTC(2030, 0, 15, h, m, 5) - __D0(); Date.now = () => __D0() + d; document.dispatchEvent(new Event('visibilitychange')); }, [h, m]);
  const shown = () => g.isVisible('#paDlg'), dlg = () => g.innerText('#paDlg');
  assert.equal(await g.innerText('#pa-c'), '0050Z'); await clock(0, 49); assert.ok(!await shown()); if (process.env.SHOTPA) await g.screenshot({ path: `${process.env.SHOTPA}-c0.png` });
  await clock(0, 50); assert.match(await dlg(), /RKSI ETD 0100Z · 요청 0050–0105Z[\s\S]*REQUEST\s*ATC CLEARANCE[\s\S]*TOBT 시각을 입력하지 않아 OFP ETD[\s\S]*요청 완료/); if (process.env.SHOTPA) await g.screenshot({ path: `${process.env.SHOTPA}-c1.png` });
  await g.click('#paSnooze'); await g.fill('#clrRef', '0120'); assert.equal(await g.innerText('#pa-c'), '0110Z'); await clock(1, 9); assert.ok(!await shown()); await clock(1, 10); assert.match(await dlg(), /TOBT 0120Z/); assert.doesNotMatch(await dlg(), /입력하지 않아/);
  await g.click('#paDone'); assert.equal(await g.innerText('#pa-c'), '완료'); await g.click('.clr-src summary'); assert.match(await g.innerText('#clrSrc'), /AIP AD 2\.22/);
  await g.fill('#tko', '0130'); await g.waitForFunction(() => !document.querySelector('#clrBar')); assert.ok(!await shown());
  await g.evaluate(() => { const y = document.querySelector('#paDone'); return y.textContent; }).then(t => assert.equal(t, '방송 완료'));
  await g.route('**/data/clr.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ format: 'clr-v1', air: { RKSI: { chk: '2029-12-31', ed: [{ from: '2026-12-23', m: 10, e: 5 }, { from: '2029-12-01', m: 20, e: 5 }] } } }) }));
  await g.evaluate(() => localStorage.removeItem('nf.tko')); await g.reload(); await g.click('#btnLast'); await g.waitForFunction(() => document.querySelector('#pa-c')?.textContent === '완료'); await g.click('#paRe-c'); await g.fill('#clrRef', ''); assert.equal(await g.innerText('#pa-c'), '0040Z', '새 자료 반영');
  assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); assert.deepEqual(errs, []); await c.close();
  const o = await open({ file: 'clr.js', body: read('clr.js').replace(/  RKSI: A\(.*\n/, '') }); assert.equal(await o.g.innerText('#pa-c'), '자료 없음'); assert.ok(!await o.g.isVisible('#clrRef'));
  await o.g.fill('#clrMin', '25'); await o.g.press('#clrMin', 'Enter'); await o.g.waitForFunction(() => document.querySelector('#pa-c').textContent === '0035Z'); assert.deepEqual(o.errs, []); await o.c.close();
});
await step('이륙시간: 자정 전후는 ETD에 가까운 날짜로 읽는다', async () => {
  const { c, g } = await open(); await g.fill('#tko', '2355'); await g.waitForFunction(() => /ETA\s*0655Z/.test(document.querySelector('#result').innerText));
  await g.click('#tabs button[data-t="map"]'); await g.evaluate(() => { const D0 = Date.now.bind(Date), d = Date.UTC(2030, 0, 15, 2, 0) - D0(); Date.now = () => D0() + d; });
  await g.waitForFunction(() => /→/.test(document.querySelector('#lvInfo').innerText)); // 하루 뒤로 읽으면 '이륙 전'이 된다
  await c.close();
});
for (const [file, fn] of [['regcheck.js', 'renderRegCheck'], ['acft.js', 'renderAcft'], ['gate.js', 'gateBarHtml'], ['fuel-view.js', 'renderFuel'], ['interp.js', 'interpret'], ['wx.js', 'parseWx']]) {
  await step(`고장 격리: ${fn}`, async () => {
    const src = read(file), body = src.replace(new RegExp(`export ((?:async )?function|const) ${fn}\\b`), `export function ${fn}() { throw new Error('시험고장'); }\n$1 _x_${fn}`); assert.notEqual(body, src);
    const { c, g } = await open({ file, body }); for (const t of await tabIds(g)) await tab(g, t);
    if (fn === 'interpret') assert.ok((await tab(g, 'all')).includes('TWY Z9 CLSD'), 'NOTAM 원문이 보여야 한다');
    await c.close();
  });
}
await step('도구: 휴식 플래너·편명 검색기가 열린다', async () => {
  const { c, g, errs } = await open(); await g.click('#viewSeg [data-view=addons]');
  for (const id of ['rest', 'flight']) { await g.click(`.tl-card[data-id=${id}]`); await g.waitForTimeout(800); assert.ok(g.frames().some(f => f.url().includes(`/addon/${id}/`)), id); if (id === 'rest') await g.click('.tl-nav [data-id=home]'); }
  const f = g.frames().find(x => x.url().includes('/addon/flight/')); await f.fill('#num', '411'); await f.waitForFunction(() => /ICN/.test(document.querySelector('#out').innerText));
  const who = async (v, re) => { await f.fill('#pfx', v); const t = await f.innerText('#who'); assert.match(t, re, `항공사 ${v}: ${t}`); };
  for (const v of ['대한항공', '대한', 'KE', 'KAL', 'kal']) { await who(v, /대한항공 · KE · KAL/); assert.match(await f.innerText('#out'), /ICN → AKL/); }
  for (const [v, re] of [['제주항공', /7C · JJA/], ['AAR', /OZ · AAR/], ['에어 프랑스', /AF · AFR/], ['티웨이', /TW · TWB/], ['ㄱㄴㄷ없음', /찾지 못/], ['XQZ', /찾지 못/], ['에어', /이름을 더 입력/]]) await who(v, re);
  await f.fill('#pfx', '중국'); assert.ok(await f.locator('#who button').count() > 1); await f.click('#who button'); assert.equal((await f.inputValue('#pfx')).length, 2);
  await f.fill('#pfx', ''); await f.fill('#num', ''); await f.focus('#pfx'); await g.waitForTimeout(100); /* 누르면 전체 선택하는 동작이 끝난 뒤 */ await g.keyboard.type('KAL411', { delay: 20 }); assert.deepEqual([await f.inputValue('#pfx'), await f.inputValue('#num')], ['KAL', '411']);
  await f.click('#addbox summary'); await f.fill('#apfx', '아시아나'); await f.fill('#anum', '9999'); await f.fill('#aroute', 'ICN-NRT'); await f.click('#addbtn'); assert.match(await f.innerText('#mine'), /OZ 9999/);
  assert.deepEqual(errs, []); await c.close();
});
await step('ASR: OFP로 채움, 고침·되돌리기, 직접 입력, 단위, 접기, 저장 유지, 옮기기, 다른 비행, 지우기', async () => {
  const { c, g, errs } = await open(); await g.fill('#tko', '0100'); await g.press('#tko', 'Enter'); await g.evaluate(() => document.querySelector('#tko').blur()); await g.waitForTimeout(300);
  const enter = async () => { await g.click('#viewSeg [data-view=addons]'); await g.click('.tl-nav [data-id=asr]'); let f; for (let i = 0; i < 50 && !(f = g.frames().find(x => x.url().includes('/addon/asr/'))); i++) await g.waitForTimeout(100); await f.waitForSelector('[data-k=reg]'); return f; };
  let f = await enter(); const val = k => f.inputValue(`[data-k=${k}]`), wait = (k, v) => f.waitForFunction(([k, v]) => document.querySelector(`[data-k=${k}]`).value === v, [k, v]);
  await wait('reg', 'HL0000'); assert.deepEqual([await val('date'), await val('flt'), await val('dest'), await val('std'), await val('pax')], ['2030-01-15', 'KE9901', 'WIII / CGK', '0100', '0/20/0/200']);
  await f.fill('[data-k=std]', '0055'); assert.ok(await f.isVisible('label:has([data-k=std]) .rs')); await f.click('label:has([data-k=std]) .rs'); assert.equal(await val('std'), '0100');
  await f.fill('[data-k=time]', '01-15 0215'); assert.match(await val('pos'), /^DEMOA → DEMOB, DEMOA에서 \d+NM$/); assert.deepEqual([await val('alt'), await val('altU')], ['350', 'FL']);
  await f.selectOption('[data-k=altU]', 'FT'); await f.click('.w:has([data-k=alt]) .rs'); assert.equal(await val('altU'), 'FL');
  assert.deepEqual(await f.$$eval('[data-k=spdU] option', x => x.map(o => o.textContent)), ['선택', 'Unknown', 'KIAS', 'MACH']); await f.fill('[data-k=spd]', '0.85'); await f.selectOption('[data-k=spdU]', 'MACH');
  await f.click('[data-man="1"]'); assert.deepEqual([await val('reg'), await val('pos'), await val('spd')], ['', '', '0.85']); await f.click('[data-man="0"]'); assert.equal(await val('reg'), 'HL0000');
  assert.ok(!await f.isVisible('[data-k=wdir]')); await f.click('[data-fold=wx]'); await f.fill('[data-k=wdir]', '270'); await f.click('[data-fold=wx]'); assert.match(await f.innerText('[data-fold=wx]'), /1칸 입력함/);
  await f.click('[data-fold=bd]'); await f.click('[data-pick=bSize][data-v=Large]'); assert.match(await f.innerText('[data-fold=bd]'), /1칸 입력함/);
  await f.fill('[data-k=title]', '가상 제목 <b>'); await f.fill('[data-k=body]', '첫 줄\n둘째 줄'); assert.match(await f.innerText('#saved'), /저장됨/);
  await g.reload(); await g.setInputFiles('#file', pdf); await g.waitForSelector('#tabs button'); f = await enter(); await wait('title', '가상 제목 <b>'); assert.equal(await val('spdU'), 'MACH'); // 새로고침해도 유지
  await f.evaluate(() => { window.__cp = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async s => { window.__cp.push(s); } }, configurable: true }); });
  await f.click('[data-go=copy]'); for (const k of ['flt', 'reg', 'dep', 'title', 'body']) await f.click(`[data-cp=${k}]`); assert.deepEqual(await f.evaluate(() => window.__cp), ['9901', '0000', 'ICN', '가상 제목 <b>', '첫 줄\n둘째 줄']);
  await f.click('[data-cp=type]'); assert.equal(await f.innerText('[data-cp=type]'), '골랐음'); assert.match(await f.innerText('.bar'), /6 \/ \d+ 옮김/); assert.ok(!await f.$('[data-cp=atd]'));
  await g.setInputFiles('#file', { ...pdf, buffer: makePdf(DEMO.replaceAll('KAL9901', 'KAL9902')) }); await g.waitForFunction(() => /KAL9902/.test(document.querySelector('.flt').innerText)); f = await enter(); await wait('flt', 'KE9902'); assert.equal(await val('title'), ''); assert.equal(await f.innerText('#cnt'), '1'); // 다른 비행은 새 초안, 이전 초안은 목록에
  await f.click('[data-go=list]'); await f.click('[data-open]'); assert.equal(await val('flt'), 'KE9901');
  await f.click('[data-go=copy]'); await f.click('[data-del]'); assert.match(await f.innerText('[data-del]'), /한 번 더/); await f.click('[data-del]'); assert.equal(await val('title'), ''); assert.equal(await f.innerText('#cnt'), '0');
  assert.ok(!/가상 제목/.test(await g.evaluate(() => localStorage.getItem('nf.asr')))); assert.deepEqual(errs, []); await c.close();
});
await step('COMPANY RADIO: 정보줄에 출발·도착 주파수와 콜사인', async () => {
  const { c, g, errs } = await open(), t = (await g.$$eval('.cofreq .cfl', x => x.map(e => e.innerText.replace(/\s+/g, ' ').trim())));
  assert.deepEqual(t, ['출발 RKSI CO RADIO 130.99 DEMO DEPARTURE/DISPATCH', '도착 WIII CO RADIO 131.990 DEMO HANDLING']);
  assert.deepEqual(errs, []); await c.close();
});
await step('OEB·TAB: 불러오기, 기번별 표시, 요약·원본, 다시 그려도 펼친 상태 유지, 다른 기번·잘못된 파일, 유지·지우기', async () => {
  const { c, g, errs } = await open(); let msg = ''; g.on('dialog', d => { msg = d.message(); d.accept().catch(() => { }); });
  const said = async re => { for (let i = 0; i < 50 && !re.test(msg); i++) await g.waitForTimeout(100); assert.match(msg, re); }; // WebKit은 알림 이벤트가 화면보다 늦게 온다
  assert.match(await g.innerText('.ft-n'), /불러온 데이터 없음/);
  const im = await g.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const u = c.toDataURL('image/webp'); return u.startsWith('data:image/webp') ? u : 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'; });
  const it = (k, id, ac) => ({ k, id, sys: k === 'OEB' ? 'OEB9' : 'DEMO', t: `DEMO ${id}`, ko: `가상 항목 ${id}`, dt: '01 JAN 30', ref: 'DSC-00', ac, s: ['가상 상황'], a: ['가상 조치 <b>'], im: [{ p: 7, w: 40, h: 30, d: im }] });
  const pack = o => ({ name: 'x_tab.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'ofp-tab-v1', rev: '99', issue: '01 JAN 30', made: '2030-01-01', fleet: ['HL0000', 'HL0001'], items: [it('OEB', '1', null), it('TAB', '2', ['HL0000']), it('TAB', '3', ['HL0001']), it('TAB', '4', null)], ...o })) });
  await g.setInputFiles('#trFile', pack()); await g.waitForSelector('.ft'); await said(/OEB 1건, TAB 3건/);
  assert.deepEqual(await g.$$eval('.ft details[data-ft]', e => e.map(x => x.dataset.ft)), ['1', '2', 'all', '4'], '다른 기번 항목은 없음');
  await g.click('[data-ft="2"] summary'); assert.match(await g.innerText('[data-ft="2"]'), /적용: HL0000[\s\S]*상황[\s\S]*가상 상황[\s\S]*조치[\s\S]*가상 조치 <b>[\s\S]*원본/); await g.waitForFunction(() => document.querySelector('[data-ft="2"] .ft-im').src.startsWith('data:image/webp')); assert.equal(await g.getAttribute('[data-ft="1"] .ft-im', 'src'), null, '펼치기 전에는 그림을 넣지 않음');
  await g.fill('#tko', '0130'); await g.waitForFunction(() => document.querySelector('[data-ft="2"]').open && document.querySelector('[data-ft="2"] .ft-im').src); assert.ok(!await g.evaluate(() => document.querySelector('[data-ft="1"]').open));
  await g.setInputFiles('#trFile', pack({ items: [{ ...it('TAB', '2', null), im: [{ p: 1, w: 1, h: 1, d: 'https://example.com/x.webp' }] }] })); await said(/손상/);
  await g.reload(); await g.click('#btnLast'); await g.waitForSelector('.ft [data-ft="1"]');
  await g.setInputFiles('#trFile', pack({ fleet: ['HL0001'] })); await g.waitForFunction(() => /적용 기번이 아닙니다/.test(document.querySelector('.ft-n')?.innerText || '')); assert.equal(await g.locator('.ft-one').count(), 0);
  await g.evaluate(() => document.querySelector('#sClearFt').click()); await g.waitForFunction(() => /불러온 데이터 없음/.test(document.querySelector('.ft-n')?.innerText || ''));
  assert.deepEqual(errs, []); await c.close();
});
await step('WX 탭 ATIS: 키 저장, 공항 코드만 요청, 표시, 끊김·잘못된 키', async () => {
  const { c, g, errs } = await open(), reqs = []; let mode = 'ok';
  await g.route('https://api.airframes.io/**', r => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-api-key' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    reqs.push(r.request()); if (mode === 'off') return r.abort();
    if (mode === '401') return r.fulfill({ status: 401, headers: cors, body: '{}' });
    const iso = m => new Date(Date.now() - m * 60000).toISOString(), row = (airport, type, m) => ({ airport, type, letter: 'R', issuedAt: iso(m), lastReceivedAt: iso(m), text: `${airport} DEMO INFO`, crcOk: true, available: true });
    r.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ data: [row('RKSI', 'departure', 200), row('RKSI', 'arrival', 3), row('WIII', null, 4)] }) });
  });
  await tab(g, 'wx'); await g.waitForTimeout(300); assert.equal(reqs.length, 0, '키 없이 요청');
  await g.click('[data-atis=set]'); await g.fill('#sAtisKey', 'demo-key-1234'); await g.click('#sSaveAtis'); await g.waitForSelector('.at-c', { state: 'attached' }); await g.click('#sClose');
  await g.waitForSelector('.at-c'); assert.equal(await g.$$eval('.at-c', x => x.length), 3); assert.equal(await g.$$eval('.at-old', x => x.length), 1); assert.match(await g.innerText('#wx'), /ATIS 없음/);
  const u = new URL(reqs[0].url()); assert.deepEqual([...u.searchParams.keys()], ['airport', 'hours']); assert.match(u.searchParams.get('airport'), /^[A-Z]{4}(,[A-Z]{4})*$/); assert.equal(reqs[0].method(), 'GET'); assert.equal(reqs[0].headers()['x-api-key'], 'demo-key-1234'); assert.ok(!reqs[0].headers().referer);
  const n = reqs.length; await tab(g, 'init'); await tab(g, 'wx'); await g.waitForTimeout(200); assert.ok(reqs.length === n, '탭을 오갈 때마다 받지 않는다');
  mode = 'off'; await g.click('[data-atis=get]'); await g.waitForFunction(() => /오프라인/.test(document.querySelector('#atisBar').textContent)); assert.equal(await g.$$eval('.at-c', x => x.length), 3, '마지막 자료 유지');
  mode = '401'; await g.click('[data-atis=get]'); await g.waitForFunction(() => /키가 맞지/.test(document.querySelector('#atisBar').textContent));
  await g.evaluate(() => document.documentElement.classList.add('night')); if (process.env.SHOT) await g.screenshot({ path: process.env.SHOT, fullPage: true });
  assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); assert.deepEqual(errs.filter(e => !/api\.airframes\.io/.test(e)), []); await c.close();
});
await step('AIP 탭: 키 저장·자동 받기, 카드·원문·필터, 카드 없는 공항, 유효일, 잘못된 키', async () => {
  const card = (lv, n, t, b, q) => ({ lv, n, t, b, d: '가상 설명', r: 'AD 2.20 · 1', q }), from = '2020-01-01T00:00Z', to = '2060-01-01T00:00Z', country = { name: '가상국', src: '가상', local: [{ k: '전이고도', v: '1 ft', r: 'ENR 1.7', q: 'DEMO TA' }], diff: [] };
  const cards = x => ({ format: 'aip-cards-v1', icao: 'RKSI', name: '가상', cc: 'KR', kind: 'cards', ed: '2020-01-01', from, to, country, arr: [], dep: [{ name: '택시', cards: [card('M', false, '속도', '1 kt', 'DEMO SPEED TEXT'), card('R', true, '소음', '<b>2</b>', 'DEMO NOISE')] }], ...x });
  const fc = (t, o) => ({ lv: 'M', t, b: '가상', d: '', r: 'DEMO-1', p: [1], ...o }), firs = b => ({ src: '가상', asof: '2060-01-01', todo: {}, firs: { ZSHA: { name: '가상', st: 'CN', log: { a: 'DEMO', b: [20, 10], n: '', r: '', p: [] } } }, states: { CN: { name: '가상국', cards: [fc('FIR 카드', { b })], em: [fc('가상 비상')] } } });
  const pack = (a, v, f) => ({ format: 'aip-cards-bundle-v1', ...(f ? { fir: firs(f) } : {}), index: { format: 'aip-cards-index-v1', ...(f ? { fir: f } : {}), airports: { RKSI: v } }, airports: { RKSI: a, WIII: { icao: 'WIII', kind: 'raw', from, to, text: 'WIII AD 2.20\nDEMO GROUND\nWIII AD 2.21\nDEMO QUIET', country } } });
  let cur = pack(cards(), 'v1'), mode = 'ok'; const reqs = [];
  const { c, g, errs } = await open(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,accept' };
  await g.route('https://api.github.com/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    reqs.push(r.request()); if (mode !== 'ok') return r.fulfill({ status: +mode, headers: cors, body: '{}' });
    r.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(r.request().url().endsWith('/index.json') ? cur.index : cur) });
  });
  assert.match(await tab(g, 'rules'), /받은 카드가 없습니다/); assert.equal(reqs.length, 0, '키 없이 요청');
  await g.click('[data-rl=set]'); await g.fill('#sRulesKey', 'demo-read-key'); await g.click('#sSaveRules'); await g.waitForSelector('.rl-b', { state: 'attached' }); await g.click('#sClose');
  assert.deepEqual(reqs.map(r => new URL(r.url()).pathname.split('/').pop()), ['index.json', 'aip-cards-bundle.json']);
  for (const r of reqs) { assert.equal(r.method(), 'GET'); assert.equal(new URL(r.url()).search, ''); assert.equal(r.headers().authorization, 'Bearer demo-read-key'); assert.ok(!r.headers().referer); }
  assert.match(await g.innerText('.rl-ap'), /RKSI[\s\S]*WIII/); assert.match(await g.innerText('.rl-ok'), /유효한 AIP/); assert.ok((await g.innerText('#rules')).includes('<b>2</b>'), '글자 그대로 표시');
  assert.ok(!await g.isVisible('text=DEMO SPEED TEXT')); await g.click('.rl-b >> nth=0'); assert.ok(await g.isVisible('text=DEMO SPEED TEXT'));
  await g.click('[data-rlk=noise]'); assert.equal(await g.$$eval('.rl-b', x => x.length), 1); await g.click('[data-rlk=all]');
  await g.click('[data-rla=arr]'); assert.match(await g.innerText('#rules'), /카드 정리 전/); await g.click('[data-rlf=raw21]'); assert.ok(await g.isVisible('text=DEMO QUIET'));
  await g.click('[data-rla=fir]'); assert.match(await g.innerText('#rules'), /경유 FIR 카드 없음/); // 이전 형식 묶음
  cur = pack(cards(), 'v1', 'F1'); await g.click('[data-rl=get]'); await g.waitForSelector('[data-rle]'); assert.deepEqual(await g.$$eval('[data-rle]', x => x.map(b => b.dataset.rle)), ['RKRR', 'ZSHA', 'VHHK', 'WIIF']); assert.match(await g.innerText('#rules'), /정리 전/);
  await g.click('[data-rle=ZSHA]'); assert.match(await g.innerText('#rules'), /TESTB 0130Z[\s\S]*DEMO · 0110 – 0120Z[\s\S]*F1[\s\S]*가상 비상/);
  cur = pack(cards(), 'v1', 'F2'); await g.click('[data-rl=get]'); await g.waitForFunction(() => /F2/.test(document.querySelector('#rules').innerText)); assert.equal(await g.getAttribute('[data-rle=ZSHA]', 'aria-pressed'), 'true'); // FIR 카드만 바뀌어도 받는다
  cur = pack(cards({ to: '2021-01-01T00:00Z' }), 'v2'); await g.click('[data-rl=get]'); await g.waitForSelector('#tabs button[data-t=rules]:has-text("판 확인")'); await g.click('[data-rla=dep]'); assert.match(await g.innerText('.rl-bad'), /유효하지 않은 AIP/);
  const n = reqs.length; await g.click('[data-rl=get]'); await g.waitForFunction(() => !document.querySelector('[data-rl=get]').disabled); assert.equal(reqs.length, n + 1, '바뀐 것이 없으면 목록만');
  mode = '404'; await g.click('[data-rl=get]'); await g.waitForFunction(() => /읽을 수 없습니다/.test(document.querySelector('#rlBar').textContent)); assert.ok(await g.isVisible('.rl-b >> nth=0'), '저장된 카드 유지');
  await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#tabs button'); await tab(g, 'rules'); await g.waitForSelector('.rl-b');
  await g.evaluate(() => document.documentElement.classList.add('night')); assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(errs, []); await c.close();
});
await step('AIP 탭 Jeppesen: 불러오기, 나란히 보기, 다름·JEPP만·바뀜 표시, 원문·그림, 유지·지우기', async () => {
  const { c, g, errs } = await open(), from = '2020-01-01T00:00Z', to = '2060-01-01T00:00Z', L = (k, v, q) => ({ k, v, r: 'ENR 1.1', q });
  const country = { name: '가상국', src: '가상', local: [L('같은 항목', '1 ft', 'DEMO SAME'), L('다른 항목', '2 kt', 'DEMO AIP TWO'), L('바뀐 항목', '3 kt', 'DEMO NEW TEXT'), L('새 항목', '4 kt', 'DEMO FOUR')], diff: [] };
  const cards = { format: 'aip-cards-bundle-v1', index: { airports: { RKSI: 'x' } }, airports: { RKSI: { icao: 'RKSI', name: '가상', cc: 'KR', kind: 'cards', ed: '2020-01-01', from, to, country, dep: [], arr: [] } } };
  const J = (k, st, aq, v, q) => ({ k, st, n: st === 'diff' ? '가상 차이 설명' : '', a: aq && { v: '-', r: 'ENR 1.1', q: aq }, j: { p: 7, v, q } }), png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const jepp = { format: 'jepp-rules-v1', src: '가상 매뉴얼', made: '2026-01-02', cmpAt: '2026-01-02', img: { 7: png }, states: { KR: { name: '가상국', prefix: ['RK'], pages: [{ p: 7, l: 'ATC DEMO-1', d: '1 JAN 26', e: '2 JAN', t: 'DEMO PAGE <b>TEXT</b>' }], cmp: [J('같은 항목', 'same', 'DEMO  SAME', '1 ft', 'JQ ONE'), J('다른 항목', 'diff', 'DEMO AIP TWO', '9 kt', 'JQ TWO'), J('바뀐 항목', 'same', 'DEMO OLD TEXT', '3 kt', 'JQ THREE'), J('저쪽만', 'jepp', null, '5 kt', 'JQ FIVE')] }, ID: { name: '가상국2', prefix: ['WI'], pages: [{ p: 8, l: 'ATC DEMOB-1', d: '', e: '', t: 'SECOND STATE' }], cmp: [] } } };
  const put = async (name, d) => { await g.setInputFiles('#trFile', { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); await g.waitForTimeout(500); };
  let said = ''; g.on('dialog', x => { said = x.message(); x.accept().catch(() => { }); }); // 앱의 안내 창(open()에서 처리하면 무시)
  await put('a.json', jepp); assert.match(await g.innerText('#tabs button[data-t=rules]'), /JEPP/); await tab(g, 'rules'); await g.click('[data-rla=arr]'); await g.click('[data-rlf=jepp]'); await g.click('[data-rlf=jp8]'); await g.waitForSelector('text=SECOND STATE', { state: 'visible' }); // AIP 카드가 없어도 원문. 그림이 없는 쪽은 글자로
  assert.match(await g.innerText('#rules'), /아직 AIP와 대조하지 않았습니다/);
  await put('b.json', cards); await g.click('[data-rla=dep]'); assert.match(await g.innerText('[data-rlf=loc]'), /5건 · JEPP와 다름 1 · 다시 대조 1 · JEPP만 1/); await g.click('[data-rlf=loc]');
  const r = await g.$$eval('.rl-r:has(> b)', x => x.map(y => y.innerText.replace(/\s+/g, ' ')));
  assert.match(r[0], /다른 항목 AIP와 JEPP 다름 AIP 2 kt JEPP 9 kt 가상 차이 설명 AIP · ENR 1\.1 · 2020-01-01판 DEMO AIP TWO JEPP · ATC DEMO-1 · 개정 1 JAN 26 · 발효 2 JAN JQ TWO/);
  assert.match(r[1], /바뀐 항목 AIP가 바뀜/); assert.match(r[2], /저쪽만 JEPP만 5 kt/); assert.match(r[3], /같은 항목 AIP와 JEPP 같음/); assert.match(r[4], /새 항목 JEPP 대조 전/);
  assert.equal(await g.$$eval('.rl-im img', x => x.length), 0, '펼치기 전에는 그림을 읽지 않는다'); await g.click('[data-rlf=jepp]'); await g.click('[data-rlf=jp7]'); await g.waitForSelector('.rl-im img'); assert.ok(!await g.isVisible('.rl-jp .rl-raw'), '그림이 있으면 영어 글자는 없다'); assert.match(await g.innerText('#rules'), /한글 번역은 아직 없습니다/);
  await put('c.json', { ...jepp, made: 'x' }); assert.match(said, /형식이 다릅니다/); assert.ok(await g.isVisible('.rl-jp'), '잘못된 파일이면 이전 자료 유지');
  await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#tabs button'); await tab(g, 'rules'); await g.waitForSelector('[data-rlf=jepp]');
  await g.click('[data-rlf=loc]'); await g.evaluate(() => document.documentElement.classList.add('night')); assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await g.evaluate(() => document.querySelector('#sClearJepp').click()); await g.waitForFunction(() => !document.querySelector('[data-rlf=jepp]')); assert.ok(await g.isVisible('[data-rlf=loc]'), 'AIP 카드는 남는다');
  assert.deepEqual(errs, []); await c.close();
});
await step('AIP 탭 Jeppesen 한글 번역: 번역이 먼저, 쪽 그림만 접혀 있음, 원문이 바뀌면 표시', async () => {
  const { c, g, errs } = await open(), T = 'DEMO shall ONE <i>1</i> DEMO should TWO', src = q => [['ATC DEMO-1', q]];
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', mk = (t, pic = {}) => ({ format: 'jepp-rules-v1', src: '가상 매뉴얼', made: '2060-01-01', img: pic, states: { KR: { name: '가상국', prefix: ['RK'], cmp: [], pages: [{ p: 7, l: 'ATC DEMO-1', d: '1 JAN 26', e: '', t }], ko: { at: '2060-01-01', pages: { 'ATC DEMO-1': T }, secs: [{ h: '가상 주제', i: [{ t: '하나 <i>1</i>', lv: 'M', w: 'shall', src: src('DEMO shall ONE <i>1</i>'), s: ['아래 항목'] }, { t: '둘', v: 'FL999', lv: 'R', w: 'should', src: src('DEMO should TWO') }] }] } } } });
  const put = async d => { await g.setInputFiles('#trFile', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); await g.waitForTimeout(500); };
  await put(mk(T, { 7: PNG })); await tab(g, 'rules'); await g.click('[data-rla=dep]'); assert.match(await g.innerText('[data-rlf=jepp]'), /한글 번역 · 가상국[\s\S]*1개 주제 · 원문 1쪽/); await g.click('[data-rlf=jepp]');
  assert.match((await g.innerText('.ko')).replace(/\s+/g, ' '), /가상 주제 ATC DEMO-1 의무 · shall 하나 <i>1<\/i> 아래 항목 권고 · should 둘 FL999/); await g.click('[data-rlf=jp7]'); await g.waitForSelector('.rl-im img'); assert.ok(!await g.isVisible('.rl-jp .rl-raw'), '그림이 있으면 영어 글자는 없다'); assert.ok(!(await g.innerText('#rules')).includes('다시 번역'));
  await put(mk(T)); await g.waitForSelector('.rl-jp .rl-raw', { state: 'visible' }); // 그림이 없는 쪽은 글자로 보여준다
  await put(mk(T.replace('TWO', 'THREE'))); assert.match(await g.innerText('[data-rlf=jepp]'), /다시 번역 필요/); assert.deepEqual(await g.$$eval('.ko > section > ul > li', x => x.map(y => y.innerText.includes('다시 번역 필요'))), [false, true]); assert.match(await g.innerText('[data-rlf=jp7]'), /다시 번역 필요/);
  await g.evaluate(() => document.documentElement.classList.add('night')); assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(errs, []); await c.close();
});
if (kind === 'chromium') await step('오프라인에서 다시 열린다', async () => { // webkit 자동화는 오프라인 서비스워커 시험을 지원하지 않는다
  const { c, g } = await open(); await g.evaluate(async () => { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; });
  await g.waitForTimeout(1500); await c.setOffline(true); await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#tabs button'); for (const t of await tabIds(g)) await tab(g, t); await c.close();
});
await browser.close(); server.close();
console.log(fail ? `실패 ${fail}건` : '모두 통과'); process.exit(fail ? 1 : 0);
