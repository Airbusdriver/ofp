// PA 알림 시각 계산 (pa.js): 도착 40분 전, TOD
import test from 'node:test';
import assert from 'node:assert/strict';
import { paTimes, paDue, paLeft, findTod } from '../pa.js';
import { DEMO, parse } from './helpers.mjs';

const M = 60000, eta = Date.UTC(2030, 0, 16, 0, 20), c = { eta, etd: eta - 420 * M, tod: 390 };
test('도착 40분 전부터 도착 전까지만, 완료·다시 알림 반영', () => {
  const t = paTimes(c); assert.equal(t.arr, Date.UTC(2030, 0, 15, 23, 40)); assert.equal(t.tod, eta - 30 * M); assert.equal(t.est, true);
  assert.equal(paDue(t.arr, eta, {}, t.arr - 1), false); assert.equal(paDue(t.arr, eta, {}, t.arr), true); assert.equal(paDue(t.arr, eta, {}, eta), false);
  assert.equal(paDue(t.arr, eta, { done: true }, t.arr), false); assert.equal(paDue(t.arr, eta, { snooze: t.arr + 5 * M }, t.arr + 4 * M), false); assert.equal(paDue(t.arr, eta, { snooze: t.arr + 5 * M }, t.arr + 5 * M), true);
  assert.equal(paLeft(eta, t.arr), 40); assert.equal(paDue(null, eta, {}, eta - 1), false);
});
test('고친 ETA는 자정을 넘어도 가까운 날짜로 읽고 TOD도 같이 옮긴다. 고친 TOD가 우선', () => {
  const t = paTimes(c, { eta: '2350' }); assert.equal(t.eta, Date.UTC(2030, 0, 15, 23, 50)); assert.equal(t.tod, t.eta - 30 * M);
  assert.deepEqual([paTimes(c, { eta: '0030', tod: '0005' }).tod, paTimes(c, { tod: '0005' }).est], [Date.UTC(2030, 0, 16, 0, 5), false]);
  assert.equal(paTimes(c, { eta: '2575' }).eta, eta); assert.equal(paTimes({ eta: NaN }), null); assert.equal(paTimes({ ...c, tod: null }).tod, null);
});
test('TOD는 마지막 순항 지점과 첫 DSC 지점 사이에서만 잡는다', () => {
  const P = (lat, cum, phase, fl = null) => ({ lat, lon: 0, cum, phase, fl });
  const near = (a, b) => assert.ok(Math.abs(a - b) < .5, `${a} ${b}`);
  near(findTod([P(0, 0, 'CLB'), P(1, 20, 'CRZ', 300), P(11, 100, 'CRZ', 300), P(21, 190, 'DSC')]), 175); // 긴 구간: 착륙 100NM 전
  near(findTod([P(10, 60, 'CRZ', 300), P(11, 68, 'DSC'), P(15, 100, 'DSC')]), 68); // 첫 DSC 지점보다 뒤로 가지 않는다
  near(findTod([P(10, 60, 'CRZ', 390), P(10.1, 61, 'DSC'), P(11, 80, 'DSC')]), 60); // 마지막 순항 지점보다 앞으로 가지 않는다
  near(findTod([P(0, 0, 'CRZ', 400), P(5, 40, 'CRZ', 300), P(5, 40, 'DSC'), P(7, 60, 'DSC')]), 40); // 중간 step descent는 TOD가 아니다
  assert.equal(findTod([P(0, 0, 'CLB'), P(1, 20, 'DSC')]), null); assert.equal(findTod([P(0, 0, 'CRZ', 300), P(1, 20, 'ARR')]), null); assert.equal(findTod([]), null); assert.equal(findTod(null), null);
  const t = findTod(parse(DEMO).ctx.pts); assert.ok(t > 330 && t < 420, String(t)); // 가상 OFP: DEMOE 5:30 → WIII 7:00
});
