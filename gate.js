// gate.js — 인천공항 터미널·게이트·주기장·기번 (BRIEF 탭)
// 데이터: ../flight_No/data/gates.json (같은 주소의 정적 파일. GitHub Actions가 인천국제공항공사 공공데이터를 1시간마다 저장)
// 파일을 내려받기만 한다. 편명 등 OFP 값은 요청에 넣지 않고, 편 찾기는 기기 안에서 한다.
import { esc } from './interp.js';
import { gateMapHtml, baseStand } from './gatemap.js';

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

// 화면에 쓸 값 정하기 (사용자 규칙): 인천공항 자료가 우선. 직접 입력하면 입력한 값을 쓰되,
// 입력한 뒤 자료에 새 값이 들어오거나 바뀌면 다시 자료를 쓴다(그때 입력값은 over로 알린다).
// 입력칸: 인천 도착편의 도착 주기장 = gateArr, 그 밖(출발 게이트) = gate. 입력 당시 자료값은 <칸>Api에 적어 둔다
export const gateField = g => g?.dir === 'A' ? 'gateArr' : 'gate';
export const apiGate = g => !g?.row ? '' : g.dir === 'D' ? g.row.g || g.row.s || '' : g.row.s || g.row.g || '';
export function pickGate(g, f = {}) {
  const k = gateField(g), api = apiGate(g), man = String(f[k] || '').trim().toUpperCase();
  const useMan = !!man && man !== api && (!api || api === (f[k + 'Api'] || ''));
  return { dir: g?.dir || null, val: useMan ? man : api, man: useMan, over: man && !useMan && man !== api ? man : '', stand: useMan ? '' : g?.row?.s || '', gate: useMan ? man : g?.row?.g || '' };
}

const hm = t => t ? `${t.slice(8, 10)}:${t.slice(10, 12)}` : '';
const old3h = g => !!g?.gen && Date.now() - Date.parse(g.gen) > 3 * H;

// 메인 정보줄: 어느 탭에서나 입력하고 불러올 수 있다. 입력칸은 그대로 두고 #gateBarInfo만 다시 그린다(입력 중 포커스 유지)
export function gateBarHtml(g, f, st, msg) {
  const p = pickGate(g, f);
  return `${p.dir === 'A' ? '인천 SPOT' : 'GATE'} <input id="gateIn" class="tko gin${p.man ? ' set' : ''}" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" enterkeyhint="done" placeholder="${p.dir ? '미정' : '입력'}" value="${esc(p.val)}" aria-label="${p.dir === 'A' ? '인천 도착 주기장' : '출발 게이트'}"> <span id="gateBarInfo">${gateBarInfo(g, f, st, msg)}</span>`;
}
export function gateBarInfo(g, f, st, msg) {
  const p = pickGate(g, f), b = v => `<b>${esc(v || '미정')}</b>`;
  let h = p.man ? '<span class="chip">입력</span>'
    : p.dir === 'D' ? `· SPOT ${b(p.stand)}` : p.dir === 'A' && p.gate && p.gate !== p.stand ? `· GATE ${b(p.gate)}` : '';
  if (!p.man && p.val && old3h(g)) h += ' <span class="chip">3시간 지난 자료</span>';
  if (baseStand(p.stand || p.gate)) h += ' <button type="button" class="mini noprint" id="gateMap">위치</button>';
  if (p.dir) h += ` <button type="button" class="mini noprint" id="gateAuto"${st === 'load' ? ' disabled' : ''}>${st === 'load' ? '받는 중…' : '불러오기'}</button>`;
  if (msg && st !== 'load') h += ` <span class="note">${esc(msg)}</span>`;
  return h;
}
// '불러오기' 결과 안내. ok = 새로 받았는지
export function autoMsg(g, f, ok) {
  const api = apiGate(g), t = g?.gen ? g.gen.slice(11, 16) : '', keep = f[gateField(g)] ? ' · 입력값 유지' : '';
  if (api) return ok ? `${t} 자료` : `새로 받지 못함 · 저장된 ${t} 자료`;
  return (ok ? g?.row ? '아직 배정 전' : '자료에 이 편이 없음' : '받지 못함(온라인 확인)') + keep;
}

export function gateHtml(g, f, reg, st) {
  const p = pickGate(g, f);
  if (!g) return p.man ? `<div class="note">직접 입력한 출발 게이트 ${esc(p.val)}</div>` : '';
  const x = g.row, v = s => s ? `<b class="bf-o">${esc(s)}</b>` : '<span class="bf-blank">[ 미정 ]</span>';
  let h = `<b>인천 ${g.dir === 'D' ? '출발' : '도착'}</b> `;
  if (x) {
    h += `${esc(TERM[x.tm] || x.tm || '')} · 게이트 ${v(x.g)} · 주기장 ${v(x.s)} · ${g.dir === 'D' ? '출발' : '도착'} 예정 ${hm(x.t)}${x.e && x.e !== x.t ? ` → 변경 ${hm(x.e)}` : ''} LT`;
    if (x.r) h += ` · 기번 ${esc(x.r)}${reg && reg !== x.r ? ` <b class="bf-over">OFP는 ${esc(reg)} — 다름, 확인</b>` : ''}`;
  } else h += `<span class="bf-blank">[ ${g.gen ? '자료에 이 편이 없음' : '받은 자료 없음'} ]</span>`;
  if (p.man) h += `<div><b class="bf-v">직접 입력한 ${esc(p.val)}</b> 위치를 표시합니다${apiGate(g) ? ` (자료는 ${esc(apiGate(g))}). 입력을 지우면 자료 값으로 돌아갑니다` : ''}</div>`;
  if (p.over) h += `<div><b class="bf-over">자료에 새 값이 들어와 ${esc(p.val)} 위치를 표시합니다 (입력값 ${esc(p.over)})</b></div>`;
  const gen = g.gen ? `${+g.gen.slice(5, 7)}/${+g.gen.slice(8, 10)} ${g.gen.slice(11, 16)} KST 자료` : '';
  h += `<div class="note">${gen}${old3h(g) ? ' <b class="bf-over">3시간 넘게 지난 자료</b>' : ''}${gen ? ' · ' : ''}${st === 'load' ? '받는 중…' : st === 'fail' ? '새로 받지 못함 · ' : ''}${st === 'load' ? '' : '<button type="button" id="gateRef" class="mini noprint">새로 받기</button>'} <span>출처 인천국제공항공사</span></div>`;
  if (p.val && (p.man || !x || x.tm === 'P03')) h += gateMapHtml(p.stand, p.gate, p.man);
  return h;
}
