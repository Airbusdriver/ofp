// todo-view.js — '할 일' 탭 화면 (todo.js)
import { esc } from './interp.js';
import { KINDS, AHEAD, sortTodo } from './todo.js';

const MIN = 60000, KO = Object.fromEntries(KINDS);
const z = t => new Date(t).toISOString().slice(11, 16).replace(':', '');
const hm = ms => { const m = Math.max(0, Math.round(ms / MIN)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const inMin = ms => { const m = Math.max(0, Math.ceil(ms / MIN)); return m < 60 ? `${m}분 뒤` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''} 뒤`; };
const span = x => `${z(x.t)}${x.t2 != null && x.t2 - x.t >= MIN ? `–${z(x.t2)}` : ''}Z`;

const row = (x, etd, cls = '') => `<li class="td-r${x.done ? ' done' : ''} ${cls}"><button type="button" class="td-ck" data-tdid="${esc(x.id)}" role="checkbox" aria-checked="${x.done}" aria-label="${esc(x.x)} 완료"${x.lock ? ' disabled title="알림 팝업에서 완료했습니다"' : ''}>${x.done ? '✓' : ''}</button>
  <span class="td-t"><b>${span(x)}</b><small>${x.t >= etd ? `이륙 후 ${hm(x.t - etd)}` : '이륙 전'}</small></span><span class="td-k k-${x.k}">${KO[x.k]}</span><span class="td-x"><b>${esc(x.x)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></li>`;

/** T: buildTodo() · m: {etd, tko(입력했는지), fir(경유 FIR 카드 있음), rest: '' | 'load' | 'on' | 'none'} · ui: {all, past, done, hide} */
export function renderTodo(T, now, m, ui) {
  const s = sortTodo(T.items, now, m.etd, T.eta, ui), a = T.sh.ato, late = !m.tko && s.live && now > m.etd;
  const base = a ? `ATO ${a.name} ${z(a.t)}Z (${T.sh.d >= 0 ? '+' : '−'}${Math.round(Math.abs(T.sh.d) / MIN)}분)` : m.tko ? '입력한 이륙시간' : '계획 ETD';
  const clock = !s.live ? '' : now < m.etd ? `이륙 ${hm(m.etd - now)} 전` : now < T.eta ? `이륙 후 ${hm(now - m.etd)} · 도착까지 ${hm(T.eta - now)}` : '도착 예정 시각이 지남';
  let h = `<div class="panel td-h"><div class="td-now"><b>${z(now)}Z</b><span>${clock}</span><span class="chip">기준: ${esc(base)}</span><button type="button" class="mini noprint" data-td="map">지도에서 ATO 보정</button></div>`;
  if (!s.live) h += '<div class="note">지금은 이 비행 시간이 아니어서 전체 목록을 보여줍니다.</div>';
  if (late) h += '<div class="warn">이륙시간을 입력하지 않아 계획 ETD로 계산했습니다. 정보줄의 이륙 칸에 넣으면 모든 시각이 바뀝니다.</div>';
  for (const x of s.now) h += `<div class="td-big on"><small>지금</small><b>${esc(x.x)}</b><span>${span(x)}${x.s ? ` · ${esc(x.s)}` : ''}</span></div>`;
  const same = s.next ? s.list.filter(x => x !== s.next && !x.done && Math.abs(x.t - s.next.t) < MIN) : [];
  if (s.next) h += `<div class="td-big"><small>다음 · ${inMin(s.next.t - now)}</small><b>${esc(s.next.x)}</b><span>${span(s.next)}${s.next.s ? ` · ${esc(s.next.s)}` : ''}</span>${same.length ? `<span class="td-same">같은 시각: ${same.map(x => esc(x.x)).join(', ')}</span>` : ''}</div>`;
  h += '</div>';
  h += `<div class="td-f noprint" role="group" aria-label="보일 종류">${KINDS.filter(([k]) => T.items.some(x => x.k === k)).map(([k, n]) => `<button type="button" data-tdk="${k}" aria-pressed="${!ui.hide.includes(k)}" class="${ui.hide.includes(k) ? '' : 'on'}">${n}</button>`).join('')}</div>`;
  if (s.now.length) h += `<ul class="td-l">${s.now.map(x => row(x, m.etd, 'cur')).join('')}</ul>`;
  h += s.list.length ? `<ul class="td-l">${s.list.map(x => row(x, m.etd, x === s.next ? 'nx' : '')).join('')}</ul>` : `<div class="panel note">${s.live ? '남은 일이 없습니다.' : '보일 항목이 없습니다.'}</div>`;
  if (s.live && (s.more || ui.all)) h += `<button type="button" class="td-m noprint" data-td="all">${ui.all ? `${AHEAD}시간만 보기` : `${AHEAD}시간 뒤 ${s.more}개 더 보기`}</button>`;
  if (s.past.length) h += `<button type="button" class="td-m noprint" data-td="past" aria-expanded="${ui.past}">지난 일 ${s.past.length}개 ${ui.past ? '접기' : '보기'}</button>${ui.past ? `<ul class="td-l old">${s.past.map(x => row(x, m.etd)).join('')}</ul>` : ''}`;
  const rest = { '': '<button type="button" class="mini noprint" data-td="rest">교대 휴식 계획 넣기</button>', load: '휴식 계획을 불러오는 중…', on: '휴식 시각은 교대 휴식 플래너의 값입니다. <button type="button" class="mini noprint" data-td="rest">빼기</button>', none: '교대 휴식 플래너에 이 비행으로 계산한 값이 없습니다. <button type="button" class="mini noprint" data-td="planner">플래너 열기</button>' }[m.rest];
  h += `<div class="td-n note"><p>${rest}</p>${m.fir ? '' : '<p>경유 FIR 카드가 없어 CPDLC 로그온 시각은 나오지 않습니다.</p>'}<p>OFP 값으로 계산한 예상 시각입니다. 이 화면은 소리나 알림을 내지 않습니다. 휴식 시각은 ATO로 옮기지 않습니다.</p></div>`;
  return h;
}
