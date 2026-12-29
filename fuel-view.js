// fuel-view.js — "FUEL & LOAD" 탭 화면 (A350 FMS ACTIVE/FUEL&LOAD 배치)
import { esc } from './interp.js';
import { fmsPage, checkFuel, parseBlock } from './fuel.js';

const W = x => (x == null || Number.isNaN(x) ? '---.-' : (x / 10).toFixed(1));
const T = m => (m == null ? '--:--' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const Z = t => { if (t == null) return '--:--'; const d = new Date(t); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const sign = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + W(Math.abs(x));

// 입력칸(파란 글씨·사각형) / 계산값(초록)
const box = (v, cls = '') => `<span class="fm-box ${cls}">${v}</span>`;
const grn = (v, cls = '') => `<span class="fm-g ${cls}">${v}</span>`;

/** blk: 직접 입력한 BLOCK(OFP 단위 정수, 없으면 null) */
export function renderFuel(fu, ofp, ctx, blk = null) {
  if (!fu || !fu.ok) return `${(fu?.warnings || ['OFP 연료 요약을 찾지 못했습니다.']).map(w => `<div class="warn">${esc(w)}</div>`).join('')}`;
  const P0 = fmsPage(fu, ofp, {}, ctx), P = blk == null ? P0 : fmsPage(fu, ofp, { block: blk }, ctx), K = checkFuel(fu, P, P0), chg = blk != null;
  const U = fu.unit === 'KG' ? 'T (×1000 KG)' : '×1000 LB';
  const bad = K.sums.filter(x => !x.ok).length, over = K.limits.filter(x => !x.ok).length;
  const rqd = fu.rqd ? fu.rqd.f + (fu.taxi?.f ?? 0) + P.tripAdj : null;
  const short = chg && (P.extra < 0 || rqd != null && P.block < rqd);
  let h = fu.warnings.map(w => `<div class="warn">${esc(w)}</div>`).join('');
  h += `<div class="rc-sum ${bad || over || short ? 'bad' : 'ok'}">${short ? 'BLOCK 연료 부족' + (over ? ` · 무게 제한 초과 ${over}건` : '') : over ? `무게 제한 초과 ${over}건` : bad ? `OFP 연료 합계 불일치 ${bad}건` : 'OFP 연료·무게 합계 일치'}
    <span class="note">단위 ${U} · OFP ${esc(fu.unitBase + fu.unit + 'S')} · ${chg ? 'BLOCK을 직접 바꾼 값' : 'FMS 초기 셋업용 OFP 계획값'}</span></div>`;
  if (short) h += `<div class="warn"><b>BLOCK이 필요 연료보다 적습니다.</b>${rqd != null ? ` RQD TAKEOFF + TAXI${P.tripAdj ? '(TRIP 보정 반영)' : ''} = ${W(rqd)}, 부족 ${W(rqd - P.block)}` : ` EXTRA ${sign(P.extra)}`}</div>`;

  // BLOCK을 바꾸면 따라 바뀐 값 옆에 OFP 대비 증감량을 붙인다
  const dl = k => { if (!chg || P[k] == null || P0[k] == null) return ''; const d = P[k] - P0[k]; return `<span class="blk-d">${d ? sign(d) : '±0'}</span>`; };

  // ---------- FMS 페이지 ----------
  const pct = P.rsvPct == null ? '--.-' : P.rsvPct.toFixed(1);
  h += `<div class="fm-wrap"><div class="fm">
    <div class="fm-title">ACTIVE/FUEL&amp;LOAD</div>
    <div class="fm-r3"><span>GW</span>${grn('---.-')}<span>CG</span>${grn('--.-%')}<span>FOB</span>${grn('---.-')}</div>
    <div class="fm-grid">
      <label>ZFW</label>${box(W(P.zfw), 'w')}<label>ZFWCG</label>${box(P.cg.toFixed(1) + '<small>%</small>')}
      <label for="blkIn">BLOCK</label><input id="blkIn" class="fm-box w blk-in${chg ? ' set' : ''}" type="text" inputmode="decimal" maxlength="5" autocomplete="off" value="${W(P.block)}" aria-label="BLOCK 연료 ${U}"><span class="blk-was">${chg ? `OFP <b>${W(P0.block)}</b><br>${sign(P.block - P0.block)}` : ''}</span>${chg ? '<button type="button" id="blkClr" class="noprint">OFP 값으로</button>' : '<span class="blk-was noprint">눌러서 변경</span>'}
    </div>
    <hr>
    <div class="fm-two">
      <div class="fm-grid2">
        <label>TAXI</label>${box(W(P.taxi))}<span></span>
        <label>TRIP</label><span>${grn(W(P.trip))}${dl('trip')}</span>${grn(T(P.tripMin))}
        <label>RTE RSV</label>${box(W(P.rsv))}${box(pct + '<small>%</small>', 'sm')}
        <label>ALTN</label>${box(W(P.altn))}${grn(T(P.altnMin))}
        <label>FINAL</label>${box(W(P.fin))}${box(T(P.finMin), 'sm')}
      </div>
      <div class="fm-grid3">
        <label>PAX NBR</label>${box(P.pax ?? '---', 'n')}
        <label>MODE</label>${box('ECON', 'n')}
        <label>CI</label>${box(P.ci ?? '---', 'n')}
        <label>TOW</label><span>${grn(W(P.tow))}${dl('tow')}</span>
        <label>LW</label><span>${grn(W(P.lw))}${dl('lw')}</span>
      </div>
    </div>
    <hr>
    <div class="fm-two">
      <table class="fm-t"><tr><th></th><th></th><th>UTC</th><th>EFOB</th></tr>
        <tr><th>DEST</th><td>${esc(P.dest || '----')}</td><td>${Z(P.destUtc)}</td><td>${W(P.efobDest)}${dl('efobDest')}</td></tr>
        <tr><th>ALTN</th><td>${esc(P.altnIcao || '----')}</td><td>${Z(P.altnUtc)}</td><td>${W(P.efobAltn)}${dl('efobAltn')}</td></tr></table>
      <div class="fm-min"><div>MIN FUEL AT DEST</div>${box(W(P.minDest), 'w')}<div>EXTRA</div><div>${grn(W(P.extra), P.extra < 0 ? 'neg' : '')}${dl('extra')} ${grn(P.extraMin != null ? T(P.extraMin) : '', 'sm')}</div></div>
    </div>
  </div>
  <div class="fm-legend note"><span class="fm-box mini">파란 사각형</span> FMS에 입력하는 값 · <b class="fm-lg">초록</b> FMS가 계산해 보여줄 값(대조용) · ZFWCG는 고정값 30.0%${chg ? ' · <b class="blk-lg">+/−</b> OFP 계획값 대비 증감' : ''}</div>
  </div>`;

  // ---------- BLOCK 변경 전후 ----------
  if (chg) {
    const rows = [['BLOCK', 'block'], ['TRIP', 'trip'], ['TOW', 'tow'], ['LW', 'lw'], ['EXTRA', 'extra'], [`EFOB DEST ${P.dest || ''}`, 'efobDest'], [`EFOB ALTN ${P.altnIcao || ''}`, 'efobAltn']];
    h += `<div class="grp">BLOCK 변경 전후 <span class="ln"></span></div><div class="panel rc-wrap"><table class="rc-t"><thead><tr><th>항목</th><th>OFP</th><th>변경</th><th>차이</th></tr></thead><tbody>${rows.map(([l, k]) => `<tr><th>${esc(l)}</th><td class="mono">${W(P0[k])}</td><td class="mono"><b>${W(P[k])}</b></td><td class="mono">${P[k] == null || P0[k] == null ? '' : sign(P[k] - P0[k])}</td></tr>`).join('')}</tbody></table>
      <p class="note">${fu.tripAdj ? `TRIP은 OFP 노트(이륙중량 ${fu.tripAdj.per.toLocaleString()} 증가마다 TRIP ${fu.tripAdj.inc.toLocaleString()} 증가)로 추정했습니다. 줄일 때도 같은 비율을 썼습니다. 실제 값은 FMS 계산을 확인하세요.` : 'OFP에 이륙중량에 따른 TRIP 보정 노트가 없어 TRIP은 그대로 두었습니다. 실제로는 연료를 더 실으면 TRIP도 늘어납니다.'} NOTICE 탭의 BLOCK도 이 값으로 바뀝니다. 비행시간·ETA와 그 밖의 탭은 OFP 계획값 그대로입니다.</p></div>`;
  }

  // ---------- 무게 제한 ----------
  h += `<div class="grp">무게 제한 <span class="ln"></span></div><div class="panel rc-wrap"><table class="rc-t"><thead><tr><th>항목</th><th>값</th><th>제한</th><th>여유</th></tr></thead><tbody>`;
  for (const l of K.limits) h += `<tr class="${l.ok ? '' : 'st-bad'}"><th>${esc(l.label)}</th><td class="mono">${W(l.val)}</td><td class="mono">${W(l.max)}</td><td class="mono">${l.ok ? W(l.margin) : '초과 ' + W(-l.margin)}</td></tr>`;
  h += `</tbody></table></div>`;

  // ---------- OFP 합계 검증 ----------
  h += `<div class="grp">OFP 연료 합계 검증 <span class="ln"></span></div><div class="panel rc-wrap"><table class="rc-t"><thead><tr><th>항목</th><th>OFP</th><th>계산</th><th>식</th><th></th></tr></thead><tbody>`;
  for (const c of K.sums) h += `<tr class="${c.ok ? '' : 'st-bad'}"><th>${esc(c.label)}</th><td class="mono">${W(c.a)}</td><td class="mono">${W(c.b)}</td><td class="note">${esc(c.how)}</td><td>${c.ok ? '✓' : '✗ ' + sign(c.d)}</td></tr>`;
  h += `</tbody></table></div>`;

  // ---------- 참고 ----------
  const ref = [];
  ref.push(['연료 구성', `TRIP ${W(fu.trip?.f)} (${T(fu.trip?.t)}) · CONT ${fu.cont?.pct != null ? fu.cont.pct + '% ' : ''}${W(fu.cont?.f)} (${T(fu.cont?.t)}) · ALTN ${esc(fu.altn?.icao || '')} ${W(fu.altn?.f)} (${T(fu.altn?.t)}) · FINAL ${W(fu.final?.f)} (${T(fu.final?.t)}) · DISC ${W(fu.disc?.f)} (${T(fu.disc?.t)})${fu.tank?.f ? ` · TANKERING ${W(fu.tank.f)}` : ''} · TAXI ${W(fu.taxi?.f)}`]);
  if (P.rsvPct != null && fu.cont?.pct != null && Math.abs(P.rsvPct - fu.cont.pct) > 0.6) ref.push(['RTE RSV', `OFP 표기는 ${fu.cont.pct} PCT CONT지만 값 ${W(fu.cont.f)}는 TRIP의 ${P.rsvPct.toFixed(1)}%입니다${fu.refile ? ` (REFILE: 결심점 ${esc(fu.refile.point)} 이후 ${esc(fu.refile.point)}→${esc(fu.refile.dest)} 구간 기준 CONT)` : ''}. FMS에는 값 ${W(fu.cont.f)}을 입력하면 %는 자동 계산됩니다.`]);
  if (fu.refile) { const r = fu.refile; ref.push(['REFILE', `${esc(r.dep)}→${esc(r.refDest)} 계획, 결심점 <b>${esc(r.point)}</b>에서 ${esc(r.dest)}로 재계획. ${esc(r.point)} 통과 시 필요 연료 <b>${W(r.rqdAtPoint)}</b> · 계획 잔량 ${W(r.planAtPoint)}${r.planAtPoint != null && r.rqdAtPoint != null ? ` (여유 ${W(r.planAtPoint - r.rqdAtPoint)})` : ''} · ${esc(r.refDest)}까지 RQRD ${W(r.rqdToRef)} (CONT ${W(r.contRef)})`]); }
  if (fu.ccf) ref.push(['CCF', `${fu.ccf.v.toLocaleString()} LBS ${esc(fu.ccf.note.replace(/INCLUDED IN (\w+)/, '$1에 포함'))}`]);
  if (fu.discWhy.length) ref.push(['DISC 사유', fu.discWhy.map(esc).join(' · ')]);
  if (fu.ci != null || fu.speedSkd) ref.push(['CI·속도', `CI ${fu.ci ?? '—'} · ${esc(fu.speedSkd || '')}${fu.perfFactor ? ` · PERF FACTOR ${esc(fu.perfFactor)}%` : ''}`]);
  if (fu.pax) ref.push(['PAX NBR', `<b>${fu.pax.total}</b> = ${fu.pax.cls.map(c => `${c.c} ${c.n}`).join(' + ')} <span class="note">(${esc(fu.pax.line)})</span>`]);
  if (fu.payload) ref.push(['PAYLOAD', `PAX ${fu.payload.pax.toLocaleString()} · CARGO ${fu.payload.cargo.toLocaleString()} ${esc(fu.payload.u)} · PLD ${W(fu.w.pld)} · SOW ${W(fu.w.sow)}`]);
  if (fu.stat) ref.push(['노선 통계', `TRIP 실제−계획: 평균 ${fu.stat.mean.toLocaleString()} · 90% ${fu.stat.p90.toLocaleString()} · 99% ${fu.stat.p99.toLocaleString()} LBS`]);
  h += `<div class="grp">참고 <span class="ln"></span></div><div class="panel"><dl class="meta fu-ref">${ref.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;

  h += `<details class="panel"><summary class="orig-lbl" style="cursor:pointer">OFP 연료 요약 원문</summary><pre class="rc-src" style="white-space:pre">${esc((fu.head || []).join('\n'))}</pre></details>`;
  h += `<p class="note">FMS 화면 배치를 흉내 낸 참고값입니다. 입력 전 OFP 원문과 대조하세요. EFOB DEST는 OFP FOD${chg ? '에 BLOCK·TRIP 변경분을 더한 값' : ''}, EFOB ALTN은 ${chg ? 'EFOB DEST' : 'FOD'} − ALTN FUEL입니다. DEST UTC는 OFP ETD(출발시각 변경 설정 반영) + 비행시간입니다.</p>`;
  return h;
}

/** BLOCK 입력칸 연결. set(OFP 단위 정수 | null) */
export function bindFuel(el, fu, set) {
  const i = el.querySelector('#blkIn'), c = el.querySelector('#blkClr'); if (!i) return;
  const was = i.value, bad = () => { const v = parseBlock(i.value, fu); i.classList.toggle('bad', Number.isNaN(v)); return v; };
  i.onfocus = () => i.select();
  i.oninput = () => { i.value = i.value.replace(/[^\d.,]/g, ''); bad(); };
  i.onchange = () => { const v = bad(); if (Number.isNaN(v) || i.value === was) return; set(v === fu.ramp.f ? null : v); }; // 잘못된 값은 빨간 칸으로 두고 계산에 넣지 않는다
  i.onkeydown = e => { if (e.key === 'Enter') i.blur(); };
  if (c) { c.onpointerdown = e => e.preventDefault(); c.onclick = () => set(null); } // 입력칸 포커스가 풀리며 화면이 다시 그려져 누름이 사라지지 않게
}
