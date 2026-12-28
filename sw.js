// 오프라인 캐시 — 파일을 바꾸면 VERSION을 올리세요
const VERSION = 'nf-v1.36.0';
const FILES = ['./', './index.html', './app.js', './core.js', './interp.js', './decode.js', './literal.js', './trfile.js', './route.js', './route-view.js', './fuel.js', './fuel-view.js', './cont3.js', './init.js', './init-view.js', './mel.js', './mel-view.js', './meldb.js', './notice.js', './notice-view.js', './bp.js', './bp-view.js', './wx.js', './wx-view.js', './edto.js', './edto-view.js', './refile.js', './refile-view.js', './sr.js', './sr-view.js', './charts.js', './charts-load.js', './charts-view.js', './brief.js', './brief-view.js', './secy.js', './secy-view.js', './depclimb.js', './airnames.js', './acft.js', './gate.js', './gatemap.js', './regcheck.js', './map.js', './map-view.js', './airmap.js', './airmap-view.js', './airports/manifest.js', './airports/CYYZ.js', './airports/LEBL.js', './airports/LEMD.js', './airports/LIMC.js', './airports/LIRF.js', './airports/NZAA.js', './airports/RCTP.js', './airports/RJAA.js', './airports/RJBB.js', './airports/RJFF.js', './airports/RJGG.js', './airports/RJTT.js', './airports/RKSI.js', './airports/VHHH.js', './airports/VTBS.js', './airports/WIII.js', './airports/ZSPD.js', './mapdata/manifest.js', './mapdata/land-110.js', './mapdata/land-50.js', './mapdata/lakes-50.js', './mapdata/borders-50.js', './pdf.min.mjs', './pdf.worker.min.mjs', './pdf.worker.entry.mjs', './rs-polyfill.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (!req.url.startsWith(self.registration.scope)) return; // 앱 폴더 밖(게이트 자료)은 캐시하지 않고 항상 새로 받는다
  e.respondWith((async () => {
    // 캐시 우선. 페이지 열기(navigate) 요청이 캐시에 없으면 index.html로 대체 — 주소 뒤에 ?·# 등이 붙어도 오프라인에서 열림
    let hit = await caches.match(req, { ignoreSearch: true });
    if (!hit && req.mode === 'navigate') hit = await caches.match('./index.html') || await caches.match('./');
    const net = fetch(req).then(res => {
      if (res.ok && new URL(req.url).origin === location.origin) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
      return res;
    }).catch(() => hit || Response.error());
    return hit || net;
  })());
});
