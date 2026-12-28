// charts-view.js — "SR" 탭의 차트 판독 화면: SR · 난류(ASC) · VWS 겹침, 항로 띠, 차트 그림
import { esc } from './interp.js';
import { overlap, posName, ASC_KO } from './charts.js';
import { SR_LIMIT } from './sr.js';

const FL = v => `FL${String(v).padStart(3, '0')}`;
const vTxt = (v, amb) => amb ? '6 이상(안쪽 값 불확실)' : v >= 15 ? '15 초과' : `${v} 이상`;
const pc = v => (Math.max(0, Math.min(1, v)) * 100).toFixed(2) + '%';
const cache = new WeakMap();
export function chartOver(ch) { if (!ch || !ch.track || !ch.track.s.length) return null; let o = cache.get(ch); if (!o) { o = overlap(ch); cache.set(ch, o); } return o; }

export function renderCharts(ch, S, eto) {
  if (!ch || ch.none) {
    const why = ch ? ch.none : 'page';
    const m = why === 'old' ? '저장된 OFP에는 차트 그림이 없습니다. <b>PDF를 다시 열면</b> 난류 지도와 수직 단면도를 읽습니다.'
      : why === 'error' ? `차트 쪽은 찾았지만 이 기기에서 그림을 읽지 못했습니다. <span class="mono">${esc(ch.msg || '')}</span>`
      : `이 PDF에서 난류 지도(ASC)·수직 단면도(CROSS) 쪽을 찾지 못했습니다. 차트 쪽이 빠진 PDF인지 확인하세요.`;
    return `<div class="warn">${m}<br>아래는 navlog SR만 표시합니다. 중첩 구간은 계산하지 않았습니다.</div>${why === 'page' ? '' : '<p><button type="button" class="primary" data-openpdf>PDF 열기</button></p>'}`;
  }
  if (ch.loading) return `<div class="panel note">차트 판독 결과를 불러오는 중…</div>`;
  const o = chartOver(ch); if (!o) return `<div class="warn">navlog 좌표를 읽지 못해 차트를 항로에 맞출 수 없습니다.</div>${figs(ch, null)}`;
  const { track } = ch, s = track.s, T = track.total;
  const rng = r => `${esc(posName(track, r.i0))} → ${esc(posName(track, r.i1))}`, zt = r => `${eto(s[r.i0].min)}–${eto(s[r.i1].min)}Z`;
  const hm = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`, el = r => `${hm(s[r.i0].min)}–${hm(s[r.i1].min)}`; // 이륙 후 경과(navlog 누적시간)
  const nm = r => Math.round(s[r.i1].d - s[r.i0].d);
  const flAt = r => { const f = [...new Set(track.pts.slice(s[r.i0].leg, s[r.i1].leg + 1).map(p => p.fl).filter(v => v != null))]; return f.length ? f.map(FL).join('→') : '상승·강하'; };
  const windMax = r => { let b = null; for (const p of track.pts.slice(s[r.i0].leg, s[r.i1].leg + 1)) { const m = /^(\d{2})(\d{3})/.exec(p.wind || ''); if (m && (!b || +m[2] > b.k)) b = { k: +m[2], d: +m[1] * 10 }; } return b ? `${String(b.d).padStart(3, '0')}°/${b.k}kt` : '—'; };
  let h = '';
  for (const x of [...ch.asc.map(a => ['난류 지도(ASC)', a]), ...ch.cross.map(a => ['수직 단면도(CROSS)', a])]) if (!x[1].r.ok) h += `<div class="warn">${x[0]} ${x[1].p}쪽 자동 판독 실패 — ${esc(x[1].r.why || '')}. 겹침 계산에서 빠졌으니 아래 그림을 직접 보세요.</div>`;
  if (!o.hasAsc && !ch.asc.length) h += `<div class="warn">난류 지도(ASC)가 없어 겹침 계산에서 빠졌습니다.</div>`;
  if (!o.hasCross && !ch.cross.length) h += `<div class="warn">수직 단면도(CROSS)가 없어 겹침 계산에서 빠졌습니다.</div>`;

  // 1) 겹치는 구간
  h += `<div class="grp">중첩 구간 — SR ${SR_LIMIT}↑ · 난류 예상 · 순항고도 VWS 중 2개 이상 <span class="ln"></span></div>`;
  if (!o.hasAsc && !o.hasCross) h += `<div class="panel note">판독된 차트가 없어 겹침을 계산할 수 없습니다.</div>`;
  else if (!o.segs.length) h += `<div class="rc-sum ok">겹치는 구간 없음</div>`;
  for (const r of o.segs) h += `<div class="panel ov-card ov-${r.n}">
    <div class="ov-h"><span class="ov-b">${r.n === 3 ? '3종 중첩 포함' : '2종 중첩'}</span><b class="sr-pt">${rng(r)}</b><span class="ov-z"><span><small>이륙 후</small><b>${el(r)}</b></span><span><small>ETO</small><b>${zt(r)}</b></span></span></div>
    <div class="ov-f">${r.sr ? `<span class="ov-c c-sr">SR 최대 ${r.sr}</span>` : ''}${r.asc ? `<span class="ov-c c-a${r.asc}">난류 ${ASC_KO[r.asc]}</span>` : ''}${r.vws ? `<span class="ov-c c-vw">VWS ${vTxt(r.vws, r.amb)}</span>` : ''}
    <span class="note">${flAt(r)} · ${r.nm}NM · ${Math.max(1, Math.round(s[r.i1].min - s[r.i0].min))}분 · 최대풍 ${windMax(r)}</span></div>${r.tri.length ? `<div class="ov-3t">3종이 모두 겹치는 곳: ${r.tri.map(q => `<b>${rng(q)}</b> 이륙 후 ${el(q)} · ETO ${zt(q)}`).join(' · ')}</div>` : ''}</div>`;

  // 2) 항로 띠
  const bar = (r, c, t = '') => `<i class="${c}" style="left:${pc(s[r.i0].d / T)};width:${pc((s[r.i1].d - s[r.i0].d) / T)}" title="${esc(t)}"></i>`;
  const ticks = []; let ld = -1; track.pts.forEach((p, i) => { const x = p.d / T; if (i === 0 || i === track.pts.length - 1 || (x - ld > 0.095 && x < 0.92)) { ticks.push([x, p.name, p.min]); ld = x; } });
  const trops = ch.cross.filter(x => x.r.ok).flatMap(x => x.r.trop.map(t => tropAt(track, x.r, t)));
  h += `<div class="grp">항로 띠 (출발 → 도착) <span class="ln"></span></div><div class="panel"><div class="st-w"><div class="st-ov">${o.segs.map(r => bar(r, 'ov')).join('')}</div>
    <div class="st-r"><span>SR ${SR_LIMIT}↑</span><div>${srBars(track).map(b => `<i class="c-sr" style="left:${pc(b.a / T)};width:${pc((b.b - b.a) / T)}">${b.b - b.a > T * 0.018 ? b.v : ''}</i>`).join('')}</div></div>
    <div class="st-r"><span>난류</span><div>${o.hasAsc ? o.ascRuns.map(r => bar(r, 'c-a' + r.v, ASC_KO[r.v])).join('') : '<em>판독 없음</em>'}</div></div>
    <div class="st-r"><span>VWS</span><div>${o.hasCross ? o.vwsRuns.map(r => bar(r, 'c-vw', String(r.v))).join('') : '<em>판독 없음</em>'}</div></div>
    <div class="st-r"><span>TROPO</span><div class="st-tp">${trops.map(t => `<b class="${t.rel}" style="left:${pc(t.d / T)}">${t.rel === 'abv' ? '▲' : t.rel === 'blw' ? '▽' : '◆'}</b>`).join('')}</div></div></div>
    <div class="st-x">${ticks.map(([x, n, m], i) => `<span style="left:${pc(x)}" class="${i === 0 ? 'l' : i === ticks.length - 1 ? 'r' : ''}">${esc(n)}<br>${eto(m)}</span>`).join('')}</div>
    <div class="note st-k"><i class="c-a1"></i>MOD <i class="c-a2"></i>MOD~SEV <i class="c-a3"></i>SEV · TROPO: ▲ 트로포포즈 위로 비행 · ◆ ±2,000ft 이내 · ▽ 아래로 비행 · 테두리 = 중첩</div></div>`;

  // 3) 상세
  if (o.hasAsc) {
    h += `<div class="grp">난류 지도(ASC, FL180~450) 항로 통과 구간 <span class="ln"></span></div><div class="panel">`;
    h += o.ascRuns.length ? `<table class="rc-t sr-t"><thead><tr><th>강도</th><th>구간</th><th>이륙 후</th><th>ETO</th><th>거리</th><th>고도</th></tr></thead><tbody>${o.ascRuns.map(r => `<tr${o.segs.some(g => g.i0 <= r.i1 && g.i1 >= r.i0) ? ' class="st-chk"' : ''}><td><span class="ov-c c-a${r.v}">${ASC_KO[r.v]}</span></td><td class="sr-pt">${rng(r)}</td><td>${el(r)}</td><td>${zt(r)}</td><td>${nm(r)}NM</td><td>${flAt(r)}</td></tr>`).join('')}</tbody></table>` : '항로 위에 난류 표시 없음';
    h += `<p class="note">FL180~450 전체를 합친 예상도(위경도 2° 칸)라 순항고도의 난류라는 뜻은 아닙니다.</p></div>`;
  }
  const X = ch.cross.filter(x => x.r.ok);
  if (X.length) {
    h += `<div class="grp">수직 단면도 — VWS(6 이상) <span class="ln"></span></div><div class="panel">`;
    h += o.vwsRuns.length ? `<table class="rc-t sr-t"><thead><tr><th>비행고도 VWS</th><th>구간</th><th>이륙 후</th><th>ETO</th><th>거리</th></tr></thead><tbody>${o.vwsRuns.map(r => `<tr${o.segs.some(g => g.i0 <= r.i1 && g.i1 >= r.i0) ? ' class="st-chk"' : ''}><td><span class="ov-c c-vw">${vTxt(r.v, o.amb[r.i0])}</span></td><td class="sr-pt">${rng(r)}</td><td>${el(r)}</td><td>${zt(r)}</td><td>${nm(r)}NM</td></tr>`).join('')}</tbody></table>` : `<b>비행고도(±500ft)에는 VWS 6 이상 없음</b>`;
    const zs = X.flatMap(x => x.r.zones); const ix = d => { let b = 0; s.forEach((q, i) => { if (Math.abs(q.d - d) < Math.abs(s[b].d - d)) b = i; }); return b; };
    if (zs.length) h += `<details><summary class="orig-lbl" style="cursor:pointer">다른 고도 포함 VWS 구역 전체 (${zs.length}) — 고도 변경·비상강하 참고</summary><table class="rc-t sr-t"><thead><tr><th>VWS</th><th>구간</th><th>고도</th></tr></thead><tbody>${zs.map(z => `<tr><td>${vTxt(z.v)}</td><td class="sr-pt">${esc(posName(track, ix(z.d0)))} → ${esc(posName(track, ix(z.d1)))}</td><td>${z.base ? `${FL(z.fl1)} 이하` : `${FL(z.fl0)}–${String(z.fl1).padStart(3, '0')}`}</td></tr>`).join('')}</tbody></table></details>`;
    h += `</div><div class="grp">트로포포즈 <span class="ln"></span></div><div class="panel">`;
    if (trops.length) {
      h += `<div class="tp-l">${trops.map((t, i) => { const j = i && Math.abs(t.fl - trops[i - 1].fl) >= 50; return `${i ? `<span class="tp-a${j ? ' j' : ''}">→${j ? ' 급변' : ''}</span>` : ''}<span class="tp ${t.rel}">${esc(posName(track, t.i))} <b>${FL(t.fl)}</b><small>${t.rel === 'near' ? '±2,000ft 이내' : t.rel === 'abv' ? '위로 비행' : '아래로 비행'}</small></span>`; }).join('')}</div>
      <p class="note">차트의 ★ 위치입니다. '급변' = 이웃한 ★의 높이 차 5,000ft 이상. ★가 없는 구간은 차트 범위(FL530) 밖이거나 표시가 없는 곳입니다. 중첩 계산에는 넣지 않습니다.</p>`;
    } else h += '트로포포즈 표시(★)를 찾지 못했습니다.';
    h += `</div>`;
  }
  return h + figs(ch, o);
}

function srBars(track) { return track.pts.slice(1).map((p, i) => ({ a: track.pts[i].d, b: p.d, v: p.sr })).filter(b => b.v != null && b.v >= SR_LIMIT); }
function tropAt(track, r, t) {
  let i = 0; track.s.forEach((q, k) => { if (Math.abs(q.d - t.d) < Math.abs(track.s[i].d - t.d)) i = k; });
  const f = r.vws[i].fl, dif = f - t.fl;
  return { ...t, i, rel: Math.abs(dif) <= 20 ? 'near' : dif > 0 ? 'abv' : 'blw' };
}

// 차트 그림 + 항로 위 판독 결과(강도 색)와 중첩 구간(굵은 테두리)
function figs(ch, o) {
  let h = '';
  for (const [t, list] of [['난류 지도 (ASC)', ch.asc], ['수직 단면도 (CROSS)', ch.cross]]) for (const f of list) {
    if (!f.jpg) continue;
    const xy = f.r.ok && o ? f.r.xy : null, ln = (r, c) => `<polyline class="${c}" points="${xy.slice(r.i0, r.i1 + 1).map(p => p.join(',')).join(' ')}"/>`;
    h += `<div class="grp">${t} · OFP ${f.p}쪽 <span class="ln"></span></div><div class="panel fig"><div class="fig-s"><div class="fig-i"><img src="${f.jpg}" alt="${t}"><svg viewBox="0 0 ${f.vw} ${f.vh}" aria-hidden="true">${xy ? o.segs.map(r => ln(r, 'f-ov')).join('') + o.srRuns.map(r => ln(r, 'f-sr')).join('') : ''}</svg></div></div>
      <p class="note">${xy ? `빨간 굵은 띠 = 중첩 구간, 파란 선 = SR ${SR_LIMIT} 이상. ` : ''}유효시각은 그림 위쪽 글자를 보고 ETO와 비교하세요.</p></div>`;
  }
  return h;
}
