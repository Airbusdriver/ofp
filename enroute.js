// enroute.js — 'AIP/JEPP' 탭의 '경유 FIR': 이 비행이 지나는 FIR 순서·통과시각에 맞춰 카드·로그온 시각을 고른다
// 카드는 비공개 저장소(aip-cards)의 묶음에 들어 있다(Jeppesen 요점과 쪽 번호만). 이 공개 저장소에는 카드 내용을 넣지 않는다.
// FIR 순서와 시각은 OFP 값(FPL 18항 EET, 이륙시간 입력 반영)만 쓴다. 지점·항로 조건이 있는 카드는 OFP 항로와 맞을 때만 보인다(화면에 그렇게 적는다).
const MIN = 60000, DAY = 86400000;

export const okFir = f => !!f && typeof f === 'object' && !!f.firs && !!f.states && Object.values(f.firs).every(x => x && x.name && x.st)
  && Object.values(f.states).every(s => s && s.name && (s.none || [s.cards, s.em].every(l => Array.isArray(l) && l.every(c => c && typeof c.t === 'string'))));

/** 배정 고도와 OFP 계획 순항고도 비교. 미터 고도는 FL로 바꿀 때 1 차이가 날 수 있어 ±1은 같은 고도로 본다 */
function plan(lev, fls) {
  const l = [...new Set(fls.filter(Number.isFinite))]; if (!l.length) return { txt: '계획 고도 읽지 못함', st: '' };
  const bad = l.filter(x => !lev.some(v => Math.abs(v - x) <= 1)), t = `계획 FL${l.join(' → ')}`;
  return bad.length ? { txt: `${t} · 이 표에 없는 고도`, st: 'no' } : { txt: `${t} 일치`, st: 'ok' };
}

/** 카드 조건: f 이 FIR에서만 · seq [A, B]를 이 순서로 지날 때만 · into [지점, 나라] 그 지점에서 그 나라 FIR로 들어갈 때만 */
function pick(c, r, wp, eto) {
  if (c.f && !c.f.includes(r.icao)) return null;
  let fls = null;
  if (c.seq) {
    const a = wp.findIndex(w => w.name === c.seq[0]), b = wp.findIndex((w, i) => i > a && w.name === c.seq[1]); if (a < 0 || b < 0) return null;
    fls = wp.slice(a + 1, b + 1).map(w => w.fl);
  }
  if (c.into) { const w = wp.find(x => x.name === c.into[0]); if (!w || r.first || c.into[1] !== r.st || Math.abs(eto(w.cum) - r.t) > 10 * MIN) return null; fls = [w.fl]; }
  return { ...c, plan: c.lev && fls ? plan(c.lev, fls) : null };
}

/** 로그온: st ok 시각 있음 · off 운용시간 밖 · na 대상 아님 · none 자료 없음 */
function logon(l, r, awys, etd) {
  if (!l) return { st: 'none' };
  if (!l.a) return { st: 'na', txt: '일부 구역 · 항로만' };
  if (l.awy && !l.awy.some(a => awys.has(a))) return { st: 'na', txt: '계획 항로는 대상 아님' };
  if (l.h) { // 운용시간(UTC): FIR에 있는 동안 운용하는지
    const day = Math.floor(r.t / DAY) * DAY, m = s => (+s.slice(0, 2) * 60 + +s.slice(2)) * MIN;
    const ws = [-1, 0, 1].map(d => [day + d * DAY + m(l.h[0]), day + d * DAY + m(l.h[1])]), w = ws.find(([a, b]) => a <= r.out && b >= r.t);
    if (!w) return { st: 'off', txt: '운용시간 밖' };
    if (w[0] > r.t) return { st: 'ok', open: w[0] };
  }
  if (r.first) return { st: 'ok', txt: '이륙 전' };
  if (!l.b) return { st: 'ok', txt: '진입 전 미리' };
  const a = r.t - l.b[0] * MIN, b = r.t - l.b[1] * MIN;
  return b <= etd ? { st: 'ok', txt: '이륙 전' } : { st: 'ok', from: Math.max(a, etd), to: b };
}

/** 지나는 순서대로 [{icao, name, st, state, t, out, first, last, cards, em, log, lg}] · 카드 묶음에 없는 FIR은 state가 null */
export function enrouteList(fir, ofp, ctx) {
  const own = (ofp.pkgFirs || [])[0], wp = (ofp.wpts || []).filter(w => w.name && Number.isFinite(w.cum));
  const l = Object.entries(ctx.firWin || {}).filter(([k]) => k === own || (ofp.eet || []).some(e => e.fir === k)).map(([icao, w]) => ({ icao, t: w[0][0], out: w[w.length - 1][1], wins: w })).sort((a, b) => a.t - b.t);
  l.forEach((r, i) => {
    r.first = i === 0 && r.t <= ctx.etd + MIN; r.last = i === l.length - 1;
    const f = fir?.firs?.[r.icao], s = f && fir.states[f.st]; r.name = f?.name || ''; r.st = f?.st || ''; r.state = s || null;
    r.todo = f ? null : ['', ...Object.keys(fir?.todo || {})].filter(p => p && r.icao.startsWith(p)).sort((a, b) => b.length - a.length).map(p => fir.todo[p])[0] || null;
    const near = t => { const w = wp.reduce((m, x) => !m || Math.abs(ctx.eto(x.cum) - t) < Math.abs(ctx.eto(m.cum) - t) ? x : m, null); return w && Math.abs(ctx.eto(w.cum) - t) <= 3 * MIN && !/ 경계$/.test(w.name) ? w.name : ''; };
    r.in = r.first ? ofp.dep : near(r.t); r.to = r.last ? ofp.dest : near(r.wins[0][1]);
    if (!s || s.none) { r.cards = []; r.em = []; r.lg = { st: 'none' }; return; }
    r.cards = s.cards.map(c => pick(c, r, wp, ctx.eto)).filter(Boolean); r.em = s.em.map(c => pick(c, r, wp, ctx.eto)).filter(Boolean);
    const inFir = new Set(wp.filter(w => w.fir === r.icao).map(w => w.name)), awys = new Set(Object.entries(ctx.awySeg || {}).filter(([, g]) => g.some(x => x.names.slice(1).some(n => inFir.has(n)))).map(([a]) => a));
    r.log = f.log || null; r.lg = logon(f.log, r, awys, ctx.etd);
  });
  return l;
}

/** 매뉴얼을 뽑은 날부터 비행일(또는 오늘 중 늦은 날)까지 며칠인지 */
export const manualAge = (asof, t, now = Date.now()) => Math.floor((Math.max(t ?? 0, now) - Date.parse(asof)) / DAY);
