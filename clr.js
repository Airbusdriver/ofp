// clr.js — ATC clearance 요청 시점 (사용자 결정 2026-12-30). 화면은 pa.js의 'PA 알림' 팝업을 같이 쓴다
// - 기본값(BASE)은 AIP에서 확인한 값. data/clr.json을 온라인일 때 받아 덮어쓴다(tools/fetch-clr.mjs가 매주 AIP와 대조해 갱신)
// - DCL이 음성보다 우선. AIP에 시점이 없거나 현행판을 확인하지 못한 공항은 추측하지 않는다
// - AIP 원문은 넣지 않는다(숫자·항목 번호·판 날짜만)
import { nearHHMM } from './live.js';

const MIN = 60000, DAY = 86400000;
export const CLR_URL = './data/clr.json';
// ref 기준 시각 / m 몇 분 전부터 / e 기준 시각 뒤 몇 분까지(없으면 null) / how 방식 / v 음성(따로 있을 때) / sec AIP 항목 / from 판 / chk 확인한 날
const A = (ref, m, e, how, v, sec, from, note = '') => ({ ref, how, v, sec, note, ed: [{ from, m, e }], chk: '2026-12-30' });
const N = note => ({ note });
export const BASE = {
  RKSI: A('TOBT', 10, 5, 'DCL·음성', null, 'AD 2.22', '2026-12-23'),
  RJAA: A('시동', 15, null, 'DCL', 15, 'AD 2.22 (V)', '2026-12-24'),
  RJTT: A('준비 완료', 15, null, 'DCL', 5, 'AD 2.20 1.3', '2026-12-24'),
  RJGG: A('시동', 15, null, 'DCL', 5, 'AD 2.20 1.2', '2026-12-24'),
  RJFF: A('시동', 15, null, 'DCL', 5, 'AD 2.20 1.2', '2026-12-24', 'West apron은 RCD를 보내기 전에 음성으로 활주로를 요청'),
  RJBB: A('시동', 5, null, '음성', null, 'AD 2.20 1.2', '2026-12-24', 'AIP AD 2에 DCL 시점 없음'),
  VHHH: A('EOBT', 40, null, 'PDC', 5, 'AD 2.22 1', '2026-12-24'),
  VTBS: A('TSAT', 20, null, 'DCL', null, 'AD 2 VTBS 11.3.1', '2026-10-29'),
  LEMD: A('TOBT', 30, null, 'DCL', null, 'AD 2 항목 20', '2026-12-24'),
  LEBL: A('TOBT', 30, 5, 'DCL', null, 'AD 2 항목 20', '2026-11-26'),
  ZSPD: N('AIP에 DCL 제공만 있고 요청 시점은 없음'),
  RCTP: N('현행 AIP 확인 전 (2024년판은 음성, 시동 5분 전)'),
  NZAA: N('현행 AIP 확인 전 (찾은 자료는 음성, 시동 전 최대 15분)'),
  LIRF: N('현행 AIP 확인 전 (예전 자료는 DCL, EOBT 25분 전)'),
  WIII: { usr: 25, note: '사용자 지정 2026-12-30, AIP로 확인한 값 아님' }, // usr = ETD 몇 분 전 (사용자 결정)
};

const num = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const okEd = d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.from) && Number.isFinite(Date.parse(d.from)) && num(d.m, 1, 120) && (d.e == null || num(d.e, 0, 60));
/** 받은 자료에서 형식이 맞는 공항만 고른다. 한 공항이 틀려도 나머지는 쓴다 */
export function checkClr(d) {
  if (!d || d.format !== 'clr-v1' || !d.air || typeof d.air !== 'object') return null;
  const air = {};
  for (const [k, a] of Object.entries(d.air)) if (/^[A-Z]{4}$/.test(k) && a && Array.isArray(a.ed) && a.ed.length && a.ed.every(okEd) && /^\d{4}-\d{2}-\d{2}$/.test(a.chk)) air[k] = { ed: a.ed, chk: a.chk, hold: !!a.hold, ...(BASE[k]?.ref ? {} : { ref: String(a.ref || ''), how: String(a.how || ''), sec: String(a.sec || ''), v: null, note: '' }) };
  return { format: 'clr-v1', air };
}
/** 공항의 규칙. 비행일(t)에 유효한 판을 고른다. 시점을 모르면 {none, note} */
export function clrRule(icao, t, data, own) {
  const b = BASE[icao], d = data?.air?.[icao], r = { ...b, ...d }, mine = own || b?.usr;
  if (!r.ed || !r.ref) return mine ? { ref: 'ETD', m: mine, e: null, how: '직접 입력', own: true, usr: mine === b?.usr, note: b?.usr && mine !== b.usr ? '' : b?.note || '' } : { none: true, note: b?.note || '요청 시점 자료 없음' };
  const ed = [...r.ed].sort((x, y) => x.from.localeCompare(y.from)), i = Math.max(0, ed.findLastIndex(x => Date.parse(x.from) <= t));
  return { ref: r.ref, how: r.how, v: r.v, sec: r.sec, note: r.note, hold: r.hold, chk: r.chk, ...ed[i], was: i && ed[i - 1].m !== ed[i].m ? ed[i - 1].m : null };
}
/** 알림 시각. etd = OFP 계획 ETD, fix = 입력한 기준 시각(HHMM) → {base, at, end(알림을 멈추는 때), est} */
export function clrTimes(rule, etd, fix) {
  if (!rule || rule.none || !Number.isFinite(etd)) return null;
  const own = nearHHMM(fix || '', etd), base = own ?? etd;
  return { base, at: base - rule.m * MIN, to: rule.e == null ? null : base + rule.e * MIN, end: base + 30 * MIN, est: own == null };
}
/** 근거 한 줄 */
export function clrSrc(r, now = Date.now()) {
  if (r.none) return r.note;
  if (r.own) return [r.usr ? `ETD ${r.m}분 전` : '직접 입력한 값', r.note].filter(Boolean).join(' · ');
  const old = Math.floor((now - Date.parse(r.chk)) / DAY);
  return [`${r.how} ${r.ref} ${r.m}분 전부터${r.e != null ? ` +${r.e}분까지` : ''}`, r.v != null ? `음성은 ${r.v}분 전` : '', r.note, `AIP ${r.sec} (${r.from}판)`, `확인 ${r.chk}${old > 40 ? ' — 오래됨, AIP 확인 필요' : ''}`,
    r.was != null ? `이전 판은 ${r.was}분 전` : '', r.hold ? 'AIP 문구가 바뀐 듯함, 확인 필요' : ''].filter(Boolean).join(' · ');
}
/** 최신 자료를 받는다. 보내는 값은 없다(정적 파일). 실패하면 저장된 값을 그대로 쓴다 */
export async function syncClr(store) {
  try { const r = await fetch(CLR_URL, { cache: 'no-store' }); if (!r.ok) return null; const d = checkClr(await r.json()); if (d) store.set('nf.clrData', d); return d; } catch { return null; }
}
