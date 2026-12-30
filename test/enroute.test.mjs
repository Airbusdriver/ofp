// 경유 FIR: 순서·시각·조건 카드·로그온 (가상 카드 — 실제 규정이 아니다)
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEMO, parse as load } from './helpers.mjs';
import { enrouteList, okFir, manualAge } from '../enroute.js';
import { renderEnroute } from '../enroute-view.js';
import { checkBundle, rulesPair } from '../rules.js';
import { renderRules, rulesUi } from '../rules-view.js';
import { checkJepp, koState } from '../jepp.js';

const C = (t, o) => ({ lv: 'M', t, b: '<b>', d: '', r: 'DEMO-1', p: [1], ...o }), hm = t => new Date(t).toISOString().slice(11, 16);
const FIR = { src: '가상', asof: '2030-01-01', todo: { VH: ['가상국', 'PDF 1 – 2'] },
  firs: { RKRR: { name: '가', st: 'KR', log: { a: 'AAAA', b: [15, 15], n: '', r: '', p: [] } }, ZSHA: { name: '나', st: 'CN', log: { a: 'BBBB', b: [30, 10], n: '', r: '', p: [] } }, WIIF: { name: '다', st: 'ID', log: { a: 'CCCC', b: [15, 15], h: ['0000', '0001'], n: '', r: '', p: [] } } },
  states: { KR: { name: '가국', cards: [C('KR 공통')], em: [] }, CN: { name: '나국', cards: [C('들어갈 때', { into: ['TESTB', 'CN'], lev: [1, 2] }), C('반대 방향', { into: ['TESTB', 'KR'] }), C('순서', { seq: ['TESTB', 'DEMOC'] }), C('거꾸로', { seq: ['DEMOC', 'TESTB'] }), C('다른 FIR', { f: ['ZBPE'] }), C('공통')], em: [C('비상')] }, ID: { name: '다국', none: '없음 안내' } } };

test('경유 FIR 순서 · 조건 · 로그온', () => {
  const { ofp, ctx } = load(DEMO), l = enrouteList(FIR, ofp, ctx), [kr, cn, vh, id] = l;
  assert.deepEqual(l.map(r => r.icao), ['RKRR', 'ZSHA', 'VHHK', 'WIIF']);
  assert.ok(kr.first && id.last && !cn.first); assert.equal(cn.t - ctx.etd, 30 * 60000); assert.equal(cn.in, 'TESTB'); assert.equal(cn.to, 'DEMOC');
  assert.deepEqual(cn.cards.map(c => c.t), ['들어갈 때', '순서', '공통']); assert.deepEqual(cn.cards[0].plan.st, 'no'); // 배정 고도가 계획과 다르면 알린다
  const fl = ofp.wpts.find(w => w.name === 'TESTB').fl, f2 = structuredClone(FIR); f2.states.CN.cards[0].lev = [fl + 1]; assert.equal(enrouteList(f2, ofp, ctx)[1].cards[0].plan.st, 'ok'); // 미터 환산 ±1
  assert.equal(kr.lg.txt, '이륙 전'); assert.equal(hm(cn.lg.from), hm(ctx.etd)); assert.equal(cn.t - cn.lg.to, 10 * 60000); // 이륙 전으로 넘어가지 않는다
  assert.equal(vh.state, null); assert.equal(vh.todo[0], '가상국'); assert.equal(id.lg.st, 'none');
  const late = enrouteList(FIR, ofp, { ...ctx, etd: ctx.etd + 36e5, eto: c => ctx.eto(c) + 36e5, firWin: Object.fromEntries(Object.entries(ctx.firWin).map(([k, w]) => [k, w.map(x => x.map(t => t + 36e5))])) });
  assert.equal(late[1].lg.to - cn.lg.to, 36e5); assert.equal(late[1].cards.length, 3);
});
test('경유 FIR 대상 항로 · 운용시간', () => {
  const { ofp, ctx } = load(DEMO), f = structuredClone(FIR), at = (o, k = 1) => { f.firs.ZSHA.log = { b: [15, 15], n: '', r: '', p: [], ...o }; return enrouteList(f, ofp, ctx)[k].lg; };
  assert.equal(at({ a: 'X', awy: ['ZZ999'] }).st, 'na'); assert.equal(at({}).st, 'na');
  const t = enrouteList(f, ofp, ctx)[1], p = ms => hm(ms).replace(':', '');
  assert.equal(at({ a: 'X', h: [p(t.t - 9e5), p(t.t + 9e5)] }).st, 'ok'); assert.equal(at({ a: 'X', h: [p(t.out + 6e5), p(t.out + 12e5)] }).st, 'off'); assert.equal(at({ a: 'X', h: [p(t.t + 6e5), p(t.out)] }).open, t.t + 6e5);
});
test('경유 FIR 화면 · 형식 검사', () => {
  const { ofp, ctx } = load(DEMO), l = enrouteList(FIR, ofp, ctx), h = k => renderEnroute(FIR, l, k, ctx.etd);
  assert.ok(h('ZSHA').includes('&lt;b&gt;') && !h('ZSHA').includes('<b><')); assert.match(h('VHHK'), /정리 전[\s\S]*PDF 1 – 2/); assert.match(h('WIIF'), /없음 안내/); assert.match(renderEnroute(undefined, l, '', 0), /새로 받기/); assert.match(renderEnroute(FIR, [], '', 0), /읽지 못했습니다/);
  assert.equal(manualAge('2030-01-01', Date.parse('2030-02-01'), 0), 31); assert.match(renderEnroute({ ...FIR, asof: '2020-01-01' }, l, 'ZSHA', ctx.etd), /일째입니다/);
  assert.ok(okFir(FIR)); assert.ok(!okFir({ ...FIR, states: { KR: { name: 'x' } } })); assert.ok(!okFir(null));
  const b = { format: 'aip-cards-bundle-v1', index: { airports: { RKSI: 'v' } }, airports: { RKSI: { icao: 'RKSI', kind: 'raw', from: '2030-01-01', to: '2030-02-01', text: '' } } };
  assert.ok(checkBundle(b) && checkBundle({ ...b, fir: FIR })); assert.throws(() => checkBundle({ ...b, fir: { firs: 1 } }));
});
test('공항 카드 없이 Jeppesen 자료만 있어도 경유 FIR 화면이 멈추지 않는다', () => {
  const { ofp, ctx } = load(DEMO), jd = { made: '2030-01-01', states: { ZZ: { name: 'x', prefix: ['ZZ'], pages: [], cmp: [] } } }, ui = { ...rulesUi(), ap: 'fir' };
  assert.match(renderRules(null, rulesPair(null, ofp, ctx), ui, '', undefined, jd, { l: enrouteList(undefined, ofp, ctx), etd: ctx.etd }), /경유 FIR 카드 없음/);
});
test('Jeppesen 한글 번역: 원문이 바뀌면 다시 번역 필요, 형식 검사', () => {
  const mk = (pages, items) => ({ name: 'x', prefix: ['RK'], cmp: [], pages: Object.entries(pages).map(([l, t], p) => ({ p, l, d: '', e: '', t })), ko: { at: '2030-01-01', pages: { 'D-1': 'ONE shall\nTWO -5', 'D-2': 'THREE' }, secs: [{ h: '가', i: items || [{ t: '하나', lv: 'M', w: 'shall', src: [['D-1', 'ONE shall']] }, { t: '둘', v: '-5', src: [['D-1', 'TWO -5']] }, { t: '셋', s: ['넷'], src: [['D-2', 'THREE']] }] }] } });
  const at = o => { const k = koState(mk(o)); return [[...k.items].map(x => x.t), [...k.pages], k.gone]; };
  assert.deepEqual(at({ 'D-1': 'ONE  shall TWO -5', 'D-2': 'THREE' }), [[], [], []], '줄바꿈만 다르면 같은 글');
  assert.deepEqual(at({ 'D-1': 'ONE shall TWO 5', 'D-2': 'THREE' }), [['둘'], ['D-1'], []]);
  assert.deepEqual(at({ 'D-1': 'ONE shall NEW TWO -5', 'D-3': 'FOUR' }), [['셋'], ['D-1', 'D-3'], ['D-2']], '새 글만 늘어도 그 쪽을 알린다');
  assert.equal(koState({ pages: [] }), null); assert.equal(koState(null), null);
  const f = s => ({ format: 'jepp-rules-v1', made: '2030-01-01', states: { KR: s } }); assert.ok(checkJepp(f(mk({ 'D-1': 'x' }))));
  for (const bad of [{ t: 1, src: [['a', 'b']] }, { t: 'a', src: [] }, { t: 'a', lv: 'X', w: 'b', src: [['a', 'b']] }, { t: 'a', lv: 'M', src: [['a', 'b']] }, { t: 'a', s: [1], src: [['a', 'b']] }]) assert.throws(() => checkJepp(f(mk({ 'D-1': 'x' }, [bad]))));
});

test('AIP 카드: 다음 판이 함께 있으면 비행 시각에 맞는 판을 고른다', () => {
  const ed = (from, to, n) => ({ icao: 'RKSI', cc: 'KR', kind: 'cards', name: '가상', ed: from.slice(0, 10), from, to, dep: [{ name: n, cards: [] }], arr: [] }), at = s => Date.parse(s);
  const A = { ...ed('2030-01-01T16:00Z', '2030-01-29T16:00Z', '이전'), next: [ed('2030-01-29T16:00Z', '2030-02-26T16:00Z', '다음')] }, d = checkBundle({ format: 'aip-cards-bundle-v1', index: { airports: { RKSI: 'v' } }, airports: { RKSI: A } });
  const pick = etd => rulesPair(d, { dep: 'RKSI' }, { etd })[0];
  assert.equal(pick(at('2030-01-29T15:59Z')).a.dep[0].name, '이전'); assert.equal(pick(at('2030-01-29T16:00Z')).a.dep[0].name, '다음'); assert.equal(pick(at('2030-02-10T00:00Z')).v, 'ok'); assert.equal(pick(null).a.dep[0].name, '이전');
  assert.equal(pick(at('2030-04-01T00:00Z')).v, 'bad'); assert.match(renderRules(d, [pick(at('2030-02-10T00:00Z'))], rulesUi(), ''), /비행일에 맞는 판을 골랐습니다\. 29 JAN 2030 1600Z \(한국 1\/30 0100\)부터 시행되는 새 판입니다/);
  assert.throws(() => checkBundle({ format: 'aip-cards-bundle-v1', index: { airports: { RKSI: 'v' } }, airports: { RKSI: { ...A, next: [ed('2030-01-01T16:00Z', '2030-02-26T16:00Z', 'x')] } } }));
});
