// enroute-view.js — '경유 FIR' 화면 (enroute.js)
import { esc } from './interp.js';
import { manualAge } from './enroute.js';

const LV = { M: '의무', R: '권고', I: '참고' };
const hm = t => { const d = new Date(t); return `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const ref = c => [c.r, c.p?.length ? `PDF ${c.p.join(' · ')}` : ''].filter(Boolean).join(' · ');

const when = g => g.open ? `${hm(g.open)}Z부터 운용` : g.from ? (g.from === g.to ? `${hm(g.to)}Z까지` : `${hm(g.from)} – ${hm(g.to)}Z`) : g.txt || '';

function logTable(l) {
  const row = (r, codes = r.icao) => { const g = r.lg, L = r.log;
    const why = g.from ? `${r.in || '경계'} ${hm(r.t)}Z ${g.from === g.to ? `${L.b[1]}분 전` : `${L.b[0]} – ${L.b[1]}분 전`}. ` : L.h ? `운용 ${L.h.join(' – ')}Z, ${r.first ? '이륙' : '진입'} ${hm(r.t)}Z. ` : '';
    return `<tr class="en-${g.st}"><th scope="row">${esc(codes)}</th><td class="en-ad">${g.st === 'na' ? '—' : esc(L.a)}</td><td class="en-wh">${esc(when(g))}</td><td>${esc(why + L.n)} <span class="note">${esc(ref(L))}</span></td></tr>`; };
  const all = l.filter(r => r.log), key = r => r.lg.st === 'na' ? r.log.n + r.lg.st : r.icao; // 같은 이유로 대상이 아닌 FIR은 한 줄로 묶는다
  const has = [...new Set(all.map(key))].map(k => all.filter(r => key(r) === k)), none = l.filter(r => !r.log);
  return `<h3 class="en-h">CPDLC 로그온</h3><div class="rl-c en-lw">${has.length ? `<table class="en-lt"><thead><tr><th scope="col">FIR</th><th scope="col">주소</th><th scope="col">시각</th><th scope="col">내용</th></tr></thead><tbody>${has.map(g => row(g[0], g.map(r => r.icao).join(' · '))).join('')}</tbody></table>` : ''}${none.length ? `<div class="rl-r note">매뉴얼에서 찾은 자료 없음: ${none.map(r => esc(r.icao)).join(' · ')}</div>` : ''}</div>`;
}

const card = c => `<div class="rl-c en-c"><span class="rl-t"><span class="rl-lv rl-${c.lv}">${LV[c.lv] || esc(c.lv)}</span><span>${esc(c.t)}</span></span><span class="rl-big">${esc(c.b)}</span>${c.plan ? `<span class="en-pl ${c.plan.st}">${esc(c.plan.txt)}</span>` : ''}${c.d ? `<span class="rl-d">${esc(c.d)}</span>` : ''}<span class="rl-f">${esc(ref(c))}</span></div>`;

function detail(r, l) {
  const end = r.wins[0][1], at = `${r.first ? '이륙' : `${r.in ? `${r.in} ` : ''}${hm(r.t)}Z`} → ${r.last && r.wins.length === 1 ? r.to : `${r.to ? `${r.to} ` : ''}${hm(end)}Z`}${r.wins.slice(1).map(w => ` · 다시 ${hm(w[0])} – ${hm(w[1])}Z`).join('')}`;
  let h = `<div class="en-hd"><b>${esc(r.icao)} ${esc(r.name)}</b><span>${esc(at)}</span></div>`;
  h += `<div class="en-lg en-${r.lg.st}"><b>CPDLC</b> <span class="en-wh">${r.lg.st === 'none' ? '자료 없음' : esc([r.lg.st === 'na' ? '' : r.log.a, when(r.lg)].filter(Boolean).join(' · '))}</span></div>`;
  if (!r.state) return h + `<div class="rl-warn"><b>정리 전</b><span>${r.todo ? `${esc(r.todo[0])} 규정은 아직 카드로 정리하지 않았습니다. 매뉴얼 ${esc(r.todo[1])}쪽에서 확인하세요.` : '이 FIR은 아직 카드로 정리하지 않았습니다. 매뉴얼과 회사 자료로 확인하세요.'}</span></div>`;
  if (r.state.none) return h + `<div class="rl-warn"><b>자료 없음</b><span>${esc(r.state.none)}</span></div>`;
  const same = l.filter(x => x.st === r.st); if (same.length > 1) h += `<p class="note" style="margin:0 0 8px">${esc(r.state.name)} 규정 · ${same.map(x => esc(x.icao)).join(' · ')} 공통. 지점과 고도 카드는 FIR마다 다릅니다.</p>`;
  h += `<div class="rl-g">${r.cards.map(card).join('')}</div>`;
  return h + `<h3 class="en-h">비상 · 통신 두절</h3><div class="rl-c">${r.em.map(e => `<div class="rl-r"><b>${esc(e.t)}</b><div>${esc(e.d)}${ref(e) ? `<div class="note">${esc(ref(e))}</div>` : ''}</div></div>`).join('')}</div>`;
}

/** fir: 묶음의 fir · l: enrouteList() · sel: 고른 FIR */
export function renderEnroute(fir, l, sel, etd) {
  if (!fir) return '<div class="rl-warn"><b>경유 FIR 카드 없음</b><span>이 기기에 받은 묶음에 경유 FIR 카드가 없습니다. 온라인에서 새로 받기를 누르세요.</span></div>';
  if (!l.length) return '<div class="warn">OFP에서 경유 FIR(EET)을 읽지 못했습니다.</div>';
  const cur = l.find(x => x.icao === sel) || l[0], old = manualAge(fir.asof, etd);
  let h = old > 28 ? `<div class="rl-warn" role="alert"><b>매뉴얼을 뽑은 지 ${old}일째입니다</b><span>${esc(fir.asof)}에 뽑은 매뉴얼입니다. 그 뒤에 개정된 내용은 들어 있지 않습니다.</span></div>` : '';
  h += `<div class="en-fs" role="group" aria-label="FIR 선택">${l.map(x => `<button type="button" data-rle="${esc(x.icao)}" aria-pressed="${x === cur}" class="${x === cur ? 'on' : ''}"><b>${esc(x.icao)}</b><span>${esc(x.name || x.todo?.[0] || '')}</span><span>${x.first ? '출발' : `${hm(x.t)}Z`}${x.state && !x.state.none ? '' : ` · ${x.state ? '자료 없음' : '정리 전'}`}</span></button>`).join('')}</div>`;
  return `${h}${detail(cur, l)}${logTable(l)}<p class="note">출처: ${esc(fir.src)}, ${esc(fir.asof)} 추출. 원문이 아니라 정리한 요점이고 아직 확인받지 않았습니다. 특정 지점 · 항로의 배정 고도는 이 OFP 항로에 있을 때만 보입니다. 중요한 값은 적힌 쪽에서 확인하세요. 시각은 이륙시간 입력을 반영한 예상시각입니다.</p>`;
}
