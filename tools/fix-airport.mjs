// 공항 지도 차트 대조 보정: tools/airport-fix-<ICAO>.json을 OSM 데이터에 적용한다.
//   build-airport.mjs가 공항 파일을 만들 때 자동으로 적용한다.
//   node tools/fix-airport.mjs RKSI  → 이미 있는 airports/RKSI.js에 적용 (이미 적용한 파일이면 멈춘다)
// 보정 파일에는 이름과 점의 위치만 둔다(m, 활주로 중심 c 기준 동·북). 차트 그림은 넣지 않는다.
//   names  [이름, x, y]   그 점을 지나는 '이름 없는' 유도로 선에 이름을 붙인다
//   drop   [x, y, 이름?]  그 점을 지나는 이름 없는 선(이름을 적으면 그 이름의 선)을 지운다 (없어진 옛 유도로)
//   rename [옛 이름, 새 이름, x, y]  이름이 틀린 선을 고친다
//   dropStands [번호]     없어진 옛 주기장을 지운다
//   cut    {on, at, keep, name, dropRest}  on을 지나는 선을 at에서 나눠 keep 쪽에만 이름을 붙인다. dropRest면 나머지는 지운다
//   add    [이름, [x, y, x, y, …]]  OSM에 없는 유도로의 중심선을 간단한 꺾은선으로 넣는다 (사용자 승인 2027-01-02)
//   stands {번호: [x, y]} 주기장 위치를 바꾸거나 추가한다
// 점이 선에서 3m 넘게 떨어지면 적용하지 않고 알린다 (가까운 다른 선에 잘못 붙이지 않게). OSM을 새로 받은 뒤 나오면 보정 파일을 다시 확인한다.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), TOL = 3;
const dec = p => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 10, y / 10]); } return o; };
const enc = pts => { const o = []; let x = 0, y = 0; for (const [a, b] of pts.map(p => p.map(v => Math.round(v * 10)))) { if (o.length && a === x && b === y) continue; o.push(a - x, b - y); x = a; y = b; } return o; };
function near(q, pts) { // 선까지 거리와 가장 가까운 점
  let m = { d: Infinity };
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), p = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < m.d) m = { d, i, p };
  }
  return m;
}
export const fixFile = icao => path.join(root, 'tools', `airport-fix-${icao}.json`);
export function applyFix(D, fix) {
  const miss = [], find = (q, ref = '') => { let b = null; for (const t of D.twy) { if (t.ref !== ref) continue; const d = near(q, dec(t.p)).d; if (d <= TOL && (!b || d < b.d)) b = { t, d }; } return b?.t; };
  const n = { names: 0, drop: 0, cut: 0, add: 0, moved: 0, added: 0, gone: 0 };
  for (const q of fix.drop || []) { const t = find(q, q[2]); if (!t) { miss.push(`drop ${q}`); continue; } D.twy.splice(D.twy.indexOf(t), 1); n.drop++; }
  for (const [a, b, x, y] of fix.rename || []) { const t = find([x, y], a); if (!t) { miss.push(`${a}→${b}`); continue; } t.ref = b; n.names++; }
  for (const c of fix.cut || []) {
    const t = find(c.on), pts = t && dec(t.p), k = t && near(c.at, pts);
    if (!t || k.d > TOL) { miss.push(`cut ${c.name}`); continue; }
    const A = [...pts.slice(0, k.i + 1), k.p], B = [k.p, ...pts.slice(k.i + 1)], g = P => Math.min(...P.map(p => Math.hypot(p[0] - c.keep[0], p[1] - c.keep[1]))), [K, R] = g(A) < g(B) ? [A, B] : [B, A];
    D.twy.splice(D.twy.indexOf(t), 1, { ref: c.name, p: enc(K) }, ...(c.dropRest ? [] : [{ ref: '', p: enc(R) }])); n.cut++;
  }
  for (const [name, x, y] of fix.names || []) { const t = find([x, y]); if (!t) { miss.push(name); continue; } t.ref = name; n.names++; }
  for (const [name, p] of fix.add || []) { D.twy.push({ ref: name, p: enc(Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]])) }); n.add++; }
  for (const r of fix.dropStands || []) { const i = D.stand.findIndex(s => s.ref === r); if (i < 0) miss.push(`STAND ${r}`); else { D.stand.splice(i, 1); n.gone++; } }
  for (const [ref, p] of Object.entries(fix.stands || {})) { const s = D.stand.find(s => s.ref === ref), q = p.map(v => Math.round(v * 10)); if (s) { s.p = q; n.moved++; } else { D.stand.push({ ref, p: q }); n.added++; } }
  D.fix = fix.made;
  return { ...n, miss };
}
export const say = r => `차트 대조 보정: 유도로 이름 ${r.names + r.cut} · 선 추가 ${r.add} · 옛 선 삭제 ${r.drop} · 주기장 이동 ${r.moved}·추가 ${r.added}·삭제 ${r.gone}` + (r.miss.length ? ` · 적용 못 함: ${r.miss.join(', ')}` : '');
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const icao = process.argv[2];
  if (!/^[A-Z]{4}$/.test(icao || '')) { console.error('사용법: node tools/fix-airport.mjs <ICAO>'); process.exit(1); }
  const f = path.join(root, 'airports', `${icao}.js`), src = fs.readFileSync(f, 'utf8'), i = src.indexOf('export default'), D = JSON.parse(src.slice(i + 14).trim().replace(/;$/, ''));
  if (D.fix) { console.error(`${icao}: 이미 보정한 파일입니다 (${D.fix}). build-airport.mjs로 다시 만들면 자동으로 적용됩니다`); process.exit(1); }
  const r = applyFix(D, JSON.parse(fs.readFileSync(fixFile(icao), 'utf8')));
  fs.writeFileSync(f, src.slice(0, i) + `export default ${JSON.stringify(D)};\n`); console.log(`${icao}: ${say(r)}`);
}
