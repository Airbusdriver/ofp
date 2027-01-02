// airmap-view.js — "공항 지도" 탭 화면. 공항 배치(airports/<ICAO>.js) 위에 NOTAM 폐쇄·제한을 칠한다 (데이터는 airmap.js)
// - 외부 요청 없음: 지도 파일은 서비스워커 캐시에서 읽는다
// - 터치 규칙은 map-view.js(v1.21.2)와 같다: 다시 그리는 층은 pointer-events:none, 첫 손가락에서 기록 초기화
import { esc } from './interp.js';
import { prepAirport, buildAirMap } from './airmap.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const ROLE = { DEP: '출발', DEST: '도착', ALTN: '교체', REFILE: 'REFILE' };
const ST = { relevant: ['rel', '관련'], review: ['rev', '검토'], excluded: ['exc', '제외'] };
let IDS = null; const DATA = new Map();
async function load(icao) {
  if (DATA.has(icao)) return DATA.get(icao);
  if (!IDS) { try { IDS = (await import('./airports/manifest.js')).default || []; } catch { IDS = []; } }
  let A = null;
  if (IDS.includes(icao)) { try { A = prepAirport((await import(`./airports/${icao}.js`)).default); } catch (e) { console.warn('공항 지도 파일을 읽지 못했습니다:', icao, e); return null; } }
  DATA.set(icao, A); return A;
}
export function renderAirMap(list, st) {
  if (!list.length) return '<div class="warn">공항을 읽지 못했습니다.</div>';
  return `<div class="am-wrap"><div class="mp-bar" id="amAps">${list.map(a => `<button type="button" class="mp-chip${a.icao === st.icao ? ' on' : ''}" data-a="${esc(a.icao)}">${ROLE[a.role]} <b>${esc(a.icao)}</b></button>`).join('')}<span class="mp-sp"></span><button type="button" class="mp-chip${st.exc ? ' on' : ''}" id="amExc">시간대 밖 NOTAM</button></div><div id="amBody"></div></div>`;
}
// st: {icao, exc, sel, v:{ICAO:{k,tx,ty}}}. hooks: {rerender(), detail(key)→html, when(icao)→글}
export async function bindAirMap(root, R, st, hooks) {
  root.querySelector('#amAps').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'amExc') st.exc = !st.exc; else { st.icao = b.dataset.a; st.sel = null; } hooks.rerender(); };
  const icao = st.icao, body = root.querySelector('#amBody'), A = await load(icao);
  if (!body.isConnected) return;
  const M = buildAirMap(R, icao, A), vis = x => st.exc || x.status !== 'excluded';
  const by = new Map(); for (const d of M.draw.filter(vis)) { if (!by.has(d.key)) by.set(d.key, []); by.get(d.key).push(d); }
  const row = (key, id, status, txt, cls = '') => `<button type="button" class="am-row ${cls}" data-key="${esc(key)}"><span class="pill p-${status}">${ST[status][1]}</span><b>${esc(id)}</b><span class="am-tx">${txt}</span></button>`;
  const drawn = [...by].map(([k, ds]) => row(k, ds[0].id, ds[0].status, ds.map(d => `<span class="am-tag ${d.level}${d.partial ? ' pt' : ''}">${esc(d.name)} ${d.level === 'closed' ? '폐쇄' : '제한'}</span>${d.note ? ` <span class="note">${esc(d.note)}</span>` : ''}`).join(' '))).join('');
  const miss = M.missed.filter(vis), hard = miss.filter(m => !m.weak), weak = miss.filter(m => m.weak);
  const hidden = new Set([...M.draw, ...M.missed].filter(x => x.status === 'excluded').map(x => x.key)).size;
  const mrow = m => row(m.key, m.id, m.status, `<span class="note">${esc(m.why)}</span>`);
  body.innerHTML = `${A ? '' : `<div class="warn">${esc(icao)} 공항 지도 데이터가 없습니다. NOTAM에서 읽은 내용만 아래에 보여줍니다.</div>`}
    ${hard.length ? `<div class="warn am-missw">지도에 표시하지 못한 NOTAM ${new Set(hard.map(m => m.key)).size}건이 있습니다. 색이 없는 곳도 정상이라는 뜻이 아닙니다.</div>` : ''}
    <div class="note">${esc(hooks.when(icao))} 기준${!st.exc && hidden ? ` · 시간대 밖 ${hidden}건 숨김` : ''}</div>
    ${A ? `<div class="mp-box am-box" id="amBox"><div class="mp-ctl"><button type="button" data-z="1.8" aria-label="확대">＋</button><button type="button" data-z="0.5556" aria-label="축소">－</button><button type="button" data-z="0" aria-label="공항 전체 보기">⌖</button></div><div class="mp-info" id="amInfo"></div></div>
    <div class="mp-leg"><span><i class="lg am-l1"></i>폐쇄</span><span><i class="lg am-l2"></i>제한(기종·용도)</span><span><i class="lg am-l3"></i>점선 = 일부 구간, 범위는 원문 확인</span><span><i class="lg am-l4"></i>시간대 밖</span></div>` : ''}
    <div id="amDetail" class="panel mp-detail"></div>
    ${drawn ? `<h4 class="am-h">지도에 표시한 NOTAM</h4>${drawn}` : ''}
    ${hard.length ? `<h4 class="am-h">표시하지 못한 NOTAM — 원문 확인</h4>${hard.map(mrow).join('')}` : ''}
    ${weak.length ? `<details class="am-weak"><summary>폐쇄·제한 문구가 없는 활주로·유도로·주기장 NOTAM ${weak.length}건</summary>${weak.map(mrow).join('')}</details>` : ''}
    <p class="note">브리핑 참고용이며 택시 항법에 쓰지 마세요. 실제 택시는 Jeppesen 차트·AMM과 원문 NOTAM을 기준으로 합니다.${A ? ` 지도: ${esc(A.credit)}, ${esc(A.date || '날짜 모름')} 데이터${A.fix ? `(일부 유도로·주기장은 차트와 대조해 보정, ${esc(A.fix)})` : ''}. 공식 항공 데이터가 아니어서 신설·변경된 유도로가 다를 수 있습니다.` : ''}</p>`;
  const det = body.querySelector('#amDetail');
  let paintSel = () => {};
  const select = (key, scroll) => { st.sel = st.sel === key ? null : key; show(); paintSel(); if (scroll && st.sel) det.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const show = () => { det.innerHTML = st.sel ? hooks.detail(st.sel) : '<div class="note">색칠한 곳이나 아래 목록을 누르면 해석과 원문이 여기에 열립니다.</div>'; body.querySelectorAll('.am-row').forEach(b => b.classList.toggle('on', b.dataset.key === st.sel)); };
  body.addEventListener('click', e => { const vb = e.target.closest('.mp-vw button'); if (vb) { hooks.setView(vb.dataset.v); show(); return; } const b = e.target.closest('.am-row'); if (b) select(b.dataset.key, true); });
  show();
  if (!A) return;

  /* ---------- 지도 ---------- */
  const box = body.querySelector('#amBox'), info = body.querySelector('#amInfo');
  const size = () => [Math.max(280, box.clientWidth), Math.max(320, Math.min(Math.round(innerHeight * 0.62), 720))];
  let [W, H] = size(); box.style.height = H + 'px';
  const svg = S('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'mp-svg', role: 'img', 'aria-label': `${icao} 공항 지도` });
  const vp = S('g'), gBase = S('g'), gHit = S('g'), gLbl = S('g'); gBase.style.pointerEvents = gLbl.style.pointerEvents = 'none';
  const bg = S('rect', { width: W, height: H, class: 'am-bg' });
  vp.append(gBase, gHit); svg.append(bg, vp, gLbl); box.insertBefore(svg, box.firstChild);
  const dOf = (p, z) => 'M' + p.map(q => `${q[0].toFixed(1)} ${(-q[1]).toFixed(1)}`).join('L') + (z ? 'Z' : '');
  gBase.append(S('path', { d: A.apron.map(p => dOf(p, 1)).join(''), class: 'am-apron' }), S('path', { d: A.twy.map(t => dOf(t.p)).join(''), class: 'am-twy' }), S('path', { d: A.rwy.map(t => dOf(t.p)).join(''), class: 'am-rwy' }), S('path', { d: A.bld.map(p => dOf(p, 1)).join(''), class: 'am-bld' }));
  const order = { excluded: 0, review: 1, relevant: 2 }, els = [], dots = [];
  for (const d of M.draw.filter(vis).sort((a, b) => order[a.status] - order[b.status] || (a.level === 'closed') - (b.level === 'closed'))) {
    const g = S('g', { 'data-key': d.key }), c = `${d.level}${d.partial ? ' pt' : ''}${d.status === 'excluded' ? ' off' : ''}`;
    if (d.pts) for (const p of d.pts) { const o = S('circle', { cx: p[0], cy: -p[1], class: `am-st ${c}` }), h = S('circle', { cx: p[0], cy: -p[1], class: 'mp-hit' }); dots.push([o, 6], [h, 13]); g.append(o, h); }
    else { const dd = d.lines.map(l => dOf(l)).join(''); g.append(S('path', { d: dd, class: `am-ln ${d.kind} ${c}` }), S('path', { d: dd, class: 'mp-hit ln' })); }
    gHit.append(g); els.push(g);
  }
  const bb = (() => { const ps = (A.rwy.length ? A.rwy : A.twy).flatMap(r => r.p).concat(M.draw.filter(vis).flatMap(d => d.pts || d.lines.flat())); const xs = ps.map(p => p[0]), ys = ps.map(p => -p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; })();
  const v = st.v[icao] || (st.v[icao] = { k: null, tx: 0, ty: 0 });
  const fitK = () => Math.min((W - 50) / Math.max(200, bb[2] - bb[0]), (H - 50) / Math.max(200, bb[3] - bb[1]));
  const fit = () => { v.k = fitK(); v.tx = W / 2 - (bb[0] + bb[2]) / 2 * v.k; v.ty = H / 2 - (bb[1] + bb[3]) / 2 * v.k; };
  if (v.k == null) fit();
  // 이름표: 유도로는 이름마다 가장 긴 선들 가운데에. 색칠된 이름을 먼저 놓고, 겹치면 생략한다
  const hot = new Map(); for (const d of M.draw.filter(vis)) if (d.kind === 'twy' && hot.get(d.ref) !== 'closed') hot.set(d.ref, d.level);
  const len = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  const midP = p => { let h = len(p) / 2; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (h <= l && l) return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * h / l, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * h / l]; h -= l; } return p[0]; };
  const lbs = [...A.twy.filter(t => t.ref).map(t => ({ t: t.ref, p: midP(t.p), l: len(t.p), c: hot.has(t.ref) ? `hot ${hot.get(t.ref)}` : '', pr: hot.has(t.ref) ? 1e6 : 0 })), ...A.rwy.filter(r => r.ref).map(r => ({ t: r.ref, p: midP(r.p), l: 1e5, c: 'rw', pr: 2e6 }))].sort((a, b) => b.pr - a.pr || b.l - a.l);
  const stands = A.stand.map(s => ({ t: s.ref, p: [s.x, s.y], c: 'sd' }));
  let pend = false; const sched = () => { if (!pend) { pend = true; requestAnimationFrame(() => { pend = false; draw(); }); } };
  function draw() {
    const k = v.k; vp.setAttribute('transform', `translate(${v.tx} ${v.ty}) scale(${k})`); svg.style.setProperty('--ik', 1 / k);
    svg.style.setProperty('--rw', Math.max(5 / k, 50) + 'px'); svg.style.setProperty('--tw', Math.max(1.6 / k, 22) + 'px');
    for (const [e, r] of dots) e.setAttribute('r', r / k);
    gLbl.textContent = ''; const taken = [];
    for (const L of k > 0.35 ? [...lbs, ...stands] : lbs) {
      const x = L.p[0] * k + v.tx, y = -L.p[1] * k + v.ty; if (x < 0 || x > W || y < 0 || y > H) continue;
      const w = L.t.length * 7.4 + 6, b = [x - w / 2, y - 8, x + w / 2, y + 8]; if (taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue;
      taken.push(b); const t = S('text', { x, y: y + 4, class: `am-lb ${L.c}` }); t.textContent = L.t; gLbl.append(t);
    }
    const m = [50, 100, 200, 500, 1000, 2000].filter(q => q * k <= 130).pop() || 50; info.textContent = `${icao} · 북쪽이 위 · ${m} m = ${Math.round(m * k)}px`;
  }
  paintSel = () => els.forEach(g => g.classList.toggle('sel', g.dataset.key === st.sel));
  const kc = k => Math.max(fitK() * 0.5, Math.min(6, k));
  const zoom = (x, y, f) => { const n = kc(v.k * f), r = n / v.k; v.tx = x - (x - v.tx) * r; v.ty = y - (y - v.ty) * r; v.k = n; sched(); };
  box.querySelector('.mp-ctl').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (+b.dataset.z) zoom(W / 2, H / 2, +b.dataset.z); else { fit(); sched(); } };
  const loc = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  svg.addEventListener('wheel', e => { e.preventDefault(); zoom(...loc(e), Math.exp(-e.deltaY * 0.0018)); }, { passive: false });
  const ptrs = new Map(); let g0 = null, moved = false, tap = null;
  const start = () => { const a = [...ptrs.values()]; g0 = a.length === 1 ? { ...v, p: a[0] } : a.length === 2 ? { ...v, d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1, p: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] } : null; };
  svg.addEventListener('pointerdown', e => { if (e.isPrimary) { ptrs.clear(); moved = false; } ptrs.set(e.pointerId, loc(e)); if (ptrs.size > 1) moved = true; start(); });
  const mv = e => { if (!ptrs.has(e.pointerId) || !g0) return; ptrs.set(e.pointerId, loc(e)); const a = [...ptrs.values()];
    if (a.length === 1) { const dx = a[0][0] - g0.p[0], dy = a[0][1] - g0.p[1]; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; v.tx = g0.tx + dx; v.ty = g0.ty + dy; }
    else if (g0.d) { const n = kc(g0.k * Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) / g0.d), r = n / g0.k; v.k = n; v.tx = (a[0][0] + a[1][0]) / 2 - (g0.p[0] - g0.tx) * r; v.ty = (a[0][1] + a[1][1]) / 2 - (g0.p[1] - g0.ty) * r; } sched(); };
  const up = e => { if (ptrs.delete(e.pointerId)) start(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  svg.addEventListener('click', e => { if (moved) { moved = false; return; } const [x, y] = loc(e), now = Date.now();
    if (tap && now - tap.t < 320 && Math.hypot(x - tap.x, y - tap.y) < 24) { tap = null; zoom(x, y, 2.2); return; } tap = { t: now, x, y };
    const g = e.target.closest('[data-key]'); if (g) select(g.dataset.key, true); });
  const ro = new ResizeObserver(() => { const [w, h] = size(); if (w === W && h === H) return; v.tx += (w - W) / 2; v.ty += (h - H) / 2; W = w; H = h; box.style.height = H + 'px'; for (const [k, q] of [['width', W], ['height', H]]) { svg.setAttribute(k, q); bg.setAttribute(k, q); } svg.setAttribute('viewBox', `0 0 ${W} ${H}`); sched(); });
  ro.observe(box);
  const bye = new MutationObserver(() => { if (svg.isConnected) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); ro.disconnect(); bye.disconnect(); });
  bye.observe(document.body, { childList: true, subtree: true });
  paintSel(); draw();
}
