// rules.js — 'AIP/JEPP' 탭 자료: 출발·도착 공항 AIP에서 고른 규칙 카드와 경유 FIR 카드(enroute.js)
// 카드는 비공개 저장소(aip-cards)에 있다. AIP 원문이 들어 있으므로 이 공개 저장소에는 넣지 않는다.
// 설정에 읽기 전용 키를 넣은 경우에만 api.github.com에서 받는다(사용자 결정 2026-12-29). 보내는 것은 키뿐이다:
// 모든 공항 카드를 한 묶음으로 받으므로 공항 코드·편명·날짜·항로는 요청에 들어가지 않는다. 받은 카드는 이 기기에만 저장한다.
import { okFir } from './enroute.js';
const DB = 'ofp-rules', ST = 'kv', KEY = 'bundle', DAY = 86400000;
export const RULES_URL = 'https://api.github.com/repos/Airbusdriver/aip-cards/contents/';

export async function tx(mode, fn) {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('저장소가 다른 창에서 사용 중입니다'));
  });
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(ST, mode), q = fn(t.objectStore(ST));
      t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장 실패'));
    });
  } finally { db.close(); }
}

export const isRulesFile = s => s.slice(0, 80).includes('"aip-cards-bundle-v1"');
const okAirport = (k, a) => a && a.icao === k && /^[A-Z]{4}$/.test(k) && Number.isFinite(Date.parse(a.from)) && Number.isFinite(Date.parse(a.to))
  && (a.next === undefined || Array.isArray(a.next) && a.next.every(b => okAirport(k, b) && Date.parse(b.from) > Date.parse(a.from)))
  && (a.kind === 'raw' ? typeof a.text === 'string' : a.kind === 'cards' && [a.dep, a.arr].every(x => Array.isArray(x) && x.every(p => Array.isArray(p.cards))));
/** 형식이 하나라도 다르면 통째로 거절한다(이전 자료를 그대로 쓴다) */
export function checkBundle(d) {
  const e = d && d.format === 'aip-cards-bundle-v1' && d.airports && Object.entries(d.airports);
  if (!e || !e.length || !d.index?.airports || !e.every(([k, a]) => okAirport(k, a)) || d.fir !== undefined && !okFir(d.fir)) throw new Error('AIP 카드 파일이 아니거나 형식이 다릅니다');
  return d;
}
const same = (a, b) => JSON.stringify(a?.airports || 0) === JSON.stringify(b?.airports || 1) && (a?.fir || '') === (b?.fir || '');

export const rulesStore = {
  data: null,
  async load() { try { const d = await tx('readonly', s => s.get(KEY)); this.data = d ? checkBundle(d) : null; } catch (e) { console.warn('AIP 카드 읽기 실패', e); this.data = null; } return this.data; },
  async put(d) {
    checkBundle(d); const x = { ...d, at: Date.now() };
    try { await tx('readwrite', s => s.put(x, KEY)); } catch (e) { throw new Error(`기기에 저장하지 못했습니다 (${e.message || e})`); }
    this.data = x; try { await navigator.storage?.persist?.(); } catch { }
    return `AIP 카드 ${Object.keys(x.airports).length}개 공항 불러옴`;
  },
  async clear() { await tx('readwrite', s => s.delete(KEY)); this.data = null; },
};

async function get(key, file, ms = 20000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(RULES_URL + file, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return await r.json();
  } finally { clearTimeout(tm); }
}
/** 목록만 먼저 받아 비교하고, 바뀐 것이 있을 때만 묶음을 받는다. 새로 받았으면 true */
export async function syncRules(key) {
  const idx = await get(key, 'index.json');
  if (idx?.format !== 'aip-cards-index-v1') throw new Error('형식 다름');
  if (same(idx, rulesStore.data?.index)) return false;
  await rulesStore.put(await get(key, 'aip-cards-bundle.json', 60000)); return true;
}
export const rulesErr = e => e?.status === 401 ? '키가 맞지 않거나 만료됐습니다. 설정에서 다시 넣어 주세요.'
  : e?.status === 403 || e?.status === 404 ? '이 키로 카드 저장소를 읽을 수 없습니다. 키의 저장소와 Contents 읽기 권한을 확인해 주세요.'
  : e?.status ? `GitHub 오류(${e.status})로 받지 못했습니다.` : /저장|형식|카드 파일/.test(e?.message || '') ? e.message : '받지 못했습니다(오프라인이거나 연결 실패).';

/** 비행 시각 t가 그 판의 유효기간 안인지. 시행 시각은 나라마다 달라 앞뒤 하루는 '판이 바뀌는 날'로 알린다 */
export function validity(from, to, t) {
  if (t == null) return 'unknown';
  const a = Date.parse(from), b = Date.parse(to);
  if (t < a - DAY || t >= b + DAY) return 'bad';
  return t < a + DAY || t >= b - DAY ? 'edge' : 'ok';
}
/** 다음 판 카드가 함께 있으면(a.next) 비행 시각에 맞는 판을 고른다. 시각을 모르면 지금 판 */
export function pickEdition(a, t) {
  const l = a ? [a, ...(a.next || [])] : [], i = t == null ? 0 : Math.max(0, l.findLastIndex(x => t >= Date.parse(x.from)));
  return l.length ? { ...l[i], eds: l.map((x, j) => ({ from: x.from, on: j === i })) } : null;
}
export const allCards = l => (l || []).flatMap(p => p.cards);
/** 탭에 표시할 두 공항. t: 출발은 ETD, 도착은 ETA */
export function rulesPair(d, ofp, ctx) {
  return [['dep', '출발', ofp.dep, ctx.etd], ['arr', '도착', ofp.dest, ctx.eta]].filter(x => x[2]).map(([k, role, icao, t]) => { const a = pickEdition(d?.airports[icao], t); return { k, role, icao, t, a, v: a ? validity(a.from, a.to, t) : '' }; });
}
export function rulesCount(d, pair, jepp = false) {
  if (!d) return jepp ? 'JEPP' : '없음';
  if (pair.some(p => p.a && p.v !== 'ok')) return '판 확인';
  const n = pair.reduce((s, p) => s + (p.a?.kind === 'cards' ? allCards(p.a[p.k]).length : 0), 0);
  return n || (pair.some(p => p.a) ? '원문' : jepp ? 'JEPP' : '없음');
}
