// gate.js — 인천공항 터미널·게이트·주기장·기번 (BRIEF 탭)
// 데이터: ../flight_No/data/gates.json (같은 주소의 정적 파일. GitHub Actions가 인천국제공항공사 공공데이터를 1시간마다 저장)
// 파일을 내려받기만 한다. 편명 등 OFP 값은 요청에 넣지 않고, 편 찾기는 기기 안에서 한다.
import { esc } from './interp.js';
import { gateMapHtml } from './gatemap.js';

export const GATE_URL = '../flight_No/data/gates.json';
const H = 3600000, NEAR = 10 * H; // 같은 편명이라도 OFP 시각과 10시간 넘게 차이 나면 다른 날 편으로 본다
const TERM = { P01: '제1터미널', P02: '탑승동', P03: '제2터미널' };

// KAL084 · KE084 · KE84 → KE84 / AAR541 → OZ541
export function fltKey(s) {
  const m = /^(KAL|KE|AAR|OZ)0*(\d{1,4})([A-Z]?)$/.exec(String(s || '').replace(/\s/g, '').toUpperCase());
  return m ? (/^K/.test(m[1]) ? 'KE' : 'OZ') + m[2] + m[3] : null;
}
const kst = t => /^\d{12}$/.test(t || '') ? Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12)) - 9 * H : null;

// OFP의 인천 출발 또는 인천 도착편을 찾는다. 인천 구간이 아니면 null, 자료에 없으면 { dir, row: null }
export function findGate(data, ofp) {
  const dir = ofp.dep === 'RKSI' ? 'D' : ofp.dest === 'RKSI' ? 'A' : null;
  if (!dir) return null;
  const at = dir === 'D' ? ofp.etd : (ofp.etd != null && ofp.flightMin != null ? ofp.etd + ofp.flightMin * 60000 : ofp.eta);
  const r = { dir, row: null, gen: data?.generated || null };
  const key = fltKey(ofp.flight);
  if (!key || at == null || !Array.isArray(data?.flights)) return r;
  let best = NEAR;
  for (const x of data.flights) {
    if (x.d !== dir || fltKey(x.f) !== key) continue;
    const t = kst(x.t); if (t == null) continue;
    const df = Math.abs(t - at);
    if (df <= best) { best = df; r.row = x; }
  }
  return r;
}

export async function fetchGates(ms = 8000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(GATE_URL, { cache: 'no-store', signal: ac.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    if (d?.v !== 1 || !Array.isArray(d.flights)) throw new Error('형식 다름');
    return d;
  } finally { clearTimeout(tm); }
}

// 게이트 입력칸에 자동으로 넣을 값: 인천 출발편의 출발 게이트만 (도착편의 출발 공항 게이트는 이 자료에 없음)
export const autoGate = g => g?.dir === 'D' && g.row?.g ? g.row.g : '';

const hm = t => t ? `${t.slice(8, 10)}:${t.slice(10, 12)}` : '';
export function gateHtml(g, reg, st) {
  if (!g) return '';
  const x = g.row, v = s => s ? `<b class="bf-o">${esc(s)}</b>` : '<span class="bf-blank">[ 미정 ]</span>';
  let h = `<b>인천 ${g.dir === 'D' ? '출발' : '도착'}</b> `;
  if (x) {
    h += `${esc(TERM[x.tm] || x.tm || '')} · 게이트 ${v(x.g)} · 주기장 ${v(x.s)} · ${g.dir === 'D' ? '출발' : '도착'} 예정 ${hm(x.t)}${x.e && x.e !== x.t ? ` → 변경 ${hm(x.e)}` : ''} LT`;
    if (x.r) h += ` · 기번 ${esc(x.r)}${reg && reg !== x.r ? ` <b class="bf-over">OFP는 ${esc(reg)} — 다름, 확인</b>` : ''}`;
  } else h += `<span class="bf-blank">[ ${g.gen ? '자료에 이 편이 없음' : '받은 자료 없음'} ]</span>`;
  const gen = g.gen ? `${+g.gen.slice(5, 7)}/${+g.gen.slice(8, 10)} ${g.gen.slice(11, 16)} KST 자료` : '';
  const old = g.gen && Date.now() - Date.parse(g.gen) > 3 * H;
  h += `<div class="note">${gen}${old ? ' <b class="bf-over">3시간 넘게 지난 자료</b>' : ''}${gen ? ' · ' : ''}${st === 'load' ? '받는 중…' : st === 'fail' ? '새로 받지 못함 · ' : ''}${st === 'load' ? '' : '<button type="button" id="gateRef" class="mini noprint">새로 받기</button>'} <span>출처 인천국제공항공사</span></div>`;
  if (x && (x.s || x.g) && x.tm === 'P03') h += gateMapHtml(x.s, x.g);
  return h;
}
