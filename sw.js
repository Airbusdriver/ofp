// 오프라인 캐시 — 파일을 바꾸면 VERSION을 올리세요 (도구 addon/ 파일을 바꾸면 ADDONS_VER)
const VERSION = 'nf-v1.59.0';
const FILES = ['./', './index.html', './app.js', './addons.js', './core.js', './interp.js', './decode.js', './literal.js', './trfile.js', './route.js', './route-view.js', './fuel.js', './fuel-view.js', './cont3.js', './init.js', './init-view.js', './mel.js', './mel-view.js', './meldb.js', './fcomtab.js', './notice.js', './notice-view.js', './bp.js', './bp-view.js', './rules.js', './rules-view.js', './jepp.js', './enroute.js', './enroute-view.js', './wx.js', './wx-view.js', './atis.js', './edto.js', './edto-view.js', './refile.js', './refile-view.js', './sr.js', './sr-view.js', './charts.js', './charts-load.js', './charts-view.js', './brief.js', './brief-view.js', './secy.js', './secy-view.js', './depclimb.js', './airnames.js', './acft.js', './gate.js', './gatemap.js', './regcheck.js', './cofreq.js', './asr.js', './map.js', './aptcoords.js', './live.js', './todo.js', './todo-view.js', './pa.js', './clr.js', './live-view.js', './map-view.js', './airmap.js', './airmap-view.js', './airports/manifest.js', './airports/CYYZ.js', './airports/LEBL.js', './airports/LEMD.js', './airports/LIMC.js', './airports/LIRF.js', './airports/NZAA.js', './airports/RCTP.js', './airports/RJAA.js', './airports/RJBB.js', './airports/RJFF.js', './airports/RJGG.js', './airports/RJTT.js', './airports/RKSI.js', './airports/VHHH.js', './airports/VTBS.js', './airports/WIII.js', './airports/ZSPD.js', './mapdata/manifest.js', './mapdata/fir-vatspy.js', './mapdata/land-110.js', './mapdata/land-50.js', './mapdata/lakes-50.js', './mapdata/borders-50.js', './pdf.min.mjs', './pdf.worker.min.mjs', './pdf.worker.entry.mjs', './rs-polyfill.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
// 추가 도구는 따로 저장한다: 도구 파일을 받지 못해도 OFP 본체 업데이트는 막히지 않는다
const ADDONS_VER = 'nf-addons-5';
const ADDON_FILES = ['./addon/addon.js', './addon/rest/index.html', './addon/flight/index.html', './addon/asr/index.html', './addon/asr/calc.js'];
const isAddon = url => url.startsWith(new URL('./addon/', self.registration.scope).href);
async function fillAddons() { // 빠진 도구 파일만 받는다. 모두 갖춰지면 true
  const c = await caches.open(ADDONS_VER);
  const r = await Promise.all(ADDON_FILES.map(async f => {
    if (await c.match(f)) return true;
    try { const res = await fetch(f, { cache: 'no-cache' }); if (!res.ok) return false; await c.put(f, res); return true; } catch { return false; }
  }));
  return r.every(Boolean);
}
// 이 앱이 만든 캐시(nf-)만 정리한다. 같은 주소(airbusdriver.github.io)의 다른 앱 캐시는 지우지 않는다
async function cleanup() {
  const c = await caches.open(ADDONS_VER), full = (await Promise.all(ADDON_FILES.map(f => c.match(f)))).every(Boolean); // 새 도구 파일이 다 있을 때만 이전 도구 캐시를 지운다
  for (const k of await caches.keys()) if (k.startsWith('nf-') && k !== VERSION && k !== ADDONS_VER && (full || !k.startsWith('nf-addons-'))) await caches.delete(k);
}
// 도구 파일은 설치할 때 함께 받되 실패해도, 15초를 넘겨도 설치를 막지 않는다. activate에서는 네트워크를 기다리지 않는다(그동안 화면이 멈추므로)
const fillSoon = () => Promise.race([fillAddons().catch(() => false), new Promise(r => setTimeout(r, 15000))]);
// 본체 파일은 브라우저 캐시를 건너뛰고 서버에서 새로 받는다(GitHub Pages가 10분 캐시라, 그대로 두면 새 버전 저장소에 이전 파일이 들어간다)
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(fillSoon).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(cleanup().then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'nf-addons') e.waitUntil(fillAddons().then(cleanup)); }); // 앱을 온라인으로 열 때마다 빠진 도구 파일을 채운다
async function addonMatch(req) {
  const o = { ignoreSearch: true }, hit = await (await caches.open(ADDONS_VER)).match(req, o);
  if (hit) return hit;
  for (const k of await caches.keys()) if (k.startsWith('nf-addons-')) { const h = await (await caches.open(k)).match(req, o); if (h) return h; }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (!req.url.startsWith(self.registration.scope)) return; // 앱 폴더 밖(게이트·편명 자료)은 캐시하지 않고 항상 새로 받는다
  if (req.url.startsWith(new URL('./data/', self.registration.scope).href)) return; // 자동 갱신 자료(clr.json)는 저장본에 묶이지 않게 항상 새로 받는다
  if (isAddon(req.url)) { // 도구: 저장본 우선, 없으면 네트워크. 둘 다 없으면 안내 (OFP 화면으로 대체하지 않는다)
    e.respondWith(addonMatch(req).then(hit => hit || fetch(req).catch(() => req.mode === 'navigate'
      ? new Response('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font:16px/1.6 sans-serif;padding:24px;color:#888">이 도구가 아직 기기에 저장되지 않았습니다. 온라인에서 앱을 한 번 열어 주세요.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      : Response.error())));
    return;
  }
  e.respondWith((async () => {
    // 캐시 우선. 페이지 열기(navigate) 요청이 캐시에 없으면 index.html로 대체 — 주소 뒤에 ?·# 등이 붙어도 오프라인에서 열림
    let hit = await caches.match(req, { ignoreSearch: true });
    if (!hit && req.mode === 'navigate') hit = await caches.match('./index.html') || await caches.match('./');
    if (hit) return hit; // 저장본이 있으면 뒤에서 따로 갱신하지 않는다: 파일이 하나씩 바뀌면 버전이 섞여 앱이 멈춘다. 갱신은 VERSION을 올린 install이 한꺼번에 한다
    const res = await fetch(req);
    if (res.ok && new URL(req.url).origin === location.origin) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return res;
  })());
});
