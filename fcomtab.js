// fcomtab.js — 기번별 OEB·TAB (사용자 요청 2026-12-30). 정보줄 기체 칩 아래에 표시한다
// FCOM 내용은 공개 저장소에 넣지 않는다. tools/build-tabdata.py로 만든 *_tab.json을 불러오면 이 기기의 IndexedDB에만 저장한다
// 적용 기번이 아니거나 등록부호를 모르면 내용을 표시하지 않는다
import { esc } from './interp.js';

const DB = 'ofp-fcomtab', ST = 'kv';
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
export const isTabFile = text => /"format"\s*:\s*"ofp-tab-v1"/.test(text.slice(0, 200));
const str = v => typeof v === 'string', strs = v => Array.isArray(v) && v.every(str), REG = /^HL\d{4}$/;
export function checkTab(j) {
  if (!j || j.format !== 'ofp-tab-v1') throw new Error('OEB·TAB 데이터 파일이 아닙니다');
  if (![j.rev, j.issue].every(str) || !strs(j.fleet) || !j.fleet.length || !Array.isArray(j.items) || !j.items.length) throw new Error('OEB·TAB 데이터 파일의 내용이 비어 있습니다');
  for (const i of j.items) if (!i || !['OEB', 'TAB'].includes(i.k) || ![i.id, i.sys, i.t, i.ko, i.dt, i.ref].every(str) || !strs(i.s) || !strs(i.a) || !(i.ac === null || (strs(i.ac) && i.ac.length && i.ac.every(r => REG.test(r))))
    || !Array.isArray(i.im) || !i.im.length || !i.im.every(g => g && Number.isInteger(g.p) && g.w > 0 && g.h > 0 && /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(g.d))) throw new Error('OEB·TAB 데이터 파일이 손상되었습니다');
  return j;
}
export const tabLabel = d => `FCOM REV ${d.rev} (${d.issue})`;
export const tabStore = {
  data: null,
  async load() { try { const d = await tx('readonly', s => s.get('tab')); this.data = d ? checkTab(d) : null; } catch (e) { console.warn('OEB·TAB 데이터 읽기 실패', e); this.data = null; } return this.data; },
  async import(j) {
    checkTab(j);
    try { await tx('readwrite', s => s.put(j, 'tab')); } catch (e) { throw new Error(`기기에 저장하지 못했습니다 (${e.message || e})`); }
    this.data = j; try { await navigator.storage?.persist?.(); } catch { }
    return `OEB·TAB ${tabLabel(j)} — OEB ${j.items.filter(i => i.k === 'OEB').length}건, TAB ${j.items.filter(i => i.k === 'TAB').length}건 불러옴`;
  },
  async clear() { await tx('readwrite', s => s.clear()); this.data = null; },
};
/** 기번에 해당하는 항목: oeb, own(일부 기번에만 적용되는 TAB), all(전 기번 공통 TAB). 상태 none·noreg·other·ok */
export function tabsFor(d, reg) {
  if (!d) return { st: 'none' }; if (!reg) return { st: 'noreg' }; if (!d.fleet.includes(reg)) return { st: 'other' };
  const l = d.items.filter(i => !i.ac || i.ac.includes(reg)), t = l.filter(i => i.k === 'TAB');
  return { st: 'ok', oeb: l.filter(i => i.k === 'OEB'), own: t.filter(i => i.ac), all: t.filter(i => !i.ac) };
}
const one = i => `<details class="actab-row ft-one" data-ft="${esc(i.id)}"><summary><span class="acl">${esc(i.k)}</span><span class="ft-t"><span class="actab${i.k === 'OEB' ? ' oeb' : ''}">${esc(i.k === 'OEB' ? `${i.sys} ` : '')}${esc(i.t)}</span><span class="ft-ko">${i.k === 'TAB' ? `${esc(i.sys)} · ` : ''}${esc(i.ko)}</span></span><span class="tabmore o">▸ 상세</span><span class="tabmore c">▾ 닫기</span></summary>
<div class="tabdet"><div class="tabsrc">${esc(i.ref)} · ${esc(i.id)} / ${esc(i.dt)} · 적용: ${i.ac ? esc(i.ac.join(', ')) : 'ALL'}${i.col ? ` · ${esc(i.col)}` : ''}</div>
<h4>상황</h4><ul>${i.s.map(x => `<li>${esc(x)}</li>`).join('')}</ul><h4>조치</h4><ul class="ft-act">${i.a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${i.note ? `<div class="tabsrc">※ ${esc(i.note)}</div>` : ''}
<h4>원본</h4>${i.im.map((g, n) => `<img class="ft-im" data-n="${n}" width="${g.w}" height="${g.h}" alt="${esc(i.t)} 원본 p.${g.p}"><div class="tabsrc">FCOM PDF p.${g.p}</div>`).join('')}</div></details>`;
/** extra = 다른 문서로 붙인 TAB(acft.js) */
export function renderTabs(d, reg, extra = '') {
  const r = tabsFor(d, reg), imp = '<button type="button" class="mini noprint" id="ftImport">데이터 불러오기</button>';
  if (r.st === 'none') return `${extra}<div class="ft-n"><span class="acl">OEB·TAB</span> 불러온 데이터 없음 ${imp}</div>`;
  if (r.st !== 'ok') return `${extra}<div class="ft-n"><span class="acl">OEB·TAB</span> ${r.st === 'noreg' ? '등록부호를 몰라 표시하지 않습니다' : `${esc(reg)}는 ${esc(tabLabel(d))}의 적용 기번이 아닙니다`}</div>`;
  const sys = [...new Set(r.all.map(i => i.sys))].join(' · ');
  return `<div class="ft">${r.oeb.map(one).join('') || '<div class="ft-n"><span class="acl">OEB</span> 해당 없음</div>'}${extra}${r.own.map(one).join('')}
${r.all.length ? `<details class="ft-all" data-ft="all"><summary><span class="acl">TAB</span><b>전 기번 공통 ${r.all.length}건</b><span class="ft-ko">${esc(sys)}</span><span class="tabmore o">▸ 펼치기</span><span class="tabmore c">▾ 접기</span></summary>${r.all.map(one).join('')}</details>` : ''}
<div class="ft-n">OEB·TAB: ${esc(tabLabel(d))} 기준 · 한글은 요약이며 원본이 우선</div></div>`;
}
/** 다시 그려도 펼친 상태를 지키고, 원본 그림은 펼칠 때만 넣는다 */
export function bindTabs(root, openSet) {
  const fill = e => { const i = tabStore.data?.items.find(x => x.id === e.dataset.ft); if (i) for (const m of e.querySelectorAll('.ft-im')) if (!m.src) m.src = i.im[+m.dataset.n].d; };
  for (const e of root.querySelectorAll('details[data-ft]')) {
    e.addEventListener('toggle', () => { if (e.open) { openSet.add(e.dataset.ft); fill(e); } else openSet.delete(e.dataset.ft); });
    if (openSet.has(e.dataset.ft)) { e.open = true; fill(e); }
  }
}
