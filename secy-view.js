// secy-view.js — SECURITY 탭: 회사 보안 공지(SECY) 요약 + 출발 공항 경보 단계 + 단계별 대응 조치 원문
import { parseSecy, levelFor, ALERT_NAMES } from './secy.js';
import { ALERT_LEVELS } from './brief.js';
import { airName } from './airnames.js';
import { fmtZ } from './core.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lvTxt = lv => `ALERT ${lv}${ALERT_NAMES[lv] ? ` (${ALERT_NAMES[lv]})` : ''}`;
const sheet = lv => ALERT_LEVELS.find(a => a.lv === lv); // 브리핑 시트 색 이름·조치

export function secyNotams(notams) { return notams.filter(n => n.sect === 'SECY'); }

/** 출발 공항에 적용되는 경보 단계 (탭 숫자·BRIEF 비교용) */
export function secyDepLevel(notams, ofp) {
  for (const n of secyNotams(notams)) {
    if (n.a && n.a.status === 'excluded') continue;
    const r = parseSecy(n), iata = airName(ofp.dep)?.iata;
    const l = levelFor(r, ofp.dep, iata);
    if (l) return l.lv;
  }
  return null;
}

export function renderSecy(notams, ofp, briefAlert) {
  const list = secyNotams(notams);
  if (!list.length) return '<div class="empty">이 OFP에는 SECURITY INFORMATION(SECY)이 없습니다.</div>';
  let h = '';
  for (const n of list) {
    const r = parseSecy(n);
    const ap = (lbl, icao) => {
      if (!icao) return '';
      const iata = airName(icao)?.iata, l = levelFor(r, icao, iata), sh = l && sheet(l.lv);
      return `<div class="sc-ap"><span class="apl">${lbl}</span> <b class="apc">${esc(icao)}</b>${iata ? ` <span class="note">${esc(iata)}</span>` : ''}
        ${l ? `<span class="sc-lv sc-lv${l.lv}">${esc(lvTxt(l.lv))}${sh ? ` · ${esc(sh.name)}` : ''}</span> <span class="note">${esc(l.by)}</span>` : '<span class="note">이 공항의 단계를 OFP에서 찾지 못함</span>'}</div>`;
    };
    const dep = levelFor(r, ofp.dep, airName(ofp.dep)?.iata);
    const inactive = n.a && n.a.status === 'excluded';
    h += `<div class="panel sc-panel${inactive ? ' sc-off' : ''}">
      <div class="sc-head"><b>SECURITY INFORMATION</b> <span class="note">${esc(n.sectName || '')}${n.cat ? ` · ${esc(n.cat)}` : ''}</span>
        <span class="nid" style="margin-left:auto">${esc(n.loc)} ${esc(n.id)}</span></div>
      <dl class="meta">
        <dt>NOTAM 유효</dt><dd>${esc(fmtZ(n.start))} ~ ${n.end === Infinity ? 'UFN' : esc(fmtZ(n.end))}${inactive ? ' <b class="warnc">비행 시간대에 유효하지 않음</b>' : ''}</dd>
        ${r.period ? `<dt>시행기간</dt><dd>${esc(r.period)} <span class="note">(OFP 원문 표기)</span></dd>` : ''}
        ${r.related ? `<dt>대상 지점</dt><dd>${esc(r.related)}</dd>` : ''}
        ${r.application ? `<dt>적용</dt><dd>${esc(r.application)} <span class="note">— 출발 공항의 단계를 따른다</span></dd>` : ''}
      </dl>
      <div class="sc-aps">${ap('출발', ofp.dep)}${ap('도착', ofp.dest)}${ofp.altn ? ap('교체', ofp.altn) : ''}</div>
      ${dep && briefAlert && String(briefAlert) !== String(dep.lv) ? `<div class="warn">BRIEF 탭 Alert Level(${esc(briefAlert)})이 OFP 보안 공지의 출발 공항 단계(ALERT ${dep.lv})와 다릅니다.</div>` : ''}
      ${dep && !briefAlert ? `<p class="note">BRIEF 탭 Alert Level은 아직 고르지 않았습니다. OFP 보안 공지 기준 출발 공항은 ALERT ${dep.lv}입니다.</p>` : ''}
      <table class="rc-t sc-t"><thead><tr><th>단계</th><th>지점</th></tr></thead><tbody>
        ${[1, 2, 3, 4, 5].map(lv => {
          const st = r.stations.filter(s => s.lv === lv);
          const txt = st.length ? st.map(s => esc(s.who)).join(', ') : r.nil.includes(lv) ? '<span class="note">NIL</span>' : '<span class="note">—</span>';
          return `<tr${dep && dep.lv === lv ? ' class="st-chk"' : ''}><td><span class="sc-lv sc-lv${lv}">${esc(lvTxt(lv))}</span></td><td>${txt}</td></tr>`;
        }).join('')}
      </tbody></table>
      ${r.intro.length ? `<p class="sc-intro">${r.intro.map(esc).join('<br>')}</p>` : ''}
      ${r.measures.length ? `<div class="grp" style="margin-top:14px">${esc(r.heading || 'COUNTER-MEASURES')}<span class="ln"></span></div>` : ''}
      ${r.measures.map(m => {
        const on = dep && m.lvs.includes(dep.lv);
        const sh = on && sheet(dep.lv);
        const body = `<ul class="sc-ul">${m.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>${sh ? `<p class="note">브리핑 시트(BRIEF 탭) ALERT ${dep.lv} ${esc(sh.name)} 조치: ${esc(sh.act)}</p>` : ''}`;
        return on ? `<div class="sc-m on"><div class="sc-mt">${esc(m.title)} <span class="chip">출발 공항 적용</span></div>${body}</div>`
          : `<details class="sc-m"><summary class="sc-mt">${esc(m.title)}</summary>${body}</details>`;
      }).join('')}
      ${!r.ok ? '<div class="warn">보안 공지 형식을 읽지 못했습니다. 아래 원문을 확인하세요.</div>' : ''}
    </div>`;
  }
  return h;
}
