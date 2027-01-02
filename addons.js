// 도구 목록과 화면 — OFP 화면과 별도인 '도구' 메뉴. 도구는 addon/<id>/index.html을 iframe으로 띄워 서로 영향을 주지 않는다
// 도구 추가: 아래 ADDONS에 한 줄 + sw.js ADDON_FILES에 파일 + ADDONS_VER 올리기
import { esc } from './interp.js';

export const ADDONS = [
  { id: 'rest', tab: '교대 휴식', name: '교대 휴식 플래너', src: './addon/rest/index.html' },
  { id: 'flight', tab: '편명 검색', name: '편명 검색기', src: './addon/flight/index.html' },
  { id: 'asr', tab: 'ASR', name: 'ASR 초안', src: './addon/asr/index.html' },
];
// ASR 초안 개수 (초안은 도구가 이 기기에 저장한다)
const drafts = () => { try { return JSON.parse(localStorage.getItem('nf.asr'))?.list?.length || 0; } catch { return 0; } };
const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

// hooks: ofp() → 도구에 넘길 OFP 값(없으면 null), theme() → 화면 모드, onView(보임) → 화면 전환 뒤 처리
export function initAddons(hooks) {
  const root = document.documentElement, box = document.getElementById('addons');
  const nav = box.querySelector('.tl-nav'), info = box.querySelector('.tl-ofp'), home = box.querySelector('.tl-home'), stage = box.querySelector('.tl-stage');
  const seg = document.getElementById('viewSeg');
  const frames = {}; // id → iframe (한 번 열면 닫지 않고 숨겨 두어 입력값·스크롤을 유지)
  let on = false, cur = 'home', keepY = 0, rest = null;

  const post = (id, m) => frames[id]?.contentWindow?.postMessage(m, location.origin);
  const push = id => { post(id, { type: 'nf-theme', theme: hooks.theme() }); post(id, { type: 'nf-ofp', ofp: hooks.ofp() }); };
  function load(id) {
    if (frames[id]) return;
    const a = ADDONS.find(x => x.id === id), f = document.createElement('iframe');
    f.title = a.name; f.src = a.src; f.hidden = true; f.setAttribute('allow', 'clipboard-write');
    frames[id] = f; stage.append(f);
  }
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return;
    const id = Object.keys(frames).find(k => frames[k].contentWindow === e.source);
    if (!id) return;
    if (e.data.type === 'nf-ready') push(id);
    if (id === 'rest' && e.data.type === 'rest-plan') { rest = e.data; if (on && cur === 'home') drawHome(); hooks.onRest?.(); }
  });

  function drawHome() {
    const o = hooks.ofp(), ok = o && rest && rest.key === o.key && rest.rows.length;
    const bars = ok ? rest.rows.map(r => `<span class="tl-row"><span class="tl-who">${esc(r.name)}</span><span class="tl-bar">${r.segs.map(s => `<i class="${s.t === 'r' ? 'r' : 'd'}" style="flex:${+s.m} 1 0"></i>`).join('')}</span></span>`).join('') : '';
    home.innerHTML = `<div class="tl-cards">
      <button type="button" class="tl-card" data-id="rest"><b>교대 휴식 플래너</b><span class="tl-sub">${o ? `${esc(o.route)} · 이륙 ${esc(o.to)}Z · 비행 ${hm(o.ft)}` : '이륙시각과 비행시간을 직접 입력'}</span>${bars}<span class="tl-note">${ok ? esc(rest.note) : '휴식 순서와 시간표, WOCL 표시'}</span></button>
      <button type="button" class="tl-card" data-id="flight"><b>편명 검색기</b><span class="tl-sub">편명 숫자만 넣으면 노선 표시</span><span class="tl-eg">예) 411 <b>ICN → AKL</b></span><span class="tl-note">대한항공 기본, 인천·국내 공항 다른 항공사와 직접 추가한 편명 포함</span></button>
      <button type="button" class="tl-card" data-id="asr"><b>ASR 초안</b><span class="tl-sub">${o ? `${esc(o.flight)} ${esc(o.route)} 값으로 채움` : 'OFP가 없으면 직접 입력'}</span><span class="tl-eg">저장한 초안 <b>${drafts()}</b></span><span class="tl-note">회사 양식 순서로 적고 칸마다 복사</span></button>
    </div>`;
  }
  function draw() {
    root.classList.toggle('addons-on', on); box.hidden = !on;
    for (const b of seg.children) b.setAttribute('aria-pressed', String((b.dataset.view === 'addons') === on));
    if (!on) return;
    nav.innerHTML = [{ id: 'home', tab: '전체' }, ...ADDONS].map(a => `<button type="button" data-id="${a.id}" aria-pressed="${a.id === cur}">${esc(a.tab)}</button>`).join('');
    const o = hooks.ofp();
    info.innerHTML = o ? `열린 OFP <b>${esc(o.flight)} ${esc(o.route)}</b> · 이륙 ${esc(o.to)}Z · 비행 ${hm(o.ft)}` : '열린 OFP 없음';
    home.hidden = cur !== 'home'; stage.hidden = cur === 'home';
    for (const k in frames) frames[k].hidden = k !== cur;
    if (cur === 'home') drawHome();
  }
  function show(id) { // id: 'home' 또는 도구 id
    if (!on) keepY = scrollY;
    on = true; cur = id;
    load(id === 'home' ? 'rest' : id); // 첫 화면의 휴식 미리보기는 플래너가 계산한 값을 받아 그린다
    draw(); if (frames[id]) push(id);
    hooks.onView?.(true);
  }
  function hide() { if (!on) return; on = false; draw(); scrollTo(0, keepY); hooks.onView?.(false); }
  seg.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.view === 'addons') { if (!on) show(cur); } else hide(); };
  const pick = e => { const b = e.target.closest('button[data-id]'); if (b) show(b.dataset.id); };
  nav.onclick = pick; home.onclick = pick;
  return {
    show, hide,
    loadRest() { load('rest'); push('rest'); }, // 화면을 바꾸지 않고 플래너 값만 받는다
    /** 플래너 값: 아직 안 받았으면 null, 이 OFP의 값이 아니면 [] */
    restRows() { const o = hooks.ofp(); return !rest ? null : o && rest.key === o.key ? rest.rows : []; },
    sync() { for (const id in frames) push(id); if (on) draw(); }, // OFP·이륙시간·화면 모드가 바뀌면 부른다
    print() { if (!on || cur === 'home') return false; const w = frames[cur].contentWindow; w.focus(); w.print(); return true; },
  };
}
