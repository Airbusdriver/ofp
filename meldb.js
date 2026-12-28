// meldb.js — MEL·CDL 데이터 파일(ofp-mel-v1, ofp-cdl-v1) 불러오기·저장·찾기
// 회사 MEL·CDL 원문은 공개 저장소에 넣지 않는다. 사용자가 파일(tools/build-meldata.mjs·build-cdldata.mjs로 만든 JSON)을 불러오면 이 기기의 IndexedDB에만 저장한다.
const DB = 'ofp-mel', ST = 'kv';
const RI_DAYS = { B: 3, C: 10, D: 120 };

function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('저장소가 다른 창에서 사용 중입니다'));
  });
}
async function tx(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(ST, mode), q = fn(t.objectStore(ST));
      t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장 실패'));
    });
  } finally { db.close(); }
}

const FMT = { 'ofp-mel-v1': 'mel', 'ofp-cdl-v1': 'cdl' };
/** 파일 앞부분으로 MEL·CDL 데이터 파일인지 본다 */
export const isManualFile = text => /"format"\s*:\s*"ofp-(mel|cdl)-v1"/.test(text.slice(0, 200));
export function checkManual(j) {
  const k = j && FMT[j.format]; if (!k) throw new Error('MEL·CDL 데이터 파일이 아닙니다');
  const str = v => typeof v === 'string', N = k.toUpperCase();
  if (![j.items, j.fleet, k === 'mel' ? j.ops : j.gen].every(a => Array.isArray(a) && a.length) || !str(j.rev) || !str(j.date)) throw new Error(`${N} 데이터 파일의 내용이 비어 있습니다`);
  if (j.items.some(i => !i || !str(i.id) || !str(i.x)) || (k === 'mel' ? j.ops.some(o => !o || !Array.isArray(o.ids) || !str(o.x)) : !Array.isArray(j.ill))) throw new Error(`${N} 데이터 파일이 손상되었습니다`);
  return k;
}

export const melStore = {
  data: { mel: null, cdl: null },
  async load() {
    for (const k of ['mel', 'cdl']) try { const d = await tx('readonly', s => s.get(k)); this.data[k] = d && checkManual(d) === k ? d : null; } catch (e) { console.warn(`${k} 데이터 읽기 실패`, e); this.data[k] = null; }
    return this.data;
  },
  async import(j) {
    const k = checkManual(j);
    try { await tx('readwrite', s => s.put(j, k)); } catch (e) { throw new Error(`기기에 저장하지 못했습니다 (${e.message || e})`); }
    this.data[k] = j;
    try { await navigator.storage?.persist?.(); } catch { } // 저장 유지 요청(거절돼도 동작)
    return `${k.toUpperCase()} ${label(j)} — ${j.items.length}개 항목 불러옴`;
  },
  async clear() { await tx('readwrite', s => s.clear()); this.data = { mel: null, cdl: null }; },
};
/** 개정 표시: "REV 04 (인가 2026-09-01) · TR2026-005 · 발행일 2026-11-12" */
export const label = d => [`REV ${d.rev}${d.appr ? ` (인가 ${d.appr})` : ''}`, d.tr && `TR${d.tr}`, `발행일 ${d.date}`].filter(Boolean).join(' · ');

const fits = (x, reg) => !x.ac || x.ac.includes(reg);
/** OFP 번호("24-22-02A_350")를 MEL 번호로. 뒤의 _접미는 뗀다. 형식이 아니면 null */
export function melNo(ref) { const m = /^(\d\d-\d\d-\d\d(?:-\d\d)?)([A-Z]?)(?:_[A-Z0-9]+)?$/i.exec(String(ref || '').trim()); return m ? { no: m[1], cond: m[2].toUpperCase() } : null; }

/** 이 등록부호에 이 MEL을 쓸 수 있는지: ok | none(데이터 없음) | noreg(등록부호 모름) | other(적용 기번 아님) */
export function melScope(d, reg) { return !d ? 'none' : !reg ? 'noreg' : d.fleet.includes(reg) ? 'ok' : 'other'; }

/** 번호에 맞는 조건들. 조건 글자가 없으면 그 항목의 모든 조건 */
export function findMel(d, ref, reg) {
  const n = melNo(ref); if (!n) return { list: [], bad: true };
  const same = d.items.filter(i => i.id.slice(0, -1) === n.no && (!n.cond || i.id.slice(-1) === n.cond));
  const list = same.filter(i => fits(i, reg)).map(i => ({ ...i, proc: procOf(d, i, reg), refs: refsOf(d, i, reg) }));
  return { list, otherReg: !list.length && same.length > 0, all: !n.cond };
}
const procOf = (d, i, reg) => i.o ? d.ops.filter(o => o.ids.includes(i.id) && fits(o, reg)) : [];
// "Refer to Item 34-12-01 ADR" — 함께 적용할 참조 항목
function refsOf(d, it, reg) {
  const o = [];
  for (const m of it.x.matchAll(/Refer\s+to\s+Item\s+(\d\d-\d\d-\d\d(?:-\d\d)?)([A-Z]?)(?![A-Z0-9])/g)) {
    const id = m[1] + m[2]; if (o.some(r => r.id === id) || it.id.startsWith(id)) continue;
    const list = d.items.filter(i => i.id.slice(0, -1) === m[1] && (!m[2] || i.id === id) && fits(i, reg));
    o.push({ id, t: list.length ? list[0].t : '', list: list.map(i => ({ ...i, proc: procOf(d, i, reg), refs: [] })) });
  }
  return o;
}
export function riText(ri) { return RI_DAYS[ri] ? `${ri} · ${RI_DAYS[ri]}일 (발견일 제외)` : ri === 'A' ? 'A · 아래 조건에 적힌 기간' : `${ri} · 기한 표시 없음`; }
/** Ops Proc 본문에서 FLIGHT PLANNING RESTRICTIONS 부분과 나머지를 나눈다. 해당 부분이 없으면 fpr = null */
export function splitProc(x) {
  const L = x.split('\n'), a = L.findIndex(l => /^\s*FLIGHT PLANNING RESTRICTIONS\s*$/.test(l));
  if (a < 0) return { fpr: null, rest: x };
  let b = L.findIndex((l, i) => i > a && /^\s*(FLIGHT CREW|CABIN CREW)\s*$/.test(l)); if (b < 0) b = L.length;
  const f = L.slice(a + 1, b), n = Math.min(...f.filter(l => l.trim() && l[0] !== '\f').map(l => l.search(/\S/)));
  return { fpr: f.map(l => l[0] === '\f' ? l : l.slice(isFinite(n) ? n : 0)).join('\n'), rest: [...L.slice(0, a), ...L.slice(b)].join('\n') };
}

/* ---------- CDL ---------- */
/** OFP 번호("27-21", 뒤의 글자·_접미는 뗀다)를 CDL 번호로 */
export function cdlNo(ref) { const m = /^(\d\d-\d\d)(?:-?[A-Z]|\([A-Z]\))?(?:_[A-Z0-9]+)?$/i.exec(String(ref || '').trim()); return m ? m[1] : null; }
export function findCdl(d, ref, reg) {
  const no = cdlNo(ref); if (!no) return { list: [], bad: true };
  const same = d.items.filter(i => i.id === no), list = same.filter(i => fits(i, reg)).map(i => ({ ...i, ill: d.ill.filter(g => g.id === no && fits(g, reg)) }));
  return { no, list, otherReg: !list.length && same.length > 0 };
}
/** 이 비행의 CDL 항목들 사이의 조합 확인: 함께 쓸 수 없다고 적힌 쌍, 같은 ATA 장에 2개 이상 */
export function cdlCombos(d, nos, reg) {
  const u = [...new Set(nos)], ban = [], ch = {};
  for (const a of u) {
    (ch[a.slice(0, 2)] ||= []).push(a);
    for (const i of d.items) if (i.id === a && i.not && fits(i, reg)) for (const b of i.not) if (u.includes(b) && !ban.some(p => p.includes(a) && p.includes(b))) ban.push([a, b]);
  }
  return { ban, same: Object.values(ch).filter(l => l.length > 1), total: u.length };
}
