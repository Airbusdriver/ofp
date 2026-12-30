// 가상 OFP(실제 운항과 무관)의 기대값 검사. 기대값은 fixtures의 숫자에서 손으로 계산한 것이다.
// 코드를 고쳐 여기서 실패하면: 의도한 변경인지 먼저 확인하고, 의도한 것일 때만 기대값을 고친다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, DEMO_KE, DEMO_EDTO, parse, utc } from './helpers.mjs';
import { parseFuel, fmsPage, checkFuel, parseBlock } from '../fuel.js';
import { parseInit } from '../init.js';
import { parseMel } from '../mel.js';
import { parseNotice } from '../notice.js';
import { parseWx } from '../wx.js';
import { parseSr } from '../sr.js';
import { parseRefile } from '../refile.js';
import { parseEdto } from '../edto.js';
import { parseCont3 } from '../cont3.js';
import { compareRoutes } from '../route.js';
import { parseRegCheck } from '../regcheck.js';
import { parseCoFreq, splitRadio, renderCoFreq } from '../cofreq.js';
import { asrOfp, asrFlight } from '../asr.js';
import { readTime, spotAt, autoOf, isBlank } from '../addon/asr/calc.js';
import { parseBrief } from '../brief.js';
import { acftInfo } from '../acft.js';
import { parseSecy, levelFor } from '../secy.js';
import { buildMap } from '../map.js';
import { pickGate } from '../gate.js';
import { atisAirports, cleanRows, pickAtis, mergeRows, atisHtml } from '../atis.js';

const R = parse(DEMO), { ofp, T } = R, eq = assert.equal, deep = assert.deepEqual;
const status = r => Object.fromEntries(r.notams.map(n => [n.id, n.a.status]));

test('머리: 편명·구간·시각·종류', () => {
  deep([ofp.flight, ofp.dep, ofp.dest, ofp.altn, ofp.cfpPlan, ofp.flightMin], ['KAL9901', 'RKSI', 'WIII', 'WSSS', '9901', 420]);
  deep(ofp.flightType, ['REFILE']); deep(ofp.warnings, []);
  eq(utc(R.ctx.etd), '2030-01-15T01:00'); eq(utc(R.ctx.eta), '2030-01-15T08:00');
  deep(ofp.wpts.map(w => w.name), ['TESTA', 'TESTB', 'DEMOA', 'DEMOB', 'DEMOC', 'DEMOD', 'DEMOE', 'WIII']);
  deep([ofp.wpts[7].lat, ofp.wpts[7].lon].map(x => x.toFixed(3)), ['-6.125', '106.657']);
});

test('FPL: 비행시간과 교체공항은 도착지 칸에서 읽는다', () => {
  const r = parse(DEMO.replace('-WIII0700 WSSS', '-WIII0700 WSSS WMKK')); deep([r.ofp.eetTotal, r.ofp.fplAltn], [420, ['WSSS', 'WMKK']]);
});

test('항법기록이 없어도 FIR 시간창이 뒤집히지 않는다', () => {
  const r = parse(DEMO.replace(/^DIST  LATITUDE MC[\s\S]*?(?=^ROUTE TO ALTN)/m, '')); assert.ok(r.ofp.warnings.length > 0);
  for (const [f, w] of Object.entries(r.ctx.firWin)) for (const [a, b] of w) assert.ok(b >= a, f);
});

test('FUEL & LOAD: FMS 값', () => {
  const fu = parseFuel(T, ofp), P = fmsPage(fu, ofp, {}, R.ctx); deep(fu.warnings, []);
  deep([P.zfw, P.block, P.taxi, P.trip, P.tripMin, P.rsv, P.altn, P.altnMin, P.fin, P.finMin], [4000, 1230, 10, 1000, 420, 50, 80, 50, 60, 30]);
  deep([P.tow, P.lw, P.extra, P.minDest, P.efobDest, P.efobAltn], [5220, 4220, 30, 140, 220, 140]);
  deep([P.ci, P.pax, P.cg], [45, 220, 30]);
  const K = checkFuel(fu, P); eq(K.sums.length, 11); deep(K.sums.filter(s => !s.ok), []);
  deep(K.limits.map(l => [l.label, l.margin]), [['ZFW', 314], ['TOW', 842], ['TOW (PLAN AGTOW)', 842], ['LW', 343]]);
});

test('FUEL & LOAD: BLOCK을 2,000 LB 늘리면 TRIP 800 LB 증가', () => {
  const fu = parseFuel(T, ofp), P = fmsPage(fu, ofp, { block: 1250 }, R.ctx);
  deep([P.trip, P.tow, P.lw, P.efobDest, P.extra], [1008, 5240, 4232, 232, 42]);
  const D = fmsPage(fu, ofp, { block: 1210 }, R.ctx);
  deep([D.trip, D.tow, D.efobDest], [992, 5200, 208]);
});

test('FUEL & LOAD: 합계가 틀린 OFP는 불일치로 잡는다', () => {
  const r = parse(DEMO.replace('RAMP OUT       1230', 'RAMP OUT       1330')), fu = parseFuel(r.T, r.ofp);
  assert.ok(checkFuel(fu, fmsPage(fu, r.ofp, {}, r.ctx)).sums.some(s => s.label === 'RAMP(BLOCK)' && !s.ok));
});

test('INIT: FMS INIT 값', () => {
  const i = parseInit(T, ofp); deep(i.warnings, []);
  deep([i.flt, i.from, i.to, i.altn, i.routeCode, i.crzFl, i.ci, i.tripWind, i.crzTemp, i.tropo], ['KAL9901', 'RKSI', 'WIII', 'WSSS', 'R99', 350, 45, 'TL012', -50, 36090]);
  deep(i.steps.map(s => [s.fl, s.at]), [[350, 'RKSI'], [370, 'DEMOC']]);
  eq(i.altnRoute, 'WIII..TESTX..WSSS');
});

test('SR: 5 이상 구간과 최대값', () => {
  const s = parseSr(T); eq(s.max, 8);
  deep(s.segs.map(g => [g.from, g.legs.map(l => [l.to, l.sr])]), [['TESTB', [['DEMOA', 6], ['DEMOB', 8]]], ['DEMOC', [['DEMOD', 5]]]]);
});

test('REFILE: 결심점·필요 연료·합계', () => {
  const f = parseRefile(T, ofp); deep(f.warnings, []);
  deep([f.isRefile, f.point, f.refDest, f.rfPlan, f.R.rqrd.f, f.R.vfr.f, f.L.rqrd.f], [true, 'DEMOC', 'RCTP', 820, 770, 690, 708]);
  eq(f.checks.length, 4); assert.ok(f.checks.every(c => c.st === 'ok'));
  const bad = parse(DEMO.replace('REFILE POINT 00820', 'REFILE POINT 00720'));
  assert.ok(parseRefile(bad.T, bad.ofp).checks.some(c => c.st !== 'ok'), '계획 R/F가 navlog와 다르면 알려야 한다');
});

test('EDTO: 지점 좌표와 ETP 여유 연료', () => {
  const r = parse(DEMO_EDTO), e = parseEdto(r.T, r.ofp); deep(e.warnings, []);
  deep(e.points.map(p => [p.name, p.lat, p.lon, p.cum]), [['EEP1', 26, 122, 90], ['ETP1', 20, 118, 150], ['EXP1', 10, 112, 240]]);
  deep([e.critical, e.etps[0].cfr, e.etps[0].fob, e.etps[0].exc], [1, 60000, 82000, 22000]);
  deep(e.suit.map(s => s.icao), ['RCTP', 'RPLL']); assert.ok(e.checks.every(c => c.st === 'ok'));
  eq(parseEdto(T, ofp).isEdto, false);
});

test('3% CONT: 해당 비행에만 표시', () => {
  const r = parse(DEMO_KE), fu = parseFuel(r.T, r.ofp), c = parseCont3(fu, r.ofp, r.sections, false);
  deep([c.on, c.pct, c.era, c.warnings], [true, 3, ['RCTP'], []]);
  deep(checkFuel(fu, fmsPage(fu, r.ofp, {}, r.ctx)).sums.filter(s => !s.ok), []);
  eq(parseCont3(parseFuel(T, ofp), ofp, R.sections, true).on, false);
});

test('항로 대조: 일치·불일치', () => {
  eq(compareRoutes(T, ofp).counts.bad, 0);
  const r = parse(DEMO.replaceAll('M901 DEMOE DEMO1A', 'M902 DEMOE DEMO1A'));
  assert.ok(compareRoutes(r.T, r.ofp).counts.bad > 0, '항로가 다르면 불일치로 잡아야 한다');
});

test('등록기호 대조', () => {
  const g = parseRegCheck(T, parseMel(T).reg); deep([g.status, g.ofpReg], ['ok', 'HL0000']);
  const r = parse(DEMO.replace('REG/HL0000', 'REG/HL0001')); eq(parseRegCheck(r.T, parseMel(r.T).reg).status, 'bad');
});

test('MEL/CDL · NOTICE · BRIEF', () => {
  const m = parseMel(T); deep(m.items.map(i => [i.type, i.ref, i.desc]), [['MEL', '99-01-01A', 'DEMO ITEM ONE'], ['CDL', '99-02', 'DEMO ITEM TWO']]); eq(m.reg, 'HL0000');
  const nil = parse(DEMO.replace(/  - MEL 99.*\n  - CDL 99.*\n/, '  NIL\n')); eq(parseMel(nil.T).items.length, 0);
  const n = parseNotice(T, ofp); deep(n.special.map(x => [x.kind, x.fix, x.area]), [['sec', 'DEMOA', 'ZZ(SR)999']]); eq(n.common.length, 1);
  const b = parseBrief(T, ofp); deep([b.acType, b.destOff], ['A359', 420]);
});

test('WX: 공항별 TAF와 변화 그룹 시각', () => {
  const w = parseWx(T, ofp); deep([w.dep.icao, w.dest.icao, w.altn.icao, w.altnMin], ['RKSI', 'WIII', 'WSSS', 50]);
  const l = w.dest.lines[1]; deep([l.kind, utc(l.start), utc(l.end)], ['TEMPO', '2030-01-15T07:00', '2030-01-15T10:00']);
});

test('NOTAM: 관련·검토·제외 판정', () => {
  deep(status(R), {
    'Z9001/30': 'relevant', 'A9002/30': 'excluded', 'A9003/30': 'relevant', 'A9004/30': 'relevant', // 공항 (A9002는 도착 시간대 밖)
    'D9005/30': 'excluded',  // 경로에서 멀다
    'A9006/30': 'relevant',  // 구역 통과
    'A9007/30': 'excluded',  // 통과 시간대 밖
    'A9008/30': 'excluded',  // 통과 고도 아래
    'A9009/30': 'relevant',  // 항로·지점 이름
    'A9010/30': 'excluded',  // 경로에 없는 항행시설
  });
});

test('NOTAM: 이륙시간을 바꾸면 판정도 바뀐다', () => {
  const late = parse(DEMO, { etdOverride: Date.UTC(2030, 0, 15, 14, 30) }), s = status(late); // DEMOA 통과 1530Z, 도착 2130Z
  eq(utc(late.ctx.eta), '2030-01-15T21:30'); eq(s['A9007/30'], 'relevant');
});

test('NOTAM: 대한항공 양식도 하나도 빠뜨리지 않는다', () => {
  const r = parse(DEMO_KE), s = status(r); eq(r.notams.length, R.notams.length + 1);
  for (const id of Object.keys(status(R))) assert.ok(id in s, `${id} 누락`);
  eq(r.notams.find(n => n.id === 'A9004/30').sect, 'ERA');
  const p = parseSecy(r.notams.find(n => n.sect === 'SECY')); eq(+levelFor(p, 'RKSI', 'ICN').lv, 4);
});

test('지도: 도형과 공항 위치', () => {
  const m = buildMap(R); assert.ok(m.shapes.some(s => JSON.stringify(s).includes('A9006/30')));
  deep(m.airports.map(a => a.icao).filter(x => ['RKSI', 'WIII', 'WSSS'].includes(x)).sort(), ['RKSI', 'WIII', 'WSSS']);
  const h = buildMap(parse(DEMO.replaceAll('WSSS', 'PHNL'))); assert.ok(h.airports.some(a => a.icao === 'PHNL' && Math.abs(a.lat - 21.32) < .01 && Math.abs((a.lon + 360) % 360 - 202.07) < .01), '호놀룰루 좌표');
  const kt = buildMap(parse(DEMO.replaceAll('WSSS', 'KONT'))); assert.ok(kt.airports.some(a => a.icao === 'KONT' && Math.abs(a.lat - 34.06) < .05) && !kt.warnings.some(w => w.includes('KONT')), '교체공항 좌표는 확장표에서도 찾는다');
  // REFILE·ERA·EDTO 교체 공항 (v1.45.0): 출발 공항과 겹치면 역할만 덧붙이고, 좌표표에 없는 코드는 그리지 않고 경고
  const x = buildMap(R, { edto: ['RCKH', 'ZZZZ'] });
  deep(x.extra.map(a => [a.icao, a.roles]), [['RCTP', ['REFILE', 'ERA']], ['RCKH', ['REFILE', 'EDTO 교체']]]);
  deep(x.airports.find(a => a.icao === 'RKSI').also, ['ERA']);
  assert.ok(x.warnings.some(w => w.includes('ZZZZ')), '좌표 모르는 공항 경고');
  assert.ok(Math.abs(x.extra.find(a => a.icao === 'RCKH').lat - 22.57) < .05, 'RCKH 좌표(확장표)');
});

test('기체 차이: 표에 있는 기번과 없는 기번', () => {
  const a = acftInfo('HL8746', null); deep([a.found, a.op, a.rmp, a.tabNoGs], [true, 'KE', 'V2', true]);
  eq(acftInfo('HL0000', null).found, false);
});

test('게이트: 직접 입력 우선, 자료가 바뀌면 자료 우선', () => {
  const g = { dir: 'D', row: { g: '246', s: '246' } };
  eq(pickGate(g, {}).val, '246'); eq(pickGate(g, { gate: '250', gateApi: '246' }).val, '250'); eq(pickGate(g, { gate: '250', gateApi: '240' }).val, '246');
});

test('BLOCK 입력 형식', () => { const fu = parseFuel(T, ofp); eq(parseBlock('125.0', fu), 1250); eq(parseBlock('1250', fu), 1250); eq(parseBlock('', fu), null); assert.ok(Number.isNaN(parseBlock('abc', fu))); });

test('ATIS: 요청 공항·고르기·오래된 자료·수신 오류', () => {
  const l = atisAirports(ofp, parseWx(T, ofp)); deep(l.slice(0, 3), ['RKSI', 'WIII', 'WSSS']); eq(new Set(l).size, l.length); assert.ok(l.length <= 50 && ofp.refile.every(a => l.includes(a)));
  const t0 = Date.UTC(2030, 0, 15, 1, 0), at = m => new Date(t0 - m * 60000).toISOString();
  const row = (airport, type, m, o = {}) => ({ airport, type, letter: 'A', issuedAt: at(m), lastReceivedAt: at(m), text: 'TEST <b>', crcOk: true, available: true, ...o });
  const rows = cleanRows([row('RKSI', 'departure', 90), row('RKSI', 'arrival', 5), row('RKSI', null, 300), row('WIII', null, 3), row('WSSS', 'departure', 2, { crcOk: false }), row('WSSS', 'enroute', 1), { airport: 'x' }, null]);
  deep(pickAtis(rows, 'RKSI', 'dep').map(r => r.t), ['departure', 'arrival']); deep(pickAtis(rows, 'RKSI', 'arr').map(r => r.t), ['arrival']);
  deep(pickAtis(rows, 'WIII', 'arr').map(r => r.t), ['combined']); deep(pickAtis(rows, 'WSSS', 'arr').map(r => r.t), ['departure']); deep(pickAtis(rows, 'RJAA', 'arr'), []);
  const s = { key: 'k', rows, st: '', err: '', at: t0 }, h = atisHtml(s, 'RKSI', 'dep', t0); eq(h.split('지난 ATIS').length, 2); assert.ok(h.includes('&lt;b&gt;') && !h.includes('<b>TEST'));
  assert.match(atisHtml(s, 'WSSS', 'arr', t0), /수신 오류/); assert.match(atisHtml(s, 'RJAA', 'arr', t0), /ATIS 없음/);
  eq(mergeRows(rows, [], ['RKSI'], t0).some(r => r.a === 'RKSI'), false); eq(mergeRows(rows, [], [], t0 + 25 * 3600000).length, 0); assert.throws(() => cleanRows({}));
});

test('COMPANY RADIO: 출발·도착 공항의 주파수와 콜사인', () => {
  const cf = r => parseCoFreq(r.T, r.ofp, r.notams), brief = r => cf(r).map(a => [a.lbl, a.icao, a.radio && a.radio.list]);
  const want = [['출발', 'RKSI', [{ freq: '130.99', call: 'DEMO DEPARTURE/DISPATCH' }]], ['도착', 'WIII', [{ freq: '131.990', call: 'DEMO HANDLING' }]]];
  deep(brief(R), want); deep(brief(parse(DEMO_KE)), want);
  // 줄이 없으면 다른 공항 값을 끌어오지 않고 비워 둔다
  const no = parse(DEMO.replace(/^2\. COMPANY RADIO : 130.*\n/m, '')); eq(cf(no)[0].radio, null); assert.ok(renderCoFreq(cf(no), no.notams).includes('OFP에 COMPANY RADIO 없음'));
  // 두 줄로 나뉜 값, 이름 없는 값, 주파수 둘, 나눌 수 없는 값
  deep(cf(parse(DEMO.replace('DEMO DEPARTURE/DISPATCH', 'DEMO DEPARTURE/\nDISPATCH')))[0].radio.list, [{ freq: '130.99', call: 'DEMO DEPARTURE/ DISPATCH' }]);
  deep(splitRadio('132.0MHZ null').list, [{ freq: '132.0', call: '' }]);
  deep(splitRadio('130.5 DEMO A / 131.65 MHZ DEMO B').list, [{ freq: '130.5', call: 'DEMO A' }, { freq: '131.65', call: 'DEMO B' }]);
  deep(splitRadio('DEMO A 130.5 DEMO B 131.65'), { raw: 'DEMO A 130.5 DEMO B 131.65', list: [] });
  deep(splitRadio('TEL 02-1234-5678').list, []);
  // 교신을 다룬 회사 공지만 붙인다
  const co = parse(DEMO.replace('[DEST]WIII/', '◼ COMPANY ADVISORY\n1. 01JAN30 00:00 - UFN RKSI COAD98/30\n CONTACT POINT\n CO.RADIO : 130.88 MHZ, CALL SIGN : DEMO <OPS>\n2. 01JAN30 00:00 - UFN RKSI COAD99/30\n DEMO DEICING INFO\n[DEST]WIII/'));
  deep(cf(co)[0].coad.map(x => x.id), ['COAD98/30']); assert.ok(renderCoFreq(cf(co), co.notams).includes('DEMO &lt;OPS&gt;'));
});

test('ASR: OFP 값, 시각 읽기, 이륙시간이 있을 때만 위치·고도', () => {
  const mk = (r, takeoff) => asrOfp({ ofp: r.ofp, ctx: r.ctx, pax: parseFuel(r.T, r.ofp).pax, reg: 'HL0000', type: 'A359', takeoff }), o = mk(R, null), T0 = Date.UTC(2030, 0, 15, 1);
  deep(o.v, { date: '2030-01-15', flt: 'KE9901', reg: 'HL0000', type: 'A359', dep: 'RKSI / ICN', dest: 'WIII / CGK', std: '0100', sta: '0800', seat: '0/28/0/283', pax: '0/20/0/200' });
  deep(['KAL0436', 'AAR541', 'KAL084D', 'XYZ12', ''].map(asrFlight), ['KE436', 'OZ541', 'KE84D', 'XYZ12', '']);
  eq(asrOfp({ ofp: { ...ofp, etd: null }, ctx: R.ctx }).v.std, undefined); eq(asrOfp({ ofp, ctx: R.ctx, pax: { cls: [{ c: 'FIRST', n: 0, cap: 0 }] } }).v.pax, undefined);
  // 시각: 날짜가 없으면 가장 가까운 날짜, 해가 바뀌는 비행
  eq(utc(readTime('0230', T0)), '2030-01-15T02:30'); eq(utc(readTime('2350', T0)), '2030-01-14T23:50');
  eq(utc(readTime('01-01 0010', Date.UTC(2029, 11, 31, 22))), '2030-01-01T00:10'); for (const x of ['', '2575', '13-40 0100', '02-30 0100', '812']) eq(readTime(x, T0), null, x);
  // 위치·고도: 이륙시간 없음 / 상승 중 / 순항 / 지점 위 / 이륙 전·도착 후
  const at = m => spotAt({ ...o, takeoff: T0 }, T0 + m * 60000);
  deep(spotAt(o, T0 + 75 * 60000), {}); deep(at(-1), {}); deep(at(421), {}); eq(at(20).alt, undefined); assert.match(at(20).pos, /^TESTA → TESTB, TESTA에서 \d+NM$/);
  const m = at(75); deep([m.alt, m.altU], ['350', 'FL']); const nm = +/DEMOA에서 (\d+)NM/.exec(m.pos)[1]; assert.ok(nm > 125 && nm < 140, m.pos); eq(at(60).pos, 'DEMOA'); eq(at(120).alt, '370');
  // 발생 시간을 고치면 위치도 그 시각으로, 직접 입력이면 자동 값 없음
  const d = { man: false, now: T0 + 75 * 60000, edit: {}, ofp: { ...o, takeoff: T0 } }; eq(autoOf(d).time, '01-15 0215'); eq(autoOf(d).pos, m.pos);
  eq(autoOf({ ...d, edit: { time: '0200' } }).pos, 'DEMOA'); eq(autoOf({ ...d, edit: { time: 'x' } }).pos, undefined); deep(autoOf({ ...d, man: true }), {});
  eq(isBlank({ now: null, edit: { a: ' ' } }), true); eq(isBlank({ now: null, edit: { a: '1' } }), false);
});
