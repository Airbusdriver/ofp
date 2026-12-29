// 테스트 공통: 가상 OFP를 앱과 같은 줄 형식(공백 하나)으로 읽는다
import { readFileSync } from 'node:fs';
import { prepare, evaluate, cleanLines, DEFAULTS } from '../core.js';

export const ROOT = new URL('../', import.meta.url);
export const read = f => readFileSync(new URL(f, ROOT), 'utf8');
export const toLines = txt => txt.split('\n').map(t => t.trim().replace(/\s+/g, ' ')).filter(Boolean).map(t => ({ t, p: 1 }));
export const DEMO = read('test/fixtures/demo-refile.txt');

const swap = (txt, pairs) => pairs.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error(`가상 OFP에 없는 문구: ${a}`); return s.replaceAll(a, b); }, txt);

// 대한항공 양식 + 3% CONT + 보안 공지(SECY). 연료 합계도 맞게 바꾼다 (CONT 50→30, 줄어든 20은 DISC로)
export const DEMO_KE = swap(DEMO.replace(/^REFILE FLT PLAN[\s\S]*?(?=^END OF JEPPESEN)/m, ''), [
  ['0000            REFILE', '0000'],
  ['5 PCT CONT    0050   00.21', '3 PCT CONT    0030   00.13'],
  ['RESERVE        0190   01.41', 'RESERVE        0170   01.33'],
  ['RQD TAKEOFF    1190   08.41', 'RQD TAKEOFF    1170   08.33'],
  ['DISC           0030   00.15', 'DISC           0050   00.23'],
  ['                      NOTAM PACKAGE', '                      KOREAN AIR NOTAM PACKAGE'],
  ['END OF PACKAGE 1', 'END OF KOREAN AIR NOTAM PACKAGE 1'],
  ['END OF NOTAM PACKAGE', 'END OF KOREAN AIR NOTAM PACKAGE'],
  ['REFILE: RCTP    RCKH\n', '3% ERA: RCTP\n'],
  ['[REFILE]RCTP', '[3% ERA]RCTP'],
  ['[DEST]WIII', `SECY / SECURITY INFORMATION, REPUBLIC OF KOREA
COMPANY ADVISORY
1. 01JAN30 00:00 - 31JAN30 23:59                      SECY COAD99/30
 ALERT 4 - ALL STATIONS
 ALERT 1, 2, 3, 5 ARE CURRENTLY NIL
[DEST]WIII`],
]);

// EDTO: DEMOB·DEMOC·DEMOD 자리를 EEP1·ETP1·EXP1 로 바꾸고 등시점 요약을 넣는다
export const DEMO_EDTO = swap(DEMO.replace(/^REFILE FLT PLAN[\s\S]*?(?=^END OF JEPPESEN)/m, ''), [
  ['0000            REFILE', '0000            EDTO'],
  ['DEMOB E122', 'EEP1  E122'], ['DEMOC E118', 'ETP1  E118'], ['DEMOD E112', 'EXP1  E112'],
  ['(FPL-KAL9901-IS', `EDTO EQUAL TIME POINT DATA
RCTP SUITABLE FROM 0100 UTC / TO 0700 UTC
RPLL SUITABLE FROM 0200 UTC / TO 0800 UTC
MOST CRITICAL FUEL SCENARIO AT : ETP1
ETP1 RCTP/RPLL 0400/0410 P005/M003 0060000 0082000 0022000 02.30/01.05
N20000 E118000
(FPL-KAL9901-IS`],
]);

export function parse(txt, opts = {}) {
  const lines = toLines(txt), prep = prepare(lines), T = cleanLines(lines).map(l => l.t);
  return { ...evaluate(prep, { ...DEFAULTS, ...opts }), T };
}
export const utc = t => new Date(t).toISOString().slice(0, 16);
