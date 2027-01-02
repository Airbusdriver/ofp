// 공항 지도 파일 만들기 (OpenStreetMap):
//   node tools/build-airport.mjs RKSI                → Overpass API에서 받아 airports/RKSI.js 생성
//   node tools/build-airport.mjs RKSI overpass.json  → 미리 받은 파일로 생성
//   node tools/build-airport.mjs --query RKSI        → Overpass 질의문만 출력
// 끝나면 airports/manifest.js를 갱신한다. 새 파일은 sw.js FILES에 추가하고 VERSION을 올린다.
// 데이터: © OpenStreetMap contributors, ODbL 1.0 — 화면에 출처 표시 필수. 공식 항공 데이터가 아니다.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { applyFix, fixFile, say } from './fix-airport.mjs';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'airports');
export const query = ic => `[out:json][timeout:120];area["icao"="${ic}"]->.a;(way(area.a)["aeroway"~"^(runway|taxiway|taxilane|apron|terminal|parking_position)$"];relation(area.a)["aeroway"~"^(apron|terminal)$"];node(area.a)["aeroway"="parking_position"];);out geom;`;

// OSM 위치가 틀린 것으로 확인된 주기장은 넣지 않는다 (엉뚱한 곳에 칠하느니 '표시하지 못한 NOTAM'에 남긴다). OSM이 고쳐지면 지운다
// RKSI 208~215: 제2터미널 서쪽 끝 게이트인데 OSM에는 1.7km가량 떨어진 곳에 있음 (2026-12-28 확인)
const DROP_STAND = { RKSI: ['208', '209', '210', '211', '212', '213', '214', '215'] };

// OSM 관계(multipolygon)는 외곽선을 여러 조각으로 나눠 준다. 끝점이 같은 조각을 이어 한 바퀴로 만든다
// (하나씩 닫아 그리면 건물이 삼각형처럼 깨진다 — RKSI 제2터미널, v1.60.0). 입력·출력은 enc 형식
export function joinRings(list) {
  const dec = p => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) o.push([x += p[i], y += p[i + 1]]); return o; };
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 2, end = p => p[p.length - 1], ring = p => same(p[0], end(p)); // 0.2m
  const out = [], open = [];
  for (const e of list) { const p = dec(e); if (ring(p)) out.push(e); else open.push(p); }
  while (open.length) {
    let p = open.shift();
    while (!ring(p)) {
      const i = open.findIndex(q => same(end(p), q[0]) || same(end(p), end(q))); if (i < 0) break;
      const q = open.splice(i, 1)[0]; p = p.concat((same(end(p), q[0]) ? q : q.reverse()).slice(1));
    }
    out.push(p.flatMap((z, i) => i ? [z[0] - p[i - 1][0], z[1] - p[i - 1][1]] : z));
  }
  return out;
}

export function convert(icao, j) {
  const el = j.elements || [], all = [];
  for (const e of el) { if (e.type === 'node') all.push([e.lat, e.lon]); for (const g of e.geometry || []) if (g) all.push([g.lat, g.lon]); }
  if (!all.length) throw new Error(`${icao}: 요소가 없습니다`);
  const rw = el.filter(e => e.type === 'way' && e.tags?.aeroway === 'runway' && e.geometry).flatMap(e => e.geometry), cs = rw.length ? rw.map(g => [g.lat, g.lon]) : all;
  const mid = k => { const v = cs.map(c => c[k]); return (Math.min(...v) + Math.max(...v)) / 2; };
  const c = [+mid(0).toFixed(6), +mid(1).toFixed(6)], kx = 111320 * Math.cos(c[0] * Math.PI / 180), ky = 111132;
  const xy = g => [Math.round((g.lon - c[1]) * kx * 10), Math.round((g.lat - c[0]) * ky * 10)];
  const enc = gs => { const o = []; let x = 0, y = 0; for (const g of gs) { const [a, b] = xy(g); if (o.length && a === x && b === y) continue; o.push(a - x, b - y); x = a; y = b; } return o; };
  const out = { icao, source: 'OpenStreetMap', credit: '© OpenStreetMap contributors (ODbL)', date: (j.osm3s?.timestamp_osm_base || '').slice(0, 10), c, rwy: [], twy: [], apron: [], bld: [], stand: [] };
  const closed = g => g.length > 3 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
  const seen = new Set();
  for (const e of el) {
    const t = e.tags || {}, a = t.aeroway, ref = (t.ref || '').trim();
    if (e.type === 'relation') { for (const m of e.members || []) if (m.role !== 'inner' && m.geometry?.length > 2) (a === 'terminal' ? out.bld : out.apron).push(enc(m.geometry.filter(Boolean))); continue; }
    if (a === 'parking_position') {
      if (!ref || seen.has(ref) || DROP_STAND[icao]?.includes(ref)) continue; seen.add(ref);
      const g = e.type === 'node' ? e : e.geometry[e.geometry.length - 1]; out.stand.push({ ref, p: xy(g) }); continue;
    }
    if (e.type !== 'way' || !e.geometry) continue;
    const g = e.geometry.filter(Boolean), area = t.area === 'yes';
    if (a === 'runway') { if (!(area && closed(g))) out.rwy.push({ ref: ref || (t.name || ''), p: enc(g) }); }
    else if (a === 'taxiway' || a === 'taxilane') { if (area && closed(g)) out.apron.push(enc(g)); else out.twy.push({ ref: ref || (/^[A-Z]{1,2}\d{0,3}[A-Z]?$/.test(t.name || '') ? t.name : ''), p: enc(g) }); }
    else if (a === 'apron') out.apron.push(enc(g));
    else if (a === 'terminal') out.bld.push(enc(g));
  }
  out.apron = joinRings(out.apron); out.bld = joinRings(out.bld);
  return out;
}
export function writeManifest() {
  const ids = fs.readdirSync(dir).filter(f => /^[A-Z]{4}\.js$/.test(f)).map(f => f.slice(0, 4)).sort();
  fs.writeFileSync(path.join(dir, 'manifest.js'), `// tools/build-airport.mjs가 만든다. 지도 데이터가 있는 공항 목록\nexport default ${JSON.stringify(ids)};\n`);
  return ids;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a[0] === '--query') { console.log(query(a[1])); process.exit(0); }
  const [icao, file] = a;
  if (!/^[A-Z]{4}$/.test(icao || '')) { console.error('사용법: node tools/build-airport.mjs <ICAO> [overpass.json]'); process.exit(1); }
  let j;
  if (file) j = JSON.parse(fs.readFileSync(file, 'utf8'));
  else { const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'ofp-summary-build/1.0 (+https://github.com/Airbusdriver/ofp)' }, body: new URLSearchParams({ data: query(icao) }) }); if (!r.ok) throw new Error(`Overpass ${r.status}`); j = await r.json(); }
  const o = convert(icao, j);
  if (fs.existsSync(fixFile(icao))) console.log(`${icao}: ${say(applyFix(o, JSON.parse(fs.readFileSync(fixFile(icao), 'utf8'))))}`);
  const f = path.join(dir, `${icao}.js`);
  fs.writeFileSync(f, `// ${icao} 공항 지도 — ${o.credit}, ${o.date} 기준. 참고용(공식 항공 데이터 아님)\nexport default ${JSON.stringify(o)};\n`);
  const named = o.twy.filter(t => t.ref).length;
  console.log(`${icao}: 활주로 ${o.rwy.map(r => r.ref).join(' ')} · 유도로 ${o.twy.length}(이름 있음 ${named}) · 주기장 ${o.stand.length} · ${(fs.statSync(f).size / 1024).toFixed(0)}KB`);
  console.log('manifest:', writeManifest().join(' '));
}
