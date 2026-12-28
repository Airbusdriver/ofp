// bp.js — A350 Best Practice 정리 파일(HTML) 불러오기·저장
// 회사 절차·편조 후기가 담긴 내용은 공개 저장소에 넣지 않는다. 사용자가 고른 파일을 읽어 이 기기의 IndexedDB에만 저장한다.
const DB = 'ofp-bp', ST = 'kv', KEY = 'doc';
export const BP_TYPES = [['must', '필수'], ['opt', '허용'], ['role', '역할'], ['ke', 'KE 관행']];

async function tx(mode, fn) {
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

const escT = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TAGS = new Set(['DIV', 'SPAN', 'B', 'STRONG', 'EM', 'BR', 'P', 'Q', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const CLS = new Set(['tag', 't-must', 't-opt', 't-role', 't-ke', 'k', 'v', 'chk', 'mini', 'sub-h', 'taxi', 'step', 'line', 'who', 'gap']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH']);
/** 허용한 태그·클래스만 남긴다. 그 밖의 속성(이벤트·링크·스타일)은 버리고, 모르는 태그는 글자만 남긴다 */
function clean(node) {
  let h = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { h += escT(c.data); continue; }
    if (c.nodeType !== 1 || DROP.has(c.tagName.toUpperCase())) continue;
    if (!TAGS.has(c.tagName)) { h += clean(c); continue; }
    const t = c.tagName.toLowerCase(), k = [...c.classList].filter(x => CLS.has(x));
    h += t === 'br' ? '<br>' : `<${t}${k.length ? ` class="${k.join(' ')}"` : ''}>${clean(c)}</${t}>`;
  }
  return h;
}
const text = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';

export const isBpFile = s => /<html|<!doctype html/i.test(s.slice(0, 500));
export function parseBp(html, name) {
  const d = new DOMParser().parseFromString(html, 'text/html'), sections = [], known = new Set(BP_TYPES.map(x => x[0]));
  for (const s of d.querySelectorAll('section')) {
    const ul = s.querySelector('ul.items'); if (!ul) continue;
    const h2 = s.querySelector('h2'), n = text(h2 && h2.querySelector('.n'));
    const items = [...ul.children].filter(l => l.tagName === 'LI').map(l => ({ t: known.has(l.dataset.t) ? l.dataset.t : '', wide: !l.firstElementChild?.classList.contains('tag'), h: clean(l) }));
    sections.push({ n, title: text(h2).slice(n.length).trim(), items });
  }
  if (!sections.some(s => s.items.length)) throw new Error('Best Practice 정리 파일이 아닙니다');
  const checks = [...d.querySelectorAll('#checks li')].map(l => ({ q: text(l.querySelector('.q')), a: text(l.querySelector('.a')) })).filter(c => c.q);
  const legend = [...d.querySelectorAll('.legend > span')].map(clean);
  const foot = d.querySelector('footer');
  return { format: 'ofp-bp-v1', name: name || '', sub: text(d.querySelector('h1 small')), sections, checks, legend, foot: foot ? clean(foot) : '', at: Date.now() };
}

export const bpStore = {
  data: null,
  async load() { try { const d = await tx('readonly', s => s.get(KEY)); this.data = d && d.format === 'ofp-bp-v1' ? d : null; } catch (e) { console.warn('Best Practice 읽기 실패', e); this.data = null; } return this.data; },
  async import(html, name) {
    const d = parseBp(html, name);
    try { await tx('readwrite', s => s.put(d, KEY)); } catch (e) { throw new Error(`기기에 저장하지 못했습니다 (${e.message || e})`); }
    this.data = d;
    try { await navigator.storage?.persist?.(); } catch { }
    return `Best Practice ${d.sections.length}개 단원 · 셀프 체크 ${d.checks.length}개 불러옴`;
  },
  async clear() { await tx('readwrite', s => s.clear()); this.data = null; },
};
/** 셀프 체크 진행. 질문 문구를 키로 써서 파일을 바꿔도 같은 질문의 체크가 유지된다 */
export const bpCount = (d, ui) => d ? (d.checks.length ? `${d.checks.filter(c => ui.ck && ui.ck[c.q]).length}/${d.checks.length}` : '✓') : '없음';
