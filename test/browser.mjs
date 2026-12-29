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
  assert.deepEqual(errs, []); await c.close();
});
if (kind === 'chromium') await step('오프라인에서 다시 열린다', async () => { // webkit 자동화는 오프라인 서비스워커 시험을 지원하지 않는다
  const { c, g } = await open(); await g.evaluate(async () => { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; });
  await g.waitForTimeout(1500); await c.setOffline(true); await g.reload(); await g.click('#btnLast'); await g.waitForSelector('#tabs button'); for (const t of await tabIds(g)) await tab(g, t); await c.close();
});
await browser.close(); server.close();
console.log(fail ? `실패 ${fail}건` : '모두 통과'); process.exit(fail ? 1 : 0);
