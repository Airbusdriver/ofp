// 도착 안내방송 알림 시각 계산 (pa.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { paTimes, paDue, paLeft } from '../pa.js';

const M = 60000, eta = Date.UTC(2030, 0, 16, 0, 20);
test('도착 40분 전부터 도착 전까지만, 완료·다시 알림 반영', () => {
  const t = paTimes(eta, ''); assert.equal(t.due, Date.UTC(2030, 0, 15, 23, 40));
  assert.equal(paDue(t, {}, t.due - 1), false); assert.equal(paDue(t, {}, t.due), true); assert.equal(paDue(t, {}, eta), false);
  assert.equal(paDue(t, { done: true }, t.due), false); assert.equal(paDue(t, { snooze: t.due + 5 * M }, t.due + 4 * M), false); assert.equal(paDue(t, { snooze: t.due + 5 * M }, t.due + 5 * M), true);
  assert.equal(paLeft(t, t.due), 40); assert.equal(paDue(null, {}, eta), false);
});
test('수정 ETA는 자정을 넘어도 가까운 날짜로, 잘못된 값은 무시', () => {
  assert.equal(paTimes(eta, '2350').eta, Date.UTC(2030, 0, 15, 23, 50)); assert.equal(paTimes(eta, '0100').eta, Date.UTC(2030, 0, 16, 1, 0));
  assert.equal(paTimes(eta, '2575').eta, eta); assert.equal(paTimes(NaN, ''), null);
});
