// clearance 요청 시점 (clr.js)과 AIP 읽기 (tools/fetch-clr.mjs). 문구는 가상 문장이다
import test from 'node:test';
import assert from 'node:assert/strict';
import { clrRule, clrTimes, clrSrc, checkClr, BASE } from '../clr.js';
import { pick, merge, plain } from '../tools/fetch-clr.mjs';

const M = 60000, etd = Date.UTC(2027, 0, 10, 0, 5);
test('기준 시각을 넣으면 그 값, 없으면 ETD 기준. 자정을 넘어도 맞다', () => {
  const r = clrRule('RKSI', etd, null), t = clrTimes(r, etd, ''); assert.equal(t.at, etd - 10 * M); assert.equal(t.to, etd + 5 * M); assert.equal(t.est, true);
  assert.equal(clrTimes(r, etd, '2355').base, Date.UTC(2027, 0, 9, 23, 55)); assert.equal(clrTimes(r, etd, '2355').est, false);
});
test('DCL이 음성보다 우선. 모르는 공항은 추측하지 않고 직접 넣은 값만 쓴다', () => {
  assert.equal(clrRule('RJTT', etd, null).m, 15); assert.match(clrSrc(clrRule('RJTT', etd, null)), /DCL.*음성은 5분 전/);
  for (const a of ['ZSPD', 'LIRF', 'RCTP']) { const r = clrRule(a, etd, null); assert.ok(r.none); assert.equal(clrTimes(r, etd, ''), null); assert.ok(clrSrc(r)); }
  assert.equal(clrTimes(clrRule('ZSPD', etd, null, 25), etd, '').at, etd - 25 * M);
  const w = clrRule('WIII', etd, null); assert.equal(clrTimes(w, etd, '').at, etd - 25 * M); assert.match(clrSrc(w), /25분 전.*사용자 지정/); assert.equal(clrRule('WIII', etd, null, 30).m, 30); // 자카르타: 사용자 지정, 직접 고치면 그 값
});
test('받은 자료: 비행일에 맞는 판, 바뀐 값 표시, 형식이 틀린 공항만 버림', () => {
  const d = checkClr({ format: 'clr-v1', air: { RKSI: { chk: '2027-01-07', ed: [{ from: '2026-12-23', m: 10, e: 5 }, { from: '2027-01-20', m: 15, e: 5 }] }, VHHH: { chk: '2027-01-07', ed: [{ from: 'x', m: 40 }] }, NZAA: { chk: '2027-01-07', ref: '시동', how: '음성', sec: 'x', ed: [{ from: '2026-11-26', m: 15, e: null }] } } });
  assert.equal(clrRule('RKSI', etd, d).m, 10); const n = clrRule('RKSI', Date.UTC(2027, 0, 25), d); assert.equal(n.m, 15); assert.match(clrSrc(n), /이전 판은 10분 전/);
  assert.equal(d.air.VHHH, undefined); assert.equal(clrRule('VHHH', etd, d).m, 40); assert.equal(clrRule('NZAA', etd, d).m, 15); assert.equal(checkClr({ format: 'x' }), null);
  assert.match(clrSrc(clrRule('RKSI', etd, null), Date.UTC(2027, 3, 1)), /오래됨/);
});
test('AIP 읽기: 숫자가 서로 다르거나 문구가 없으면 실패, 삭제 표시 글은 무시', () => {
  assert.deepEqual(pick('RKSI', plain('from TOBT -<b>10</b>&nbsp;minutes(in case X, EOBT -10 minutes) to +5 minutes ... TOBT –10 minutes to +5 minutes')), { m: 10, e: 5 });
  assert.throws(() => pick('RKSI', 'TOBT -10 minutes to +5 minutes TOBT -15 minutes to +5 minutes'), /다름/); assert.throws(() => pick('VHHH', 'nothing'), /찾지/);
  assert.equal(pick('RKSI', plain('<span class="AmdtDeletedAIRAC">TOBT -15 minutes to +5 minutes</span> TOBT -10 minutes to +5 minutes')).m, 10);
});
test('판 합치기: 같은 값이면 늘리지 않고, 바뀌면 이전 판을 남긴다', () => {
  const o = { ed: [{ from: '2026-12-23', m: 10, e: 5 }], chk: '2026-12-30' };
  assert.equal(merge(o, [{ from: '2026-12-23', m: 10, e: 5 }, { from: '2027-01-20', m: 10, e: 5 }], '2027-01-07').ed.length, 1);
  const n = merge(o, [{ from: '2027-01-20', m: 15, e: 5 }], '2027-01-21'); assert.deepEqual(n.ed.map(x => x.m), [10, 15]); assert.equal(n.chk, '2027-01-21');
  assert.deepEqual(merge(n, [{ from: '2027-01-20', m: 20, e: 5 }], 'z').ed.map(x => x.m), [10, 20]);
});
test('기본값에는 근거가 있다', () => { for (const [k, a] of Object.entries(BASE)) assert.ok(a.ed ? a.ref && a.how && a.sec && a.chk : a.note, k); });
