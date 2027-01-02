// 공항 지도 파일에 차트 대조 보정을 적용한다 (OSM 원본에 이름이 없거나 주기장이 빠진 곳):
//   node tools/fix-airport.mjs RKSI      → tools/airport-fix-RKSI.json을 airports/RKSI.js에 적용 (다시 실행해도 결과 같음)
// 보정 파일에는 위치(미터, 활주로 중심 기준)와 이름만 있다. 회사 차트 그림·도형은 저장소에 넣지 않는다.
//  - twyNames: [이름, x, y] — 그 자리에서 20m 이내 가장 가까운 '이름 없는' 유도로에 이름을 붙인다 (8m 안에 다른 이름 유도로가 있으면 붙이지 않음)
//  - stands:   {번호: [x, y]} — OSM에 없는 주기장만 추가한다 (있는 것은 OSM 위치 유지). 차트 글자 위치라 ±45m 오차가 있다
// build-airport.mjs로 다시 만든 뒤에는 이 도구를 한 번 더 실행한다.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const icao = process.argv[2];
if (!/^[A-Z]{4}$/.test(icao || '')) { console.error('사용법: node tools/fix-airport.mjs <ICAO>'); process.exit(1); }
const f = path.join(dir, 'airports', `${icao}.js`), fix = JSON.parse(fs.readFileSync(path.join(dir, 'tools', `airport-fix-${icao}.json`), 'utf8'));
const src = fs.readFileSync(f, 'utf8'), head = src.slice(0, src.indexOf('export default'));
const D = JSON.parse(src.slice(src.indexOf('export default') + 14).replace(/;\s*$/, ''));
const dec = p => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 10, y / 10]); } return o; };
const dseg = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t); };
const dist = (q, pts) => { let m = 1e9; for (let i = 0; i + 1 < pts.length; i++) m = Math.min(m, dseg(q, pts[i], pts[i + 1])); return m; };
const T = D.twy.map(t => ({ t, pts: dec(t.p) }));
let named = 0, skipped = [];
for (const [name, x, y] of fix.twyNames || []) {
  const ds = T.map(o => ({ o, d: dist([x, y], o.pts) })).sort((a, b) => a.d - b.d);
  const near = ds.find(e => e.o.t.ref && e.o.t.ref !== name && e.d < 8), un = ds.find(e => !e.o.t.ref && e.d <= 20);
  if (un && !near) { un.o.t.ref = name; named++; }
  else if (ds.find(e => e.o.t.ref === name && e.d <= 20)) named++;
  else skipped.push(name);
}
const have = new Set(D.stand.map(s => s.ref)); let added = 0;
const fixRefs = new Set(Object.keys(fix.stands || {}));
for (const [ref, [x, y]] of Object.entries(fix.stands || {})) if (!have.has(ref)) D.stand.push({ ref, p: [Math.round(x * 10), Math.round(y * 10)] });
added = D.stand.filter(s => fixRefs.has(s.ref) && s.p[0] === Math.round(fix.stands[s.ref][0] * 10) && s.p[1] === Math.round(fix.stands[s.ref][1] * 10)).length;
const note = `// 차트 대조 보정: 유도로 이름 ${named}곳, 주기장 ${added}곳 추가 (tools/fix-airport.mjs)\n`;
fs.writeFileSync(f, head.replace(/\/\/ 차트 대조 보정.*\n/, '') + note + `export default ${JSON.stringify(D)};\n`);
console.log(`${icao}: 유도로 이름 ${named}곳 붙임, 주기장 ${added}곳 추가` + (skipped.length ? ` · 건너뜀 ${skipped.join(' ')}` : ''));
