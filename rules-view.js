// rules-view.js — 'AIP/JEPP' 탭 화면: 출발 / 경유 FIR / 도착
import { esc } from './interp.js';
import { allCards } from './rules.js';
import { renderEnroute } from './enroute-view.js';

const LV = { M: '의무', R: '권고' };
const day = s => { const d = new Date(typeof s === 'number' ? s : Date.parse(s)); return `${String(d.getUTCDate()).padStart(2, '0')} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const hm = s => { const d = new Date(typeof s === 'number' ? s : Date.parse(s)); return `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}Z`; };
const FILT = [['all', '전체', () => true], ['must', '의무만', c => c.lv === 'M'], ['noise', '소음만', c => c.n]];

/** 한 번 연 탭의 보기 상태. 새 OFP를 열면 새로 만든다 */
export const rulesUi = () => ({ ap: 'dep', fir: '', f: 'all', open: new Set(), fold: new Set() });

export function rulesBar(s, now = Date.now()) {
  if (!s.key) return '<span class="note">설정에 읽기 전용 키를 넣으면 새 카드를 자동으로 받습니다.</span> <button type="button" class="mini noprint" data-rl="set">키 입력</button>';
  const m = s.at ? Math.max(0, Math.floor((now - s.at) / 60000)) : null, ago = m == null ? '' : m < 1 ? '방금 확인' : m < 60 ? `${m}분 전 확인` : m < 1440 ? `${Math.floor(m / 60)}시간 전 확인` : `${Math.floor(m / 1440)}일 전 확인`;
  return `<span class="note">${s.st === 'load' ? '받는 중…' : [s.err, ago].filter(Boolean).map(esc).join(' · ')}</span> <button type="button" class="mini noprint" data-rl="get"${s.st === 'load' ? ' disabled' : ''}>새로 받기</button>`;
}

function valid(p) {
  const a = p.a, r = `${day(a.from)} – ${day(Date.parse(a.to) - 60000)}`, t = p.t != null ? `${p.role} ${day(p.t)} ${hm(p.t)}` : '';
  if (p.v === 'ok') return `<div class="rl-ok"><b>유효한 AIP</b> <span>${r}</span></div>`;
  if (p.v === 'edge') return `<div class="rl-warn" role="alert"><b>AIP 판이 바뀌는 날입니다</b><span>이 자료는 ${r} 판입니다. ${esc(t)}에 새 판이 시행 중인지 확인하세요.</span></div>`;
  if (p.v === 'unknown') return `<div class="rl-warn" role="alert"><b>비행일을 읽지 못했습니다</b><span>이 자료의 유효기간은 ${r}입니다. 비행일이 그 안인지 확인하세요.</span></div>`;
  return `<div class="rl-bad" role="alert"><b>비행일에 유효하지 않은 AIP입니다</b><span>이 자료의 유효기간은 ${r}인데 ${esc(t)}입니다. 새 자료를 받을 때까지 아래 내용은 참고만 하세요.</span></div>`;
}

function card(c, id, ui, a) {
  const o = ui.open.has(id);
  return `<div class="rl-c${o ? ' on' : ''}"><button type="button" class="rl-b" data-rlc="${esc(id)}" aria-expanded="${o}">
    <span class="rl-t"><span class="rl-lv rl-${c.lv}">${LV[c.lv] || esc(c.lv)}</span>${c.n ? '<span class="rl-lv rl-n">소음</span>' : ''}${c.chg ? '<span class="rl-lv rl-chg">바뀜 · 확인 전</span>' : ''}<span>${esc(c.t)}</span></span>
    <span class="rl-big">${esc(c.b)}</span>${c.d ? `<span class="rl-d">${esc(c.d)}</span>` : ''}${c.chg?.prev ? `<span class="rl-prev">이전: ${esc(c.chg.prev)}</span>` : ''}
    <span class="rl-f"><span>${esc(c.r)}</span><span class="rl-more">원문 ${o ? '닫기' : '보기'}</span></span></button>
    <div class="rl-q"${o ? '' : ' hidden'}><div class="note">AIP 원문 · ${esc(a.icao)} ${esc(c.r)} · ${esc(a.ed || '')}판</div><div lang="en" class="rl-src">${esc(c.q)}</div></div></div>`;
}

const fold = (ui, id, name, sub, body) => { const o = ui.fold.has(id); return `<div class="rl-c"><button type="button" class="rl-h" data-rlf="${id}" aria-expanded="${o}"><b>${esc(name)}</b><span class="note">${esc(sub)}</span><span class="rl-more">${o ? '접기' : '펼치기'}</span></button><div class="rl-fb"${o ? '' : ' hidden'}>${body}</div></div>`; };
const rows = l => l.map(x => `<div class="rl-r"><b>${esc(x.k)}</b><div>${esc(x.v)}<div class="note">${esc(x.r)}</div>${x.q ? `<div lang="en" class="rl-src rl-s">${esc(x.q)}</div>` : ''}</div></div>`).join('');

function countryFolds(ui, a, t) {
  const c = a.country; if (!c) return '';
  if (c.none) return fold(ui, 'loc', `${c.name} 국지절차 · ICAO와 다른 점`, '자료 없음', `<div class="rl-r">${esc(c.none)}</div>`);
  const old = t != null && c.to && t >= Date.parse(c.to), src = `<div class="rl-r note">${esc(c.src || '')}${old ? ' · 비행일에는 새 판이 시행 중이므로 다시 확인하세요' : ''}</div>`;
  return fold(ui, 'loc', `${c.name} 국지절차`, `${c.local.length}건${old ? ' · 판 확인' : ''}`, rows(c.local) + src) + fold(ui, 'dif', `${c.name}이 ICAO와 다른 점`, `운항 관련 ${c.diff.length}건${old ? ' · 판 확인' : ''}`, rows(c.diff) + src);
}

function rawBody(a, ui) {
  const p = a.text.split(new RegExp(`^(?=${a.icao} AD 2\\.2[0-2]\\b)`, 'm')).filter(x => x.trim()), nm = { 20: '지상이동 · 공항 규정', 21: '소음 절차', 22: '비행절차' };
  return `<div class="rl-warn"><b>카드 정리 전</b><span>이 공항은 아직 카드로 정리하지 않았습니다. AIP 원문을 그대로 보여줍니다.</span></div>` + p.map(x => { const n = /AD 2\.(2\d)/.exec(x)?.[1] || ''; return fold(ui, `raw${n}`, `AD 2.${n} ${nm[n] || ''}`, `${x.trim().split('\n').length}줄`, `<div lang="en" class="rl-src rl-raw">${esc(x.trim())}</div>`); }).join('');
}

/** d: rulesStore.data · pair: rulesPair() · ui: rulesUi() · nameOf: ICAO → 공항 이름 · er: {l: enrouteList(), etd} */
export function renderRules(d, pair, ui, bar, nameOf = () => '', er = { l: [] }) {
  const isEr = ui.ap === 'fir';
  const top = `<div class="rl-top"><div id="rlBar">${bar}</div><span class="note">${isEr ? '' : '카드를 누르면 AIP 원문이 열립니다. '}회사 기준이 더 엄격하면 회사 기준을 따릅니다. NOTAM 변경은 NOTAM 탭에서 확인하세요.</span></div>`;
  if (!d) return top + '<div class="panel"><p style="margin-top:0">받은 카드가 없습니다. 설정에 읽기 전용 키를 넣거나, 카드 파일(aip-cards-bundle.json)을 불러오세요. 한 번 받으면 오프라인에서도 보입니다.</p><button type="button" class="rl-import primary noprint">카드 파일 불러오기</button></div>';
  const p = pair.find(x => x.k === ui.ap) || pair[0]; if (!p) return top + '<div class="warn">출발·도착 공항을 읽지 못했습니다.</div>';
  let h = `<div class="rl-ap" role="group" aria-label="출발 · 경유 FIR · 도착">${(() => { const bs = pair.map(x => `<button type="button" data-rla="${x.k}" aria-pressed="${!isEr && x === p}" class="${!isEr && x === p ? 'on' : ''}"><span>${x.role}${x.a && x.v !== 'ok' ? ' · 판 확인' : ''}</span><b>${esc(x.icao)} ${esc(x.a?.name || nameOf(x.icao))}</b></button>`); bs.splice(1, 0, `<button type="button" data-rla="fir" aria-pressed="${isEr}" class="${isEr ? 'on' : ''}"><span>경유 FIR</span><b>${er.l.length ? `${er.l.length}곳` : '읽지 못함'}</b></button>`); return bs.join(''); })()}</div>${top}`;
  if (isEr) return h + renderEnroute(d.fir, er.l, ui.fir, er.etd);
  const a = p.a;
  if (!a) return h + `<div class="rl-warn"><b>자료 없음</b><span>${esc(p.icao)}의 AIP 자료가 아직 없습니다. 공항 차트와 회사 자료로 확인하세요.</span></div>`;
  h += valid(p);
  if (a.kind === 'raw') return h + rawBody(a, ui) + countryFolds(ui, a, p.t);
  if (a.unread) h += '<div class="rl-warn"><b>처음 정리한 카드</b><span>원문과 글자는 대조했지만 요약 내용은 아직 확인받지 않았습니다. 중요한 값은 원문을 함께 보세요.</span></div>';
  const cs = allCards(a[p.k]);
  h += `<div class="rl-fl noprint" role="group" aria-label="카드 골라 보기">${FILT.map(([k, l, f]) => `<button type="button" data-rlk="${k}" aria-pressed="${ui.f === k}" class="${ui.f === k ? 'on' : ''}">${l} ${cs.filter(f).length}</button>`).join('')}</div>`;
  const f = (FILT.find(x => x[0] === ui.f) || FILT[0])[2]; let no = 0;
  a[p.k].forEach((ph, i) => { no++; const l = ph.cards.map((c, j) => [c, `${a.icao}|${p.k}|${i}|${j}`]).filter(([c]) => f(c)); if (l.length) h += `<h3 class="rl-p"><span>${no}</span>${esc(ph.name)}</h3><div class="rl-g">${l.map(([c, id]) => card(c, id, ui, a)).join('')}</div>`; });
  return h + `<div class="rl-g rl-cn">${countryFolds(ui, a, p.t)}</div>`;
}

export function bindRules(el, ui, hooks) {
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const s = b.dataset;
    if (s.rla) { ui.ap = s.rla; ui.fold.clear(); hooks.rerender(); } else if (s.rle) { ui.fir = s.rle; hooks.rerender(); } else if (s.rlk) { ui.f = s.rlk; hooks.rerender(); }
    else if (s.rlc || s.rlf) { // 다시 그리지 않고 그 카드만 여닫는다 (스크롤 위치 유지)
      const set = s.rlc ? ui.open : ui.fold, id = s.rlc || s.rlf, o = !set.has(id); if (o) set.add(id); else set.delete(id);
      b.setAttribute('aria-expanded', o); b.nextElementSibling.hidden = !o; b.parentElement.classList.toggle('on', o); b.querySelector('.rl-more').textContent = s.rlc ? `원문 ${o ? '닫기' : '보기'}` : o ? '접기' : '펼치기';
    } else if (s.rl === 'get') hooks.sync(); else if (s.rl === 'set') hooks.settings(); else if (b.classList.contains('rl-import')) hooks.file();
  };
}
