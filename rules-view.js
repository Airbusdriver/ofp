// rules-view.js — 'AIP/JEPP' 탭 화면: 출발 / 경유 FIR / 도착
import { esc } from './interp.js';
import { allCards } from './rules.js';
import { jeppState, mergeJepp, restJepp, koState } from './jepp.js';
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

/** 두 판이 함께 있을 때: 비행일로 고른 판과 다른 판의 시행 시각 */
function editions(p) {
  if (!(p.a.eds?.length > 1)) return '';
  const at = x => { const f = Date.parse(x.from), kst = new Date(f + 9 * 3600000); return `${day(f)} ${hm(f)}${p.a.cc === 'KR' ? ` (한국 ${kst.getUTCMonth() + 1}/${kst.getUTCDate()} ${hm(+kst).slice(0, 4)})` : ''}`; };
  const i = p.a.eds.findIndex(x => x.on), n = p.a.eds[i + 1];
  return `<div class="rl-ed note">${p.t != null ? '비행일에 맞는 판을 골랐습니다' : '비행일을 읽지 못해 지금 판을 보여줍니다'}. ${n ? `${at(n)}부터 새 판으로 바뀝니다.` : `${at(p.a.eds[i])}부터 시행되는 새 판입니다.`}</div>`;
}
function valid(p) { return validBox(p) + editions(p); }
function validBox(p) {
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
const JST = { diff: ['AIP와 JEPP 다름', 'x'], stale: ['AIP가 바뀜 · 다시 대조 필요', 'x'], jepp: ['JEPP만', 'j'], same: ['AIP와 JEPP 같음', 's'], aip: ['AIP만', 'a'], new: ['JEPP 대조 전', 'a'] };
const RANK = ['diff', 'stale', 'jepp'], rank = x => { const i = RANK.indexOf(x.st); return i < 0 ? 9 : i; };
const jrev = p => [p.d ? `개정 ${p.d}` : '개정일 표기 없음', p.e ? `발효 ${p.e}` : ''].filter(Boolean).join(' · ');
const src = (head, q) => `<div class="rl-s2"><div class="note">${esc(head)}</div>${q ? `<div lang="en" class="rl-src rl-s">${esc(q)}</div>` : ''}</div>`;
function row(x, ed, st) {
  const pg = x.j && st.pages.find(p => p.p === x.j.p), c = JST[x.st], aip = x.r || x.q;
  // 글자보다 원본 표가 나은 항목(순항고도 등)은 카드 자료의 그림을 보여준다. 글자는 그림의 대체 설명이 된다
  const pic = /^[A-Za-z0-9+/=]+$/.test(x.img || '') ? `<div class="rl-im"><img alt="${esc(`${x.k}: ${x.v}`)}" src="data:image/png;base64,${x.img}"></div>` : '';
  return `<div class="rl-r${pic ? ' rl-pic' : ''}"><b>${esc(x.k)}</b><div>${c ? `<span class="rl-lv rl-J${c[1]}">${c[0]}</span> ` : ''}${x.st === 'diff' && x.j ? `<div class="rl-ab"><span>AIP</span><b>${esc(x.v)}</b><span>JEPP</span><b>${esc(x.j.v)}</b></div>${pic}` : pic || `<span>${esc(x.v)}</span>`}${x.n ? `<div class="rl-nt">${esc(x.n)}</div>` : ''}
    <div class="rl-two">${aip ? src(`AIP · ${x.r}${ed && !/^SUP/.test(x.r) ? ` · ${ed}판` : ''}`, x.q) : ''}${x.j ? src(`JEPP · ${pg ? `${pg.l} · ${jrev(pg)}` : `원본 ${x.j.p}쪽`}`, x.j.q) : ''}</div></div></div>`;
}
const rows = (l, ed, st) => l.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([x]) => row(x, ed, st)).join('');
const tally = l => ['diff', 'stale', 'jepp'].map(k => [k, l.filter(x => x.st === k).length]).filter(x => x[1]).map(([k, n]) => `${{ diff: 'JEPP와 다름', stale: '다시 대조', jepp: 'JEPP만' }[k]} ${n}`).join(' · ');

function countryFolds(ui, a, t, st, jd) {
  const c = a?.country; if (!c || c.none) return c ? fold(ui, 'loc', `${c.name} 국지절차 · ICAO와 다른 점`, '자료 없음', `<div class="rl-r">${esc(c.none)}</div>`) : '';
  const old = t != null && c.to && t >= Date.parse(c.to), foot = `<div class="rl-r note">${esc(c.src || '')}${old ? ' · 비행일에는 새 판이 시행 중이므로 다시 확인하세요' : ''}${st ? ` · JEPP 대조 ${esc(jd.cmpAt || jd.made)}` : ''}</div>`;
  const loc = mergeJepp(c.local, st), dif = mergeJepp(c.diff, st); loc.push(...restJepp(st, new Set([...c.local, ...c.diff].map(x => x.k))));
  const sub = (h, l) => [h, tally(l), old ? '판 확인' : ''].filter(Boolean).join(' · ');
  return fold(ui, 'loc', `${c.name} 국지절차`, sub(`${loc.length}건`, loc), rows(loc, a.ed, st) + foot) + fold(ui, 'dif', `${c.name}${josa(c.name)} ICAO와 다른 점`, sub(`운항 관련 ${dif.length}건`, dif), rows(dif, a.ed, st) + foot);
}
const josa = w => (w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '이' : '가'; // 받침이 있으면 '이', 없으면 '가'
const OLD = '<span class="rl-lv rl-Jx">다시 번역 필요</span>';
/** Jeppesen 한글 번역: 주제별 소제목과 항목. shall 등은 의무, should 등은 권고로 원문 낱말과 함께 적는다 */
function koBody(st, k) {
  const chg = [...k.pages, ...k.gone.map(l => `${l}(없어짐)`)];
  const item = x => `<li${x.v !== undefined ? ' class="ko-v"' : ''}><div>${k.items.has(x) ? `${OLD} ` : ''}${x.lv ? `<span class="rl-lv rl-${x.lv}">${LV[x.lv]} · <span lang="en">${esc(x.w)}</span></span> ` : ''}${esc(x.t)}</div>${x.v !== undefined ? ` <b>${esc(x.v)}</b>` : ''}${x.s?.length ? `<ul>${x.s.map(y => `<li>${esc(y)}</li>`).join('')}</ul>` : ''}</li>`;
  return `<div class="rl-r note">한글은 Claude가 ${esc(st.ko.at)}에 번역했습니다. 뜻이 다르면 아래 쪽 그림의 원문이 기준입니다.</div>`
    + (chg.length ? `<div class="rl-r rl-late" role="alert">원문이 바뀌어 다시 번역이 필요합니다: ${chg.map(esc).join(', ')}. ${k.items.size ? `표시한 ${k.items.size}개 항목은 이전 원문의 번역입니다. ` : ''}새로 생긴 내용은 번역에 없을 수 있으니 쪽 그림을 확인하세요.</div>` : '')
    + `<div class="ko">${st.ko.secs.map(s => `<section><h4>${esc(s.h)} <span class="note">${[...new Set(s.i.flatMap(x => x.src.map(y => y[0])))].map(esc).join(' · ')}</span></h4><ul>${s.i.map(item).join('')}</ul></section>`).join('')}</div><h4 class="ko-en">쪽 그림</h4>`;
}
/** 그 나라 Jeppesen 원문 전체. 쪽마다 개정일을 적고, 저장된 쪽 그림이 있으면 펼칠 때 불러온다 */
function jeppFold(ui, st, jd, t) {
  if (!st || !st.pages.length) return '';
  const late = t != null && t > Date.parse(jd.made) + 28 * 86400000, k = koState(st), old = !!k && (k.pages.size > 0 || k.gone.length > 0);
  const body = `<div class="rl-r note">${esc(jd.src || '')} · ${esc(jd.made)} 자료 · 매뉴얼 전체 개정 번호는 없고 쪽마다 개정일이 다릅니다. ${k ? '' : '<b>이 나라의 한글 번역은 아직 없습니다.</b> 쪽을 펼치면 원본 그림이 나옵니다.'}${st.cmp.length ? '' : ' 이 나라는 아직 AIP와 대조하지 않았습니다.'}</div>`
    + (late ? '<div class="rl-r rl-late">비행일이 이 자료를 받은 날에서 28일 넘게 지났습니다. 그 사이 개정됐을 수 있습니다.</div>' : '')
    + (k ? koBody(st, k) : '')
    + st.pages.map(p => { const id = `jp${p.p}`, o = ui.fold.has(id); return `<div class="rl-jp"><button type="button" class="rl-h" data-rlf="${id}" aria-expanded="${o}"><b>${esc(p.l)}</b><span class="note">${esc(jrev(p))} · 원본 ${p.p}쪽</span>${k?.pages.has(p.l) ? OLD : ''}<span class="rl-more">${o ? '접기' : '펼치기'}</span></button><div class="rl-fb"${o ? '' : ' hidden'}><div class="rl-im" data-jimg="${p.p}"></div>${p.t ? `<div lang="en" class="rl-src rl-raw" hidden data-alt>${esc(p.t)}</div>` : '<div class="rl-r note">이 쪽은 PDF에서 글자를 읽을 수 없어 그림으로만 보여줍니다.</div>'}</div></div>`; }).join('');
  return fold(ui, 'jepp', `Jeppesen ${k ? '한글 번역' : '원문'} · ${st.name}`, [k ? `${st.ko.secs.length}개 주제` : '', `${k ? '원문 ' : ''}${st.pages.length}쪽`, old ? '다시 번역 필요' : '', late ? '개정 확인' : ''].filter(Boolean).join(' · '), body);
}

function rawBody(a, ui) {
  const p = a.text.split(new RegExp(`^(?=${a.icao} AD 2\\.2[0-2]\\b)`, 'm')).filter(x => x.trim()), nm = { 20: '지상이동 · 공항 규정', 21: '소음 절차', 22: '비행절차' };
  return `<div class="rl-warn"><b>카드 정리 전</b><span>이 공항은 아직 카드로 정리하지 않았습니다. AIP 원문을 그대로 보여줍니다.</span></div>` + p.map(x => { const n = /AD 2\.(2\d)/.exec(x)?.[1] || ''; return fold(ui, `raw${n}`, `AD 2.${n} ${nm[n] || ''}`, `${x.trim().split('\n').length}줄`, `<div lang="en" class="rl-src rl-raw">${esc(x.trim())}</div>`); }).join('');
}

/** d: rulesStore.data · pair: rulesPair() · ui: rulesUi() · nameOf: ICAO → 공항 이름 · jd: jeppStore.data · er: {l: enrouteList(), etd} */
export function renderRules(d, pair, ui, bar, nameOf = () => '', jd = null, er = { l: [] }) {
  const isEr = ui.ap === 'fir';
  const top = `<div class="rl-top"><div id="rlBar">${bar}</div><span class="note">${isEr ? '' : '카드를 누르면 AIP 원문이 열립니다. '}회사 기준이 더 엄격하면 회사 기준을 따릅니다. NOTAM 변경은 NOTAM 탭에서 확인하세요.</span></div>`;
  if (!d && !jd) return top + '<div class="panel"><p style="margin-top:0">받은 카드가 없습니다. 설정에 읽기 전용 키를 넣거나, 카드 파일(aip-cards-bundle.json)을 불러오세요. 한 번 받으면 오프라인에서도 보입니다.</p><button type="button" class="rl-import primary noprint">카드 파일 불러오기</button></div>';
  const p = pair.find(x => x.k === ui.ap) || pair[0]; if (!p) return top + '<div class="warn">출발·도착 공항을 읽지 못했습니다.</div>';
  let h = `<div class="rl-ap" role="group" aria-label="출발 · 경유 FIR · 도착">${(() => { const bs = pair.map(x => `<button type="button" data-rla="${x.k}" aria-pressed="${!isEr && x === p}" class="${!isEr && x === p ? 'on' : ''}"><span>${x.role}${x.a && x.v !== 'ok' ? ' · 판 확인' : ''}</span><b>${esc(x.icao)} ${esc(x.a?.name || nameOf(x.icao))}</b></button>`); bs.splice(1, 0, `<button type="button" data-rla="fir" aria-pressed="${isEr}" class="${isEr ? 'on' : ''}"><span>경유 FIR</span><b>${er.l.length ? `${er.l.length}곳` : '읽지 못함'}</b></button>`); return bs.join(''); })()}</div>${top}`;
  if (isEr) return h + renderEnroute(d?.fir, er.l, ui.fir, er.etd);
  const a = p.a;
  const st = jeppState(jd, p.icao), folds = () => countryFolds(ui, a, p.t, st, jd) + jeppFold(ui, st, jd, p.t);
  if (!a) return h + `<div class="rl-warn"><b>자료 없음</b><span>${esc(p.icao)}의 AIP 자료가 아직 없습니다. 공항 차트와 회사 자료로 확인하세요.</span></div>` + folds();
  h += valid(p);
  if (a.kind === 'raw') return h + rawBody(a, ui) + folds();
  if (a.unread) h += '<div class="rl-warn"><b>처음 정리한 카드</b><span>원문과 글자는 대조했지만 요약 내용은 아직 확인받지 않았습니다. 중요한 값은 원문을 함께 보세요.</span></div>';
  const cs = allCards(a[p.k]);
  h += `<div class="rl-fl noprint" role="group" aria-label="카드 골라 보기">${FILT.map(([k, l, f]) => `<button type="button" data-rlk="${k}" aria-pressed="${ui.f === k}" class="${ui.f === k ? 'on' : ''}">${l} ${cs.filter(f).length}</button>`).join('')}</div>`;
  const f = (FILT.find(x => x[0] === ui.f) || FILT[0])[2]; let no = 0;
  a[p.k].forEach((ph, i) => { no++; const l = ph.cards.map((c, j) => [c, `${a.icao}|${p.k}|${i}|${j}`]).filter(([c]) => f(c)); if (l.length) h += `<h3 class="rl-p"><span>${no}</span>${esc(ph.name)}</h3><div class="rl-g">${l.map(([c, id]) => card(c, id, ui, a)).join('')}</div>`; });
  return h + `<div class="rl-g rl-cn">${folds()}</div>`;
}

export function bindRules(el, ui, hooks) {
  const pics = () => { for (const x of el.querySelectorAll('[data-jimg]')) { // 펼친 쪽의 그림만 읽는다
    if (x.closest('[hidden]') || x.dataset.on) continue; x.dataset.on = 1;
    const alt = () => { const y = x.parentElement.querySelector('[data-alt]'); if (y) y.hidden = false; }; // 번역이 있으면 글자는 숨긴다. 그림이 없을 때만 보여준다
    hooks.img(x.dataset.jimg).then(b => { if (!b || !/^[A-Za-z0-9+/=]+$/.test(b)) alt(); else x.innerHTML = `<img alt="원본 ${x.dataset.jimg}쪽" src="data:image/${b.startsWith('UklG') ? 'webp' : 'png'};base64,${b}">`; }).catch(e => { x.textContent = '쪽 그림을 읽지 못했습니다.'; alt(); console.warn('쪽 그림 읽기 실패', e); });
  } };
  pics();
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const s = b.dataset;
    if (s.rla) { ui.ap = s.rla; ui.fold.clear(); hooks.rerender(); } else if (s.rle) { ui.fir = s.rle; hooks.rerender(); } else if (s.rlk) { ui.f = s.rlk; hooks.rerender(); }
    else if (s.rlc || s.rlf) { // 다시 그리지 않고 그 카드만 여닫는다 (스크롤 위치 유지)
      const set = s.rlc ? ui.open : ui.fold, id = s.rlc || s.rlf, o = !set.has(id); if (o) set.add(id); else set.delete(id);
      b.setAttribute('aria-expanded', o); b.nextElementSibling.hidden = !o; b.parentElement.classList.toggle('on', o); b.querySelector('.rl-more').textContent = s.rlc ? `원문 ${o ? '닫기' : '보기'}` : o ? '접기' : '펼치기'; pics();
    } else if (s.rl === 'get') hooks.sync(); else if (s.rl === 'set') hooks.settings(); else if (b.classList.contains('rl-import')) hooks.file();
  };
}
