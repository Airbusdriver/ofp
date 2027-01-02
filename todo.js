// todo.js — '할 일' 탭: 여러 탭에 흩어진 시각을 한 목록으로 모은다 (화면은 todo-view.js, 사용자 요청 2027-01-02)
// - 새로 추측하는 시각은 없다. OFP와 다른 탭이 이미 계산한 값만 쓴다. 읽지 못한 것은 넣지 않는다
// - 지도 탭의 ATO 보정(통과 기록)이 있으면 그 지점 뒤의 시각을 같은 만큼 옮긴다. NOTAM 판정과 다른 탭의 ETO는 바꾸지 않는다
const MIN = 60000, HOUR = 60 * MIN;
export const AHEAD = 3; // 기본으로 보여 주는 앞으로의 시간
export const KINDS = [['atc', 'ATC'], ['fir', 'FIR'], ['lg', 'CPDLC'], ['fl', '고도'], ['sr', '난기류'], ['rest', '휴식'], ['pt', 'EDTO·REFILE'], ['pa', '방송·TOD'], ['fly', '이륙·도착']];

const FL = s => s.metric && /^S\d{4}$/.test(s.raw || '') ? `${+s.raw.slice(1) * 10} m (FL${s.fl})` : `FL${s.fl}`;

/** ATO 반영 시각: 통과 지점부터 뒤만 차이만큼 옮긴다. 이륙보다 빠르거나 항로에 없는 기록은 쓰지 않는다 */
export function shifter(ctx, ato, takeoff = null) {
  const ok = ato && Number.isFinite(ato.t) && Number.isFinite(ato.cum) && (ctx.pts || []).some(p => p.name === ato.name) && (takeoff == null || ato.t > takeoff);
  const from = ok ? ctx.eto(ato.cum) : Infinity, d = ok ? ato.t - from : 0;
  return { ato: ok ? ato : null, d, at: (t, anchor = t) => (anchor >= from ? t + d : t) };
}

/** 휴식 플래너의 막대(근무 d / 휴식 r, 이륙부터 분 단위) → 교대 시각마다 한 줄 */
export function restSwaps(rows) {
  const at = new Map(), put = (m, k, n) => { if (!at.has(m)) at.set(m, { s: [], e: [] }); at.get(m)[k].push(n); };
  for (const r of rows || []) { let m = 0; for (const g of r.segs || []) { if (g.t === 'r' && g.m > 0) { put(m, 's', r.name); put(m + g.m, 'e', r.name); } m += +g.m || 0; } }
  return [...at].sort((a, b) => a[0] - b[0]).map(([m, v]) => ({ m, s: v.s, e: v.e }));
}

/**
 * src: {ofp, ctx, takeoff(입력했으면 ms), ato, firs: enrouteList(), steps: INIT 탭, sr: parseSr(), over: 차트 중첩 {segs, track}, secs: NOTICE 보안 보고,
 *       edto: 지점, refile: 결심점 이름, rest: 플래너 줄, pa: pa.peek()}
 * → {items: [{id, k, t, t2, till(지금에 남는 끝), x(제목), s(설명), done(다른 곳에서 완료)}], sh}
 */
export function buildTodo(src) {
  const { ofp, ctx } = src, sh = shifter(ctx, src.ato, src.takeoff), out = [], pt = n => (ctx.pts || []).find(p => p.name === n);
  const add = (k, id, t, x, s = '', o = {}) => { if (Number.isFinite(t)) out.push({ id: `${k}|${id}`, k, t, t2: Number.isFinite(o.t2) && o.t2 - t >= MIN ? o.t2 : null, till: Number.isFinite(o.till) ? o.till : null, x, s, done: !!o.done }); };
  const cum = c => sh.at(ctx.eto(c));
  const z = t => new Date(t).toISOString().slice(11, 16).replace(':', '') + 'Z';
  const pa = src.pa || {};

  if (pa.clr && pa.clr.t) add('atc', 'clr', pa.clr.t.at, 'ATC clearance 요청', `${pa.clr.icao} ${pa.clr.t.est ? 'ETD' : pa.clr.ref} ${z(pa.clr.t.base)} 기준`, { t2: pa.clr.t.to ?? pa.clr.t.base, done: pa.clr.done });
  add('fly', 'to', ctx.etd, src.takeoff != null ? '이륙' : '이륙 (계획 ETD)', ofp.dep || '');

  for (const r of src.firs || []) {
    const nm = [r.icao, r.name].filter(Boolean).join(' '), early = r.lg && r.lg.st === 'ok' && !r.lg.from && !r.lg.open && r.log?.a; // 시각이 정해지지 않은 로그온은 FIR 줄에 적는다
    if (r.first) { if (early) add('lg', r.icao, ctx.etd, `CPDLC 로그온 ${r.log.a}`, '이륙 전'); }
    else add('fir', r.icao, sh.at(r.t), `${nm} 진입`, [r.in, early ? `CPDLC ${r.log.a} ${r.lg.txt}` : ''].filter(Boolean).join(' · '));
    if (r.lg && r.lg.st === 'ok' && r.lg.from && r.log?.a) add('lg', r.icao, sh.at(r.lg.from, r.t), `CPDLC 로그온 ${r.log.a}`, `${nm} 진입 ${z(sh.at(r.t))}`, { t2: sh.at(r.lg.to, r.t), till: sh.at(r.t) }); // 하지 않았으면 진입할 때까지 '지금'에 남는다
    if (r.lg && r.lg.st === 'ok' && r.lg.open && r.log?.a) add('lg', r.icao, r.lg.open, `CPDLC ${r.log.a} 운용 시작`, nm); // 운용시간은 시계 기준이라 옮기지 않는다
    (r.wins || []).slice(1).forEach((w, i) => add('fir', `${r.icao}|${i + 1}`, sh.at(w[0]), `${nm} 다시 진입`));
  }

  let last = null;
  for (const [i, s] of (src.steps || []).entries()) {
    if (last && s.fl !== last.fl && Number.isFinite(s.cum)) add('fl', `${s.at}|${i}`, cum(s.cum), `${!!s.metric !== !!last.metric && Math.abs(s.fl - last.fl) <= 2 ? '고도 기준 전환' : s.fl > last.fl ? 'Step climb' : 'Step descent'} ${FL(last)} → ${FL(s)}`, `${s.at} · 계획`);
    last = s;
  }

  const ov = src.over && src.over.segs || [], S = src.over && src.over.s || [];
  for (const g of ov) { const a = S[g.i0]?.min, b = S[g.i1]?.min; if (Number.isFinite(a)) add('sr', `o${g.i0}`, cum(a), `중첩 구간 (${g.n}종)`, [g.name, [g.sr ? `SR 최대 ${g.sr}` : '', g.asc ? `난류 ${g.ascKo}` : '', g.vws ? 'VWS' : ''].filter(Boolean).join(' · ')].filter(Boolean).join(' · '), { t2: cum(b) }); }
  for (const g of src.sr?.segs || []) { // 중첩 구간과 겹치면 중첩만 보인다
    if (ov.some(o => S[o.i0]?.min < g.cumTo && S[o.i1]?.min > g.cumFrom)) continue;
    add('sr', `s${g.cumFrom}`, cum(g.cumFrom), `SR ${g.max} 구간`, `${g.from || ofp.dep || ''} → ${g.to}`, { t2: cum(g.cumTo) });
  }

  for (const n of src.secs || []) { const p = pt(n.fix); if (p) add('atc', `sec|${n.fix}`, cum(p.cum), '보안 상태 보고', `${n.fix} 통과 때 ATC에 보고${n.area ? ` · ${n.area}` : ''}`); }
  const ED = { EEP: 'EDTO 진입', ETP: '등시점', EXP: 'EDTO 종료' };
  for (const p of src.edto || []) add('pt', p.name, cum(p.cum), `${p.name} ${ED[p.kind] || ''}`.trim());
  if (src.refile) { const p = pt(src.refile); if (p) add('pt', `rf|${src.refile}`, cum(p.cum), `REFILE 결심점 ${src.refile}`, 'REFILE 연료 탭에서 FOB 비교'); }

  for (const r of restSwaps(src.rest)) add('rest', r.m, ctx.eto(r.m), r.s.length && r.e.length ? '휴식 교대' : r.s.length ? '휴식 시작' : '휴식 끝', [r.s.length ? `${r.s.join(' · ')} 휴식 시작` : '', r.e.length ? `${r.e.join(' · ')} 휴식 끝` : ''].filter(Boolean).join(', ')); // 합의한 시각이므로 ATO로 옮기지 않는다

  // 방송·TOD: 정보줄에서 직접 고친 값이 우선. 아니면 ATO만큼 옮기고, 팝업이 뜨는 시각과 다르면 함께 적는다
  const P = pa.t, eta = P && pa.fixEta ? P.eta : sh.at(ctx.eta);
  const pop = (t, p) => (Math.abs(t - p) >= 2 * MIN ? ` · 팝업은 ${z(p)}` : '');
  if (P) {
    if (P.tod != null) { const t = pa.fixEta || pa.fixTod ? P.tod : sh.at(P.tod); add('pa', 'tod', t, `TOD${P.est ? ' (약)' : ''}`, `CABIN CREW, PREPARE FOR LANDING${pop(t, P.tod)}`, { done: pa.todDone }); }
    const a = P.arr + (eta - P.eta); add('pa', 'arr', a, '도착 안내방송', `도착 40분 전${pop(a, P.arr)}`, { done: pa.arrDone });
  }
  add('fly', 'eta', eta, '도착 (ETA)', ofp.dest || '');

  const ord = Object.fromEntries(KINDS.map(([k], i) => [k, i]));
  return { items: out.sort((a, b) => a.t - b.t || ord[a.k] - ord[b.k]), sh, eta };
}

/** 지금 시각으로 나눈다. live가 아니면(비행 시간이 아니면) 모두 뒤쪽 목록에 둔다 */
export function sortTodo(items, now, etd, eta, { done = {}, hide = [], all = false } = {}) {
  const live = now >= etd - 12 * HOUR && now <= eta + 2 * HOUR, l = items.filter(x => !hide.includes(x.k)).map(x => ({ ...x, done: x.done || !!done[x.id], lock: x.done }));
  if (!live) return { live, now: [], next: null, list: l, past: [], more: 0 };
  const over = x => now >= (x.till ?? x.t2 ?? x.t + 2 * MIN), cur = l.filter(x => x.t <= now && !over(x) && !x.done), left = l.filter(x => x.t > now), next = left.find(x => !x.done) || null;
  const list = all ? left : left.filter(x => x.t <= now + AHEAD * HOUR || x === next);
  return { live, now: cur, next, list, past: l.filter(x => x.t <= now && !cur.includes(x)), more: left.length - list.length };
}
