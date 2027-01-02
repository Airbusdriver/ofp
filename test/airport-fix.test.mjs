// 공항 지도 차트 대조 보정 (tools/fix-airport.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import rksi from '../airports/RKSI.js';
import { prepAirport, buildAirMap } from '../airmap.js';
import { applyFix } from '../tools/fix-airport.mjs';
import { joinRings } from '../tools/build-airport.mjs';
import { readdirSync } from 'node:fs';
import { read, ROOT } from './helpers.mjs';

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
  assert.equal(closed('TWY R99 CLSD').draw.length, 0); // 지도에 선이 없는 유도로는 칠하지 않고 목록에 남긴다
  assert.match(closed('TWY R99 CLSD').missed[0].why, /지도에 없는 이름: TWY R99/);
});

test('추가한 유도로가 이웃 유도로에 이어지고 폐쇄 NOTAM이 칠해진다', () => {
  const join = { RE: 'A', R22: 'R17', R23: 'R17', R25: 'R17', R1: 'R17', R4: 'RW', M15: 'R4', A15: 'R1' };
  assert.deepEqual(fix.add.map(a => a[0]).sort(), Object.keys(join).sort());
  for (const [n, to] of Object.entries(join)) {
    const e = A.twy.filter(t => t.ref === n).flatMap(t => [t.p[0], t.p.at(-1)]), L = A.twy.filter(t => t.ref === to);
    assert.ok(e.some(q => L.some(t => dist(q, t.p) < 10)), `${n} → ${to}`);
    const m = closed(`TWY ${n} CLSD`); assert.equal(m.draw.length, 1, n); assert.deepEqual(m.missed, [], n);
  }
});

test('M9·M10 이름을 바로잡고 없어진 유도로·주기장을 지운다', () => {
  const at = (n, q) => A.twy.some(t => t.ref === n && dist(q, t.p) < 3), [, , x, y] = fix.rename[0];
  assert.ok(at('M10', [x, y])); assert.ok(!at('M9', [x, y]));
  assert.equal(closed('TWY M9 CLSD').draw.length, 1);
  for (const r of fix.dropStands) assert.ok(!A.stand.some(s => s.ref === r), r);
  for (const [a, b, ref] of fix.drop) assert.ok(!A.twy.some(t => t.ref === (ref || '') && dist([a, b], t.p) < 1), `${a},${b}`);
});

test('나뉜 건물 외곽선을 한 바퀴로 잇는다', async () => {
  assert.deepEqual(joinRings([[0, 0, 100, 0], [100, 100, 0, -100], [100, 100, -100, 0, 0, -100]]), [[0, 0, 100, 0, 0, 100, -100, 0, 0, -100]]); // 가운데 조각은 방향이 반대
  for (const f of readdirSync(new URL('airports/', ROOT)).filter(f => /^[A-Z]{4}\.js$/.test(f))) for (const p of prepAirport((await import(`../airports/${f}`)).default).bld) assert.ok(Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 1, f);
});

test('점이 선에서 벗어나면 적용하지 않고 알린다', () => {
  const D = { twy: [{ ref: '', p: [0, 0, 1000, 0] }], stand: [] }, r = applyFix(D, { made: 'x', names: [['P', 50, 10], ['Q', 50, 1]] });
  assert.deepEqual([r.miss, D.twy[0].ref], [['P'], 'Q']);
});
