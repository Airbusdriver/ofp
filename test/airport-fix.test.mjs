// 공항 지도 차트 대조 보정 (tools/fix-airport.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import rksi from '../airports/RKSI.js';
import { prepAirport, buildAirMap } from '../airmap.js';
import { applyFix } from '../tools/fix-airport.mjs';
import { read } from './helpers.mjs';

const fix = JSON.parse(read('tools/airport-fix-RKSI.json')), A = prepAirport(rksi);
const seg = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t); };
const dist = (q, p) => Math.min(...p.slice(1).map((b, i) => seg(q, p[i], b)));
const closed = E => buildAirMap({ notams: [{ key: 'k', id: 'Z0001/30', sect: 'DEP', sectIcao: 'RKSI', E, cat: 'TAXIWAY', a: { status: 'rel', notes: [] } }] }, 'RKSI', A);

test('RKSI 파일에 보정이 들어 있다', () => {
  assert.equal(rksi.fix, fix.made);
  for (const [n, x, y] of fix.names) assert.ok(A.twy.some(t => t.ref === n && dist([x, y], t.p) < 3), n);
  for (const [r, p] of Object.entries(fix.stands)) { const s = A.stand.filter(s => s.ref === r); assert.equal(s.length, 1, r); assert.ok(Math.hypot(s[0].x - p[0], s[0].y - p[1]) < .2, r); }
});

test('보정한 주기장이 유도로 선 위에 있지 않다', () => {
  const named = A.twy.filter(t => /^(R1|R4|RW|M\d*|N|A\d*)$/.test(t.ref)), on = Object.entries(fix.stands).filter(([, p]) => named.some(t => dist(p, t.p) < 30)).map(([r]) => r);
  assert.deepEqual(on, []);
});

test('보정한 이름의 폐쇄 NOTAM이 지도에 칠해진다', () => {
  for (const [E, n] of [['TWY P5 CLSD', 1], ['TWY RW CLSD', 1], ['STAND 216 CLSD', 1], ['STAND 517 CLSD', 1]]) { const m = closed(E); assert.equal(m.draw.length, n, E); assert.deepEqual(m.missed, [], E); }
  assert.equal(closed('TWY RE CLSD').draw.length, 0); // 지도에 선이 없는 유도로는 칠하지 않고 목록에 남긴다
  assert.match(closed('TWY RE CLSD').missed[0].why, /지도에 없는 이름: TWY RE/);
});

test('점이 선에서 벗어나면 적용하지 않고 알린다', () => {
  const D = { twy: [{ ref: '', p: [0, 0, 1000, 0] }], stand: [] }, r = applyFix(D, { made: 'x', names: [['P', 50, 10], ['Q', 50, 1]] });
  assert.deepEqual([r.miss, D.twy[0].ref], [['P'], 'Q']);
});
