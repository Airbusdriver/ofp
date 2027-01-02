// '할 일' 탭 시각 모으기 (todo.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTodo, sortTodo, restSwaps, shifter } from '../todo.js';
import { parseInit } from '../init.js';
import { parseSr } from '../sr.js';
import { parseEdto } from '../edto.js';
import { enrouteList } from '../enroute.js';
import { DEMO, DEMO_EDTO, parse } from './helpers.mjs';

const M = 60000, hhmm = t => new Date(t).toISOString().slice(11, 16).replace(':', '');
const FIR = { states: { XX: { cards: [], em: [] } }, firs: { VHHK: { name: '홍콩', st: 'XX', log: { a: 'VHHH', b: [30, 15], p: [] } }, WIIF: { name: '자카르타', st: 'XX', log: { a: 'WIIF', p: [] } } } };
function make(txt = DEMO, more = {}) {
  const r = parse(txt), { ofp, ctx, T } = r, P = n => ctx.pts.find(p => p.name === n);
  return { ctx, P, src: { ofp, ctx, firs: enrouteList(FIR, ofp, ctx), steps: parseInit(T, ofp).steps, sr: parseSr(T, ofp, ctx), refile: 'DEMOC', ...more } };
}
const find = (T, s) => T.items.find(x => x.x.includes(s));

test('OFP 값이 시간순으로 모인다', () => {
  const T = buildTodo(make().src);
  assert.deepEqual(T.items.map(x => x.t), T.items.map(x => x.t).sort((a, b) => a - b));
  for (const [s, t] of [['이륙', '0100'], ['ZSHA', '0130'], ['FL350 → FL370', '0330'], ['REFILE 결심점 DEMOC', '0330'], ['WIIF 자카르타 진입', '0630'], ['도착', '0800']]) assert.equal(hhmm(find(T, s).t), t, s);
  const l = find(T, '로그온 VHHH'); assert.deepEqual([hhmm(l.t), hhmm(l.t2), hhmm(l.till)], ['0300', '0315', '0330']);
  assert.match(find(T, 'WIIF 자카르타').s, /CPDLC WIIF/, '시각이 없는 로그온은 FIR 줄에 적는다');
  assert.equal(new Set(T.items.map(x => x.id)).size, T.items.length, 'id는 겹치지 않는다');
});
test('ATO 보정은 그 지점부터 뒤만 옮긴다. 휴식과 이륙은 그대로', () => {
  const m = make(), a = m.P('DEMOB'), ato = { name: 'DEMOB', cum: a.cum, t: m.ctx.eto(a.cum) + 7 * M }, rest = [{ name: 'A', segs: [{ t: 'd', m: 200 }, { t: 'r', m: 60 }] }];
  const A = buildTodo({ ...m.src, rest }), B = buildTodo({ ...m.src, rest, ato }), d = s => (find(B, s).t - find(A, s).t) / M;
  assert.deepEqual([d('이륙'), d('ZSHA'), d('VHHK'), d('로그온 VHHH'), d('REFILE'), d('도착'), d('휴식 시작')], [0, 0, 7, 7, 7, 7, 0]);
  assert.equal(shifter(m.ctx, { ...ato, name: 'XXXXX' }).ato, null); assert.equal(shifter(m.ctx, ato, ato.t + M).ato, null, '이륙보다 빠른 기록');
});
test('방송·TOD: 정보줄에서 고친 값이 우선이고, 팝업 시각과 다르면 알려 준다', () => {
  const m = make(), eta = m.ctx.eta, t = { eta, arr: eta - 40 * M, tod: eta - 30 * M, est: true }, a = m.P('DEMOB'), ato = { name: 'DEMOB', cum: a.cum, t: m.ctx.eto(a.cum) + 7 * M };
  const T = buildTodo({ ...m.src, ato, pa: { t } }); assert.deepEqual([hhmm(find(T, 'TOD').t), hhmm(find(T, '안내방송').t)], ['0737', '0727']); assert.match(find(T, '안내방송').s, /팝업은 0720Z/);
  const F = buildTodo({ ...m.src, ato, pa: { t, fixEta: true, arrDone: true } }); assert.deepEqual([hhmm(find(F, 'TOD').t), hhmm(F.eta), find(F, '안내방송').done], ['0730', '0800', true]); assert.doesNotMatch(find(F, '안내방송').s, /팝업/);
});
test('EDTO 지점, 읽지 못한 자료는 빠진다', () => {
  const r = parse(DEMO_EDTO), T = buildTodo({ ofp: r.ofp, ctx: r.ctx, edto: parseEdto(r.T, r.ofp).points });
  assert.deepEqual(T.items.map(x => x.x), ['이륙 (계획 ETD)', 'EEP1 EDTO 진입', 'ETP1 등시점', 'EXP1 EDTO 종료', '도착 (ETA)']);
});
test('미터 고도는 m와 FL을 함께, 미터·피트 경계는 오르내림으로 적지 않는다', () => {
  const m = make(), steps = [{ fl: 361, raw: 'S1100', metric: true, at: 'RKSI', cum: 0 }, { fl: 381, raw: 'S1160', metric: true, at: 'DEMOA', cum: 60 }, { fl: 380, raw: 'F380', at: 'DEMOB', cum: 90 }, { fl: 300, raw: 'F300', at: 'DEMOC', cum: 150 }, { fl: 320, raw: 'F320', at: 'ZZZZZ', cum: null }];
  assert.deepEqual(buildTodo({ ofp: m.src.ofp, ctx: m.ctx, steps }).items.filter(x => x.k === 'fl').map(x => x.x), ['Step climb 11000 m (FL361) → 11600 m (FL381)', '고도 기준 전환 11600 m (FL381) → FL380', 'Step descent FL380 → FL300']);
});
test('휴식 교대는 같은 시각을 한 줄로', () => {
  assert.deepEqual(restSwaps([{ name: 'A', segs: [{ t: 'd', m: 60 }, { t: 'r', m: 120 }, { t: 'd', m: 99 }] }, { name: 'B', segs: [{ t: 'd', m: 180 }, { t: 'r', m: 120 }] }]), [{ m: 60, s: ['A'], e: [] }, { m: 180, s: ['B'], e: ['A'] }, { m: 300, s: [], e: ['B'] }]);
});
test('지금·다음·3시간 보기·완료·숨김', () => {
  const m = make(), T = buildTodo(m.src), E = m.ctx.etd, at = (min, o) => sortTodo(T.items, E + min * M, E, T.eta, o);
  let s = at(130); assert.ok(s.now.some(x => x.x.includes('로그온 VHHH'))); assert.ok(s.next.t > E + 130 * M); assert.ok(s.list.every(x => x.t <= E + 310 * M)); assert.ok(s.more > 0); assert.equal(at(130, { all: true }).more, 0);
  const id = s.now[0].id; s = at(130, { done: { [id]: 1 } }); assert.ok(!s.now.some(x => x.id === id) && s.past.some(x => x.id === id && x.done));
  const n = at(130).next; assert.notEqual(at(130, { done: { [n.id]: 1 } }).next.id, n.id);
  assert.ok(at(130, { hide: ['fir'] }).list.every(x => x.k !== 'fir'));
  s = at(-900); assert.equal(s.live, false); assert.equal(s.list.length, T.items.length); assert.equal(s.next, null);
});
