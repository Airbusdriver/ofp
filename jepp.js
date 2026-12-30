// jepp.js — AIP 탭에 함께 보여 줄 Jeppesen 자료(국가 규칙 원문, AIP와 대조한 결과)
// 회사 매뉴얼 원문이 담기므로 이 공개 저장소에도 GitHub 비공개 저장소에도 두지 않는다. 사용자가 고른 파일을 이 기기(IndexedDB)에만 저장한다.
// 파일은 tools/build-jepp.py로 만든다. 쪽 그림은 크기가 커서 따로 저장하고 펼칠 때만 읽는다.
import { tx } from './rules.js';

export const isJeppFile = s => s.slice(0, 80).includes('"jepp-rules-v1"');
const okPage = p => Number.isInteger(p.p) && typeof p.l === 'string' && typeof p.t === 'string';
const okRow = c => typeof c.k === 'string' && ['same', 'diff', 'aip', 'jepp'].includes(c.st) && (c.st === 'aip' || typeof c.j?.q === 'string');
const str = x => typeof x === 'string', okItem = x => str(x?.t) && ['', 'M', 'R'].includes(x.lv || '') && (!x.lv || str(x.w)) && (x.v === undefined || str(x.v)) && (x.s === undefined || Array.isArray(x.s) && x.s.every(str)) && Array.isArray(x.src) && x.src.length > 0 && x.src.every(y => Array.isArray(y) && y.length === 2 && y.every(str));
const okKo = k => k === undefined || k && str(k.at) && k.pages && Object.values(k.pages).every(str) && Array.isArray(k.secs) && k.secs.every(s => str(s?.h) && Array.isArray(s.i) && s.i.every(okItem));
/** 형식이 하나라도 다르면 통째로 거절한다(이전 자료를 그대로 쓴다) */
export function checkJepp(d) {
  const s = d && d.format === 'jepp-rules-v1' && /^\d{4}-\d\d-\d\d$/.test(d.made) && d.states && Object.values(d.states);
  if (!s || !s.length || !s.every(x => Array.isArray(x.prefix) && Array.isArray(x.pages) && x.pages.every(okPage) && Array.isArray(x.cmp) && x.cmp.every(okRow) && okKo(x.ko))) throw new Error('Jeppesen 자료 파일이 아니거나 형식이 다릅니다');
  return d;
}
const IMGS = typeof IDBKeyRange === 'undefined' ? null : IDBKeyRange.bound('jeppimg:', 'jeppimg;'); // 쪽마다 따로 둔 그림(전부 합치면 수십 MB라 펼친 쪽만 읽는다)
export const jeppStore = {
  data: null,
  async load() { try { const d = await tx('readonly', s => s.get('jepp')); this.data = d ? checkJepp(d) : null; } catch (e) { console.warn('Jeppesen 자료 읽기 실패', e); this.data = null; } return this.data; },
  async put(d) {
    const { img = {}, ...x } = checkJepp(d);
    try { await tx('readwrite', s => { s.delete('jeppimg'); s.delete(IMGS); for (const [p, b] of Object.entries(img)) s.put(b, `jeppimg:${p}`); return s.put(x, 'jepp'); }); } catch (e) { throw new Error(`기기에 저장하지 못했습니다 (${e.message || e})`); }
    this.data = x; try { await navigator.storage?.persist?.(); } catch { }
    return `Jeppesen 자료 ${Object.keys(x.states).length}개 나라 불러옴 (${x.made})`;
  },
  async img(p) { return await tx('readonly', s => s.get(`jeppimg:${p}`)) || (await tx('readonly', s => s.get('jeppimg')))?.[p] || null; }, // 뒤는 v1.56 이전에 저장한 자료
  async clear() { await tx('readwrite', s => { s.delete('jeppimg'); s.delete(IMGS); return s.delete('jepp'); }); this.data = null; },
};
/** 공항의 나라 자료. ICAO 앞 글자가 가장 길게 맞는 나라를 고른다. 없으면 null */
export function jeppState(d, icao) {
  let best = null, n = 0;
  for (const [cc, s] of Object.entries(d?.states || {})) for (const p of s.prefix) if (p.length > n && (icao || '').startsWith(p)) { best = { cc, ...s }; n = p.length; }
  return best;
}
const sq = s => s.replace(/\s+/g, '');
/** 한글 번역(tools/jepp-ko.py로 넣음)을 지금 원문과 맞춰 본다. 번역할 때의 원문과 다르면 다시 번역 필요.
 * items: 번역한 원문이 지금 쪽에 없는 항목 · pages: 글이 달라졌거나 새로 생긴 쪽 · gone: 없어진 쪽 */
export function koState(st) {
  if (!st?.ko) return null;
  const now = new Map(st.pages.map(p => [p.l, sq(p.t)])), was = st.ko.pages, items = new Set();
  for (const s of st.ko.secs) for (const x of s.i) if (!x.src.every(([l, q]) => now.get(l)?.includes(sq(q)))) items.add(x);
  return { items, pages: new Set([...now].filter(([l, t]) => was[l] === undefined || sq(was[l]) !== t).map(([l]) => l)), gone: Object.keys(was).filter(l => !now.has(l)) };
}
const norm = s => (s || '').replace(/[\s\-•*]+/g, '').toLowerCase();
/** AIP 항목(국지절차 + ICAO 차이)에 대조 결과를 붙인다. 대조한 뒤 AIP 글이 바뀌었으면 'stale'로 돌려 '같음'을 그대로 보여주지 않는다 */
export function mergeJepp(rows, st) {
  if (!st) return rows.map(x => ({ ...x, st: '' }));
  return rows.map(x => {
    const c = st.cmp.find(y => y.k === x.k); if (!c) return { ...x, st: 'new' };
    return { ...x, st: c.a && norm(c.a.q) === norm(x.q) ? c.st : 'stale', n: c.n, j: c.j };
  });
}
/** AIP 카드에 짝이 없는 대조 결과: Jeppesen에만 있는 내용, 또는 카드가 아직 이전 것인 경우 */
export const restJepp = (st, keys) => (st?.cmp || []).filter(c => !keys.has(c.k)).map(c => ({ k: c.k, v: c.a?.v || c.j.v, r: c.a?.r || '', q: c.a?.q || '', st: c.st, n: c.n, j: c.j }));
