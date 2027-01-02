// pa.js — 알림 팝업: ⓪ ATC clearance 요청 시점(clr.js) ① 도착 40분 전 도착 안내방송 ② TOD에서 CABIN CREW, PREPARE FOR LANDING (사용자 결정 2026-12-30)
// - 이륙시간을 입력하지 않으면 계획 ETD로 계산하고 팝업에 그렇게 적는다. 고친 ETA·TOD는 이 알림에만 쓴다
// - 앱이 화면에 없는 동안은 iPadOS가 멈추므로, 돌아왔을 때 아직 도착 전이면 바로 띄운다
import { distNM } from './core.js';
import { nearHHMM } from './live.js';
import { clrRule, clrTimes, clrSrc } from './clr.js';
import { esc } from './interp.js';

const MIN = 60000;
export const LEAD = 40, SNOOZE = 5;

/** navlog 지점 → 이륙 후 TOD까지의 분. 마지막 순항 지점과 다음 DSC 지점 사이에서만 잡는다. 없으면 null */
export function findTod(pts) {
  let i = (pts || []).length - 1; while (i >= 0 && !(pts[i].phase === 'CRZ' && pts[i].fl > 0)) i--;
  const a = pts && pts[i], b = pts && pts[i + 1];
  if (!a || !b || b.phase !== 'DSC' || !Number.isFinite(a.cum) || !(b.cum >= a.cum)) return null;
  const d = (p, q) => distNM([p.lat, p.lon], [q.lat, q.lon]);
  let rest = 0; for (let k = i + 1; k < pts.length - 1; k++) rest += d(pts[k], pts[k + 1]); // 첫 DSC 지점부터 착륙까지
  const leg = d(a, b), before = 3 * a.fl / 10 + 10 - rest; // 첫 DSC 지점보다 몇 NM 앞인가
  const f = leg > 0 ? Math.min(1, Math.max(0, 1 - before / leg)) : 0;
  return a.cum + (b.cum - a.cum) * f;
}
/** 알림 시각. c = {eta, etd, tod(분)}, fix = {eta, tod}(HHMM) → {eta, arr, tod, est} */
export function paTimes(c, fix = {}) {
  if (!c || !Number.isFinite(c.eta)) return null;
  const eta = nearHHMM(fix.eta || '', c.eta) ?? c.eta, base = c.tod == null ? null : c.etd + c.tod * MIN + (eta - c.eta), own = nearHHMM(fix.tod || '', base ?? eta - 30 * MIN);
  return { eta, arr: eta - LEAD * MIN, tod: own ?? base, est: own == null };
}
/** 지금 띄울지. at = 알림 시각, s = {done, snooze} */
export const paDue = (at, eta, s, now) => Number.isFinite(at) && !s.done && now >= at && now < eta && now >= (s.snooze || 0);
export const paLeft = (eta, now) => Math.max(1, Math.ceil((eta - now) / MIN));

const hhmm = t => new Date(t).toISOString().slice(11, 16).replace(':', '');
const CLR = { id: 'c', title: 'REQUEST\nATC CLEARANCE' };
const KINDS = [ // 겹치면 앞의 것부터 하나씩
  { id: 't', at: 'tod', title: 'CABIN CREW,\nPREPARE FOR LANDING' },
  { id: 'a', at: 'arr', title: '도착 안내방송 할 시간입니다' },
];

// get() → {k, plan(계획 ETD 기준), eta, etd, tod} (OFP나 시각이 없으면 null), clr() → {k, icao, etd(OFP 계획)} (이륙했거나 없으면 null), store = {get, set}
export function initPa(get, clr, store) {
  const dlg = document.getElementById('paDlg'), $ = id => document.getElementById(id);
  let cs = null; // clearance: 편명·날짜마다 {k, ref, c}
  const saveC = () => store.set('nf.clr', cs);
  function curC() {
    const c = clr(); if (!c) return null;
    if (!cs || cs.k !== c.k) { const s = store.get('nf.clr', {}) || {}; cs = s.k === c.k && s.c ? s : { k: c.k, ref: '', c: {} }; }
    const own = (store.get('nf.clrMin', {}) || {})[c.icao], r = clrRule(c.icao, c.etd, store.get('nf.clrData', null), own);
    return { ...c, r, t: clrTimes(r, c.etd, cs.ref) };
  }
  const textC = x => cs.c.done ? '완료' : x.t ? `${hhmm(x.t.at)}Z` : '자료 없음';
  let st = null, now1 = null; // now1 = 지금 떠 있는 알림
  const save = () => store.set('nf.pa', st), fresh = k => ({ k, eta: '', tod: '', a: {}, t: {} });
  function cur() { // 편명·날짜·이륙시간이 같을 때만 완료·수정값을 유지한다
    const c = get(); if (!c) return null;
    if (!st || st.k !== c.k) { const s = store.get('nf.pa', {}) || {}; st = s.k === c.k && s.a && s.t ? s : fresh(c.k); }
    return paTimes(c, st);
  }
  const text = (t, id) => { const at = id === 'a' ? t.arr : t.tod; return st[id].done ? '완료' : at == null ? '직접 입력' : `${id === 't' && t.est ? '약 ' : ''}${hhmm(at)}Z`; };
  function tick() {
    const now = Date.now(), x = curC(), due = x && x.t && paDue(x.t.at, x.t.end, cs.c, now);
    if (x) { const at = $('pa-c'), re = $('paRe-c'), src = $('clrSrc'); if (at) at.textContent = textC(x); if (re) re.hidden = !cs.c.done; if (src) src.textContent = clrSrc(x.r, now); }
    $('paKind').textContent = due ? 'ATC 알림' : 'PA 알림'; $('paDone').textContent = due ? '요청 완료' : '방송 완료';
    if (due) {
      now1 = 'c'; if ($('paTitle').textContent !== CLR.title) $('paTitle').textContent = CLR.title;
      $('paInfo').innerHTML = `${esc(x.icao)} ${x.t.est ? 'ETD' : esc(x.r.ref)} <b>${hhmm(x.t.base)}Z</b> · 요청 <b>${hhmm(x.t.at)}${x.t.to == null ? 'Z부터' : `–${hhmm(x.t.to)}Z`}</b>`;
      $('paPlan').hidden = false; $('paPlan').textContent = `${x.t.est && !x.r.own ? `${x.r.ref} 시각을 입력하지 않아 OFP ETD로 계산했습니다\n` : ''}${clrSrc(x.r, now)}`;
      if (!dlg.open) dlg.showModal();
      return;
    }
    $('paPlan').textContent = '이륙시간을 입력하지 않아 계획 ETD로 계산했습니다';
    const t = cur(), k = t && KINDS.find(x => paDue(t[x.at], t.eta, st[x.id], now));
    now1 = k ? k.id : null;
    if (k) {
      if ($('paTitle').textContent !== k.title) $('paTitle').textContent = k.title;
      $('paInfo').innerHTML = `${k.id === 't' ? `TOD <b>${t.est ? '약 ' : ''}${hhmm(t.tod)}Z</b>` : `도착 <b>${paLeft(t.eta, now)}분 전</b>`} · ETA <b>${hhmm(t.eta)}Z</b>`; $('paPlan').hidden = !get().plan || !!st.eta;
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) dlg.close();
    if (t) for (const id of ['a', 't']) { const at = $(`pa-${id}`), re = $(`paRe-${id}`); if (at) at.textContent = text(t, id); if (re) re.hidden = !st[id].done; }
  }
  const act = fn => () => { if (now1 === 'c') { fn(cs.c); saveC(); } else if (st && now1) { fn(st[now1]); save(); } tick(); };
  dlg.addEventListener('cancel', e => e.preventDefault()); // 버튼으로만 닫는다
  $('paDone').onclick = act(s => { s.done = true; });
  $('paSnooze').onclick = act(s => { s.snooze = Date.now() + SNOOZE * MIN; });
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', tick); addEventListener('pageshow', tick);
  return {
    tick,
    /** '할 일' 탭이 읽는 값: 알림 시각과 완료 여부 */
    peek() { const x = curC(), t = cur(); return { clr: x && x.t ? { icao: x.icao, ref: x.r.ref, t: x.t, done: !!cs.c.done } : null, t, fixEta: !!(t && st.eta), fixTod: !!(t && st.tod), todDone: !!(t && st.t.done), arrDone: !!(t && st.a.done) }; },
    bar() {
      const x = curC(), rex = x ? ` <button type="button" class="mini" id="paRe-c"${cs.c.done ? '' : ' hidden'}>다시 켜기</button>` : '';
      const one = (id, ph, v, tip, n = 4) => `<input id="${id}" class="tko${v ? ' set' : ''}" type="text" inputmode="numeric" maxlength="${n}" autocomplete="off" placeholder="${ph}" value="${v}" aria-label="${tip}" title="${tip}">`;
      const h = !x ? '' : `<span class="kv noprint pa-bar" id="clrBar"><span>CLR 요청 <b id="pa-c">${textC(x)}</b>${rex}</span>${x.r.none || x.r.own ? `<span>ETD ${one('clrMin', '–', x.r.own ? x.r.m : '', 'ETD 몇 분 전에 알릴지', 3)} 분 전</span>` : ''}${x.t ? `<span>${esc(x.r.ref)} ${one('clrRef', hhmm(x.etd), cs.ref, `${esc(x.r.ref)} 시각, UTC HHMM`)}<b>Z</b></span>` : ''}<details class="clr-src"><summary>근거</summary><span id="clrSrc">${esc(clrSrc(x.r))}</span></details></span>`;
      return h + this.paBar();
    },
    paBar() {
      const t = cur(), re = id => ` <button type="button" class="mini" id="paRe-${id}"${st[id].done ? '' : ' hidden'}>다시 켜기</button>`;
      const inp = (f, ph, tip) => `<input id="paFix-${f}" class="tko${st[f] ? ' set' : ''}" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="${ph}" value="${st[f]}" aria-label="PA 알림용 ${tip}, UTC HHMM" title="${tip}. 이 알림에만 씁니다"><b>Z</b>`;
      if (!t) return '<span class="kv noprint" id="paBar">PA 알림 <b>ETA 없음</b></span>';
      const p = paTimes(get());
      return `<span class="kv noprint pa-bar" id="paBar" title="앱이 화면에 떠 있을 때만 제시간에 뜹니다"><span>도착방송 <b id="pa-a">${text(t, 'a')}</b>${re('a')}</span><span>TOD PA <b id="pa-t">${text(t, 't')}</b>${re('t')}</span><span>수정 ETA ${inp('eta', hhmm(p.eta), '실제 ETA')}</span><span>TOD ${inp('tod', p.tod == null ? 'HHMM' : hhmm(p.tod), 'FMS TOD 시각')}</span></span>`;
    },
    bind(el, redraw) {
      const cr = el.querySelector('#clrRef'), cm = el.querySelector('#clrMin'), rc = el.querySelector('#paRe-c');
      if (rc) rc.onclick = () => { cs.c = {}; saveC(); tick(); };
      if (cr) { cr.oninput = () => {
        const v = cr.value.replace(/\D/g, '').slice(0, 4), ok = v.length === 4 && nearHHMM(v, 0) != null;
        cr.value = v; cr.classList.toggle('bad', v.length === 4 && !ok); cr.classList.toggle('set', ok);
        if ((ok || v === '') && curC() && cs.ref !== v) { cs.ref = v; delete cs.c.snooze; saveC(); tick(); }
      }; cr.onkeydown = e => { if (e.key === 'Enter') cr.blur(); }; }
      if (cm) { cm.onchange = () => {
        const v = cm.value.replace(/\D/g, ''), c = clr(); if (!c) return;
        const all = { ...store.get('nf.clrMin', {}) }; if (+v >= 1 && +v <= 120) all[c.icao] = +v; else delete all[c.icao];
        store.set('nf.clrMin', all); redraw();
      }; cm.onkeydown = e => { if (e.key === 'Enter') cm.blur(); }; }
      for (const id of ['a', 't']) { const re = el.querySelector(`#paRe-${id}`); if (re) re.onclick = () => { st[id] = {}; save(); tick(); }; }
      for (const f of ['eta', 'tod']) {
        const inp = el.querySelector(`#paFix-${f}`); if (!inp) continue;
        inp.oninput = () => {
          const v = inp.value.replace(/\D/g, '').slice(0, 4), ok = v.length === 4 && nearHHMM(v, 0) != null;
          inp.value = v; inp.classList.toggle('bad', v.length === 4 && !ok); inp.classList.toggle('set', ok);
          if ((ok || v === '') && cur() && st[f] !== v) { st[f] = v; delete st.t.snooze; if (f === 'eta') delete st.a.snooze; save(); tick(); }
        };
        inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      }
    },
  };
}
