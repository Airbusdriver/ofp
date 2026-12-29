// atis.js — WX 탭의 공항 ATIS (airframes.io D-ATIS: 항공기가 ACARS로 받은 ATIS를 수신국이 모은 자료)
// 외부 서버에 요청하는 기능은 이것과 rules.js뿐이다(사용자 결정 2026-12-29). 보내는 것은 API 키와 OFP에 나오는 공항 코드뿐이고,
// 편명·날짜·시각·항로·OFP 내용은 보내지 않는다. 키는 설정에서 넣어 이 기기에만 저장한다(저장소에 넣지 않음).
import { esc } from './interp.js';

export const ATIS_URL = 'https://api.airframes.io/v1/atis/latest';
const MIN = 60000, HOURS = 12;
export const ATIS_OLD = 60; // 마지막 수신 뒤 이 시간(분)이 지나면 '지난 ATIS'로 표시

// 요청할 공항: 출발·도착·교체 다음에 REFILE·ERA·OFP에 TAF가 실린 공항 (API 한도 50곳)
export function atisAirports(ofp, wx) {
  const main = [ofp.dep, ofp.dest, ofp.altn], rest = [...(ofp.refile || []), ...(ofp.era3 || []), ...(ofp.era || []), ...(wx?.all || []).map(x => x.icao)];
  return [...new Set([...main, ...rest])].filter(a => /^[A-Z]{4}$/.test(a || '')).slice(0, 50);
}

// API 응답 → 저장할 값만. 모르는 형식은 버린다
export function cleanRows(data) {
  if (!Array.isArray(data)) throw new Error('형식 다름');
  const ms = s => { const t = Date.parse(s || ''); return Number.isFinite(t) ? t : null; };
  return data.filter(r => r && /^[A-Z]{4}$/.test(r.airport || '') && r.type !== 'enroute').map(r => ({
    a: r.airport, t: r.type || 'combined', l: r.letter || '', iss: ms(r.issuedAt), rx: ms(r.lastReceivedAt) ?? ms(r.issuedAt), x: String(r.text || '').trim(), bad: r.crcOk === false, na: r.available === false,
  })).filter(r => r.rx != null && (r.x || r.na));
}
// 받은 공항은 새 자료로 바꾸고, 나머지는 24시간까지만 둔다(오프라인에서 다시 볼 때)
export const mergeRows = (old, rows, asked, now) => [...(old || []).filter(r => !asked.includes(r.a) && now - r.rx < 24 * 60 * MIN), ...rows];

// 화면에 낼 ATIS. 출발공항: 출발용 + 도착용, 그 밖: 도착용(없으면 출발용). 구분 없는 ATIS는 앞의 것보다 새로울 때만
export function pickAtis(rows, icao, role) {
  const m = (rows || []).filter(r => r.a === icao), by = t => m.find(r => r.t === t), dep = by('departure'), arr = by('arrival'), all = by('combined');
  const out = (role === 'dep' ? [dep, arr] : [arr || dep]).filter(Boolean);
  if (all && (!out.length || (!all.bad && out.every(r => all.rx > r.rx)))) out.unshift(all);
  return out;
}

export async function fetchAtis(key, airports, ms = 12000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(`${ATIS_URL}?airport=${airports.join(',')}&hours=${HOURS}`, { headers: { 'X-API-Key': key }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return cleanRows((await res.json())?.data);
  } finally { clearTimeout(tm); }
}
export const atisErr = e => e?.status === 401 || e?.status === 403 ? 'API 키가 맞지 않습니다. 설정에서 다시 넣어 주세요.'
  : e?.status === 429 ? '무료 요청 한도(1분 10회·하루 500회)를 넘었습니다. 잠시 뒤 다시 받아 주세요.'
  : e?.status ? `ATIS 서버 오류(${e.status})로 받지 못했습니다.` : '받지 못했습니다(오프라인이거나 연결 실패).';

const KIND = { departure: '출발', arrival: '도착', combined: '출발·도착 공용' };
const z = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${p(d.getUTCDate())}일 ${p(d.getUTCHours())}${p(d.getUTCMinutes())}Z`; };
export const ago = m => m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''} 전`;

function card(r, now) {
  const m = Math.max(0, Math.floor((now - r.rx) / MIN)), old = m >= ATIS_OLD;
  return `<div class="at-c${old ? ' at-old' : ''}"><div class="at-h"><b>${KIND[r.t] || '구분 미상'} ATIS${r.l ? ` <span class="at-l">${esc(r.l)}</span>` : ''}</b><span class="at-ago">${ago(m)} 수신</span>${old ? '<span class="chip at-w">지난 ATIS</span>' : ''}${r.bad ? '<span class="chip at-w">수신 오류 — 글자가 틀릴 수 있음</span>' : ''}<span class="note">${r.iss != null ? `발행 ${z(r.iss)}` : ''}</span></div>
    ${r.na ? '<div class="note">ATIS 제공 안 됨으로 수신</div>' : ''}${r.x ? `<div class="mono at-x">${esc(r.x)}</div>` : ''}</div>`;
}

// s: { key, rows, st: ''|'load', err, at }
export function atisBar(s, now = Date.now()) {
  if (!s.key) return `<b>ATIS</b> <span class="note">설정에서 airframes.io API 키를 넣으면 이 탭을 열 때 자동으로 받습니다.</span> <button type="button" class="mini noprint" data-atis="set">키 입력</button>`;
  return `<b>ATIS</b> <span class="note">${s.st === 'load' ? '받는 중…' : [s.err, s.at ? `${ago(Math.max(0, Math.floor((now - s.at) / MIN)))} 확인` : ''].filter(Boolean).map(esc).join(' · 마지막 ')}</span> <button type="button" class="mini noprint" data-atis="get"${s.st === 'load' ? ' disabled' : ''}>새로 받기</button>`;
}
export function atisHtml(s, icao, role, now = Date.now()) {
  if (!s.key && !s.rows?.length) return '';
  const p = pickAtis(s.rows, icao, role);
  return p.length ? p.map(r => card(r, now)).join('') : s.at && s.st !== 'load' && !s.err ? `<div class="note at-none">ATIS 없음 (최근 ${HOURS}시간 수신 자료 없음)</div>` : '';
}
export function atisExtra(s, airports, main, now = Date.now()) {
  const l = airports.filter(a => !main.includes(a) && pickAtis(s.rows, a, 'arr').length);
  return { n: l.length, html: l.map(a => `<div class="grp">${esc(a)}<span class="ln"></span></div>${atisHtml(s, a, 'arr', now)}`).join('') };
}
