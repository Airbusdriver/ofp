// bp-view.js — "BP"(A350 Best Practice) 탭 화면
import { esc } from './interp.js';
import { BP_TYPES, bpCount } from './bp.js';

/** d: bpStore.data(없으면 null) · ui: {f: 보기, hide: 답 가리기, ck: {질문: true}} */
export function renderBp(d, ui) {
  if (!d) return `<div class="panel"><p style="margin-top:0">A350 Best Practice 정리 파일(.html)을 불러오면 내용이 여기에 나옵니다. 파일은 이 기기에만 저장되고, 한 번 불러오면 오프라인에서도 보입니다.</p><button type="button" class="primary bp-import">Best Practice 불러오기</button></div>`;
  const cnt = t => d.sections.reduce((s, x) => s + x.items.filter(i => i.t === t && !(i.wide && /class="sub-h"/.test(i.h))).length, 0);
  const f = BP_TYPES.some(([k]) => k === ui.f) ? ui.f : 'all';
  let h = `<div class="bp-bar noprint"><div class="seg" id="bpF">${[['all', '전체'], ...BP_TYPES].map(([k, l]) => `<button type="button" data-f="${k}" class="${f === k ? 'on' : ''}">${l}${k === 'all' ? '' : `<span class="n">${cnt(k)}</span>`}</button>`).join('')}</div></div>`;
  if (d.legend.length) h += `<div class="bp-leg">${d.legend.map(x => `<span>${x}</span>`).join('')}</div>`;
  h += `<div class="bp-grid">`;
  for (const s of d.sections) {
    const its = s.items.filter(i => f === 'all' || i.t === f); if (!its.length) continue;
    h += `<section class="panel"><h3>${s.n ? `<span class="bp-n">${esc(s.n)}</span>` : ''}${esc(s.title)}</h3><ul class="bp-l">${its.map(i => `<li${i.wide ? ' class="wide"' : ''}>${i.h}</li>`).join('')}</ul></section>`;
  }
  h += '</div>';
  if (d.checks.length) h += `<section class="panel"><div class="bp-ch"><h3>심사 전 셀프 체크 <span class="note" id="bpCnt">${bpCount(d, ui)}</span></h3><span class="noprint"><button type="button" id="bpHide">${ui.hide ? '답 보기' : '답 가리기'}</button> <button type="button" id="bpReset">초기화</button></span></div>
    <ul class="bp-ck${ui.hide ? ' hide' : ''}" id="bpCk">${d.checks.map((c, i) => `<li><label><input type="checkbox" data-i="${i}"${ui.ck && ui.ck[c.q] ? ' checked' : ''}><span><b>${esc(c.q)}</b> <span class="a">${esc(c.a)}</span></span></label></li>`).join('')}</ul></section>`;
  if (d.foot) h += `<p class="note">${d.foot}</p>`;
  const at = new Date(d.at), p = n => String(n).padStart(2, '0');
  return h + `<p class="note">${[d.sub, d.name, `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())} 불러옴`].filter(Boolean).map(esc).join(' · ')} <button type="button" class="bp-import noprint">새 파일로 바꾸기</button></p>`;
}

/** hooks: {save, rerender, count} */
export function bindBp(el, d, ui, hooks) {
  if (!d) return;
  el.querySelector('#bpF').onclick = e => { const b = e.target.closest('button'); if (b) { ui.f = b.dataset.f; hooks.save(); hooks.rerender(); } };
  const ck = el.querySelector('#bpCk'); if (!ck) return;
  const upd = () => { hooks.save(); el.querySelector('#bpCnt').textContent = bpCount(d, ui); hooks.count(bpCount(d, ui)); };
  ck.onchange = e => { const q = d.checks[+e.target.dataset.i]?.q; if (!q) return; ui.ck ||= {}; if (e.target.checked) ui.ck[q] = true; else delete ui.ck[q]; upd(); };
  el.querySelector('#bpHide').onclick = e => { ui.hide = !ui.hide; ck.classList.toggle('hide', ui.hide); e.target.textContent = ui.hide ? '답 보기' : '답 가리기'; hooks.save(); };
  el.querySelector('#bpReset').onclick = () => { ui.ck = {}; for (const b of ck.querySelectorAll('input')) b.checked = false; upd(); };
}
