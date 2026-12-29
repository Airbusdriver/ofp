// pa.js — 도착 안내방송 알림 팝업 (사용자 결정 2026-12-30: 도착 40분 전, 중앙 팝업)
// - 이륙시간을 입력한 비행만 알린다(계획 ETD로 추측하지 않음). 수정한 ETA는 이 알림에만 쓴다
// - 앱이 화면에 없는 동안은 iPadOS가 멈추므로, 돌아왔을 때 아직 도착 전이면 남은 시간으로 바로 띄운다
import { nearHHMM } from './live.js';

const MIN = 60000;
export const LEAD = 40, SNOOZE = 5;

/** 알림 기준 시각: 수정한 ETA(HHMM, 계산 ETA에 가장 가까운 날짜)가 있으면 그것 → {eta, due} */
export function paTimes(eta, fix) {
  if (!Number.isFinite(eta)) return null;
  const e = nearHHMM(fix || '', eta) ?? eta;
  return { eta: e, due: e - LEAD * MIN };
}
/** 지금 띄울지. s = {done, snooze} */
export const paDue = (t, s, now) => !!t && !s.done && now >= t.due && now < t.eta && now >= (s.snooze || 0);
export const paLeft = (t, now) => Math.max(1, Math.ceil((t.eta - now) / MIN));

const hhmm = t => new Date(t).toISOString().slice(11, 16).replace(':', '');

// get() → {k, eta} (OFP·이륙시간이 없으면 null), store = {get, set}
export function initPa(get, store) {
  const dlg = document.getElementById('paDlg'), $ = id => document.getElementById(id);
  let st = null;
  const save = () => store.set('nf.pa', st);
  function cur() { // 편명·날짜·이륙시간이 같을 때만 완료·수정 ETA를 유지한다
    const c = get(); if (!c) return null;
    if (!st || st.k !== c.k) { const s = store.get('nf.pa', {}) || {}; st = s.k === c.k ? s : { k: c.k, fix: '', done: false, snooze: 0 }; }
    return paTimes(c.eta, st.fix);
  }
  function text(t) { return !t ? '이륙시간 입력 필요' : st.done ? '완료' : `${hhmm(t.due)}Z`; }
  function tick() {
    const t = cur(), now = Date.now();
    if (paDue(t, st || {}, now)) {
      $('paLeft').textContent = `${paLeft(t, now)}분 전`; $('paTime').textContent = `${hhmm(t.eta)}Z`;
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) dlg.close();
    const at = $('paAt'), re = $('paRe'); if (at) at.textContent = text(t); if (re) re.hidden = !(t && st.done);
  }
  dlg.addEventListener('cancel', e => e.preventDefault()); // 버튼으로만 닫는다
  $('paDone').onclick = () => { if (st) { st.done = true; save(); } tick(); };
  $('paSnooze').onclick = () => { if (st) { st.snooze = Date.now() + SNOOZE * MIN; save(); } tick(); };
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', tick); addEventListener('pageshow', tick);
  return {
    tick,
    bar() {
      const t = cur();
      return `<span class="kv noprint" id="paBar" title="도착 ${LEAD}분 전에 도착 안내방송 알림을 띄웁니다. 앱이 화면에 떠 있을 때만 제시간에 뜹니다">도착방송 알림 <b id="paAt">${text(t)}</b>${t ? ` <button type="button" class="mini" id="paRe"${st.done ? '' : ' hidden'}>다시 켜기</button> · ETA 수정 <input id="paEta" class="tko${st.fix ? ' set' : ''}" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="${hhmm(get().eta)}" value="${st.fix}" aria-label="도착방송 알림용 ETA, UTC HHMM"><b>Z</b>` : ''}</span>`;
    },
    bind(el) {
      const inp = el.querySelector('#paEta'), re = el.querySelector('#paRe');
      if (re) re.onclick = () => { st.done = false; st.snooze = 0; save(); tick(); };
      if (!inp) return;
      inp.oninput = () => {
        const v = inp.value.replace(/\D/g, '').slice(0, 4), ok = v.length === 4 && nearHHMM(v, 0) != null;
        inp.value = v; inp.classList.toggle('bad', v.length === 4 && !ok); inp.classList.toggle('set', ok);
        if (ok || v === '') { cur(); if (st.fix !== v) { st.fix = v; st.snooze = 0; save(); tick(); } }
      };
      inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    },
  };
}
