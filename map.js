// map.js — "지도" 탭용 데이터 만들기 (화면은 map-view.js)
// 항로 지점·좌표는 OFP navlog에서, NOTAM 도형(원·다각형·선·점)은 core.js analyze()가 읽은 좌표에서 가져온다.
// 모든 값은 업로드한 OFP마다 새로 만든다 (특정 편명·노선에 고정된 값 없음). 좌표가 없는 것은 그리지 않는다.
import { AIRPORTS, interpGC, distNM, fmtZ } from './core.js';
import { APT_COORDS } from './aptcoords.js';

export const unwrapTo = (lon, ref) => lon + 360 * Math.round((ref - lon) / 360); // ref 기준 ±180° 안으로 옮김 (날짜변경선 통과 항로용)

export function buildMap(R, opts = {}) { // opts.edto = EDTO 교체공항 ICAO 목록(EDTO 탭에서 읽은 값)
  const { ctx, notams, ofp } = R;
  const warnings = [];

  // 1) 항로 지점 — 경도를 이어서 펼쳐(날짜변경선을 넘어도 끊기지 않게) 둔다
  const pts = [];
  let prev = null;
  for (const p of ctx.pts || []) {
    if (!isFinite(p.lat) || !isFinite(p.lon)) continue;
    const lon = prev == null ? p.lon : unwrapTo(p.lon, prev);
    prev = lon;
    pts.push({ name: p.name, lat: p.lat, lon, cum: p.cum, fl: p.fl ?? null, fir: p.fir || null, bdry: !!p.isFirBdry, eto: ctx.eto ? ctx.eto(p.cum) : null });
  }
  if (pts.length < 2) warnings.push('항로 좌표를 읽지 못했습니다. NOTAM 도형만 표시합니다.');
  const meanLon = pts.length ? pts.reduce((s, p) => s + p.lon, 0) / pts.length : 0;

  // 2) 항로 선 — 지점 사이를 대권으로 이어 그린다 (긴 구간이 휘어 보이도록 60NM 간격)
  const line = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], A = [a.lat, a.lon], B = [b.lat, b.lon];
    const n = Math.max(1, Math.ceil(distNM(A, B) / 60));
    for (let k = 0; k < n; k++) { const q = interpGC(A, B, k / n); line.push([q[0], unwrapTo(q[1], k === 0 ? a.lon : line[line.length - 1][1])]); }
  }
  if (pts.length) line.push([pts[pts.length - 1].lat, pts[pts.length - 1].lon]);

  // 3) 공항 — 출발·도착·교체. 좌표는 항법기록 첫·끝 지점(없으면 기본 공항표)에서 가져온다. 좌표를 모르면 그리지 않는다
  const airports = [];
  const addAp = (icao, role, lat, lon) => {
    if (!icao || airports.some(a => a.icao === icao)) return;
    if (lat == null && (AIRPORTS[icao] || APT_COORDS[icao])) [lat, lon] = AIRPORTS[icao] || APT_COORDS[icao];
    if (lat == null) { warnings.push(`${icao} 공항 좌표를 알 수 없어 지도에 표시하지 않았습니다.`); return; }
    const cnt = { rel: 0, rev: 0, exc: 0 };
    for (const n of notams) if (n.sectIcao === icao && (n.sect === 'DEP' || n.sect === 'DEST' || n.sect === 'ALTN')) cnt[n.a.status === 'relevant' ? 'rel' : n.a.status === 'review' ? 'rev' : 'exc']++;
    airports.push({ icao, role, lat, lon: unwrapTo(lon, meanLon), cnt });
  };
  const first = pts[0], last = pts[pts.length - 1];
  addAp(ofp.dep, 'DEP', first && first.name === ofp.dep ? first.lat : null, first && first.name === ofp.dep ? first.lon : null);
  addAp(ofp.dest, 'DEST', last && last.name === ofp.dest ? last.lat : null, last && last.name === ofp.dest ? last.lon : null);
  if (ofp.altn) addAp(ofp.altn, 'ALTN', null, null);

  // 3b) 그 밖의 공항 — REFILE · ERA · 3% ERA · EDTO 교체. 좌표는 확인해 둔 AIRPORTS → OurAirports 확장표(APT_COORDS) 순으로 찾고,
  //     어느 쪽에도 없으면 추측하지 않고 그리지 않으며 경고에 이름을 적는다. 출발·도착·교체와 같은 공항은 그 공항에 역할만 덧붙인다
  const ROLE_KO = { REFILE: 'REFILE', ERA3: ofp.era3Pct ? `${ofp.era3Pct} ERA` : '3% ERA', ERA: 'ERA', EDTO: 'EDTO 교체' };
  const want = new Map();
  const addWant = (list, role) => { for (const ic of list || []) { if (!/^[A-Z]{4}$/.test(ic)) continue; if (!want.has(ic)) want.set(ic, []); if (!want.get(ic).includes(role)) want.get(ic).push(role); } };
  addWant(ofp.refile, 'REFILE'); addWant(ofp.era3, 'ERA3'); addWant(ofp.era, 'ERA'); addWant(opts.edto, 'EDTO');
  if (!['refile', 'era3', 'era'].some(k => (ofp[k] || []).length)) // 목록 줄이 없는 양식이면 섹션 머리 순서로
    for (const sc of R.sections || []) if (sc.type === 'REFILE' || sc.type === 'ERA') addWant([sc.icao], sc.type === 'REFILE' ? 'REFILE' : sc.pct ? 'ERA3' : 'ERA');
  const extra = [], missing = [];
  for (const [icao, roles] of want) {
    const main = airports.find(a => a.icao === icao);
    if (main) { main.also = roles.map(r => ROLE_KO[r]); continue; }
    const c = AIRPORTS[icao] || APT_COORDS[icao];
    if (!c) { missing.push(icao); continue; }
    const cnt = { rel: 0, rev: 0, exc: 0 };
    for (const n of notams) if (n.sectIcao === icao && (n.sect === 'REFILE' || n.sect === 'ERA')) cnt[n.a.status === 'relevant' ? 'rel' : n.a.status === 'review' ? 'rev' : 'exc']++;
    const sec = (R.sections || []).find(sc => sc.icao === icao);
    extra.push({ icao, roles: roles.map(r => ROLE_KO[r]), name: sec && sec.name ? sec.name.split(',')[0] : '', lat: c[0], lon: unwrapTo(c[1], meanLon), cnt });
  }
  if (missing.length) warnings.push(`REFILE·ERA·EDTO 공항 중 좌표표에 없는 ${missing.length}곳은 지도에 표시하지 않았습니다: ${missing.join(' ')}`);

  // 4) NOTAM 도형 — FIR·항로 NOTAM에서 읽은 좌표만. 상태(관련/검토/제외)는 목록과 같은 판정을 그대로 쓴다
  const shapes = [];
  const fixPts = ps => { let p0 = meanLon; return ps.map(([la, lo]) => { const x = unwrapTo(lo, p0); p0 = x; return [la, x]; }); };
  for (const n of notams) {
    if (n.sect !== 'FIR' && n.sect !== 'ENR') continue;
    (n.a.shapes || []).forEach((s, si) => {
      const near = s.nearIdx != null ? ctx.route[s.nearIdx] : null;
      const base = { id: `${n.key}#${si}`, key: n.key, notamId: n.id, loc: n.loc, status: n.a.status, minNM: s.minNM ?? null, eto: near && ctx.eto ? ctx.eto(near.cum) : null, nearName: near ? ctx.pts[near.near]?.name || '' : '' };
      if (s.type === 'circle') shapes.push({ ...base, type: 'circle', c: [s.c[0], unwrapTo(s.c[1], meanLon)], r: s.r });
      else if (s.type === 'point') shapes.push({ ...base, type: 'point', c: [s.c[0], unwrapTo(s.c[1], meanLon)] });
      else if (s.type === 'polygon' || s.type === 'line') shapes.push({ ...base, type: s.type, pts: fixPts(s.pts) });
    });
  }
  // 4b) 좌표가 없는 NOTAM — 본문의 지점·항로 이름이 navlog와 맞은 것은 그 지점(고리)·항로 구간(점선)으로 표시한다. navlog에 없는 이름은 그리지 않고 unresolved에 적는다
  const idxOf = nm => pts.findIndex(p => p.name === nm);
  const legLine = (i, j) => { const out = []; for (let k = i; k < j; k++) { const a = pts[k], b = pts[k + 1], A = [a.lat, a.lon], B = [b.lat, b.lon], n = Math.max(1, Math.ceil(distNM(A, B) / 60)); for (let q = 0; q < n; q++) { const g = interpGC(A, B, q / n); out.push([g[0], unwrapTo(g[1], q === 0 ? a.lon : out[out.length - 1][1])]); } } out.push([pts[j].lat, pts[j].lon]); return out; };
  let noShape = 0;
  for (const n of notams) {
    if ((n.sect !== 'FIR' && n.sect !== 'ENR') || n.a.status === 'excluded' || (n.a.shapes || []).length) continue;
    const marks = [], segs = [], names = [], unresolved = [], seenM = new Set(), seenS = new Set();
    for (const h of n.a.hits || []) {
      if (h.kind === '지점' || h.kind === '항행시설') {
        const nm = String(h.id).replace(/\(.*$/, ''), i = idxOf(nm);
        if (i < 0) { if (!unresolved.includes(nm)) unresolved.push(nm); continue; }
        if (seenM.has(nm)) continue; seenM.add(nm); marks.push({ name: nm, c: [pts[i].lat, pts[i].lon] }); names.push(nm);
      } else if (h.kind === '항로' && h.seg) {
        const [a, b] = h.seg.split('-'), ia = idxOf(a), ib = idxOf(b), key = h.id + ':' + h.seg;
        if (ia < 0 || ib < 0 || ia === ib) { const lbl = `${String(h.id).replace(/\(.*$/, '')} ${h.seg}`; if (!unresolved.includes(lbl)) unresolved.push(lbl); continue; }
        if (seenS.has(key)) continue; seenS.add(key);
        segs.push({ id: String(h.id).replace(/\(.*$/, ''), from: a, to: b, pts: legLine(Math.min(ia, ib), Math.max(ia, ib)) }); names.push(`${String(h.id).replace(/\(.*$/, '')} ${a}-${b}`);
      }
    }
    if (!marks.length && !segs.length) { noShape++; continue; }
    const first = [...marks.map(m => idxOf(m.name)), ...segs.map(s => Math.min(idxOf(s.from), idxOf(s.to)))].filter(i => i >= 0).sort((x, y) => x - y)[0];
    shapes.push({ id: `${n.key}#n`, key: n.key, notamId: n.id, loc: n.loc, status: n.a.status, type: 'named', marks, segs, names, unresolved, minNM: null, eto: first != null && ctx.eto ? ctx.eto(pts[first].cum) : null, nearName: first != null ? pts[first].name : '' });
  }

  // 5) 처음 화면 범위 — 항로와 공항만 (멀리 떨어진 NOTAM 도형이 화면을 끌고 가지 않게)
  const fit = [...pts, ...airports].map(p => [p.lat, p.lon]);
  return { pts, line, airports, extra, shapes, noShape, meanLon, fit, warnings, etd: ctx.etd, eta: ctx.eta, z: t => (t == null ? '----' : fmtZ(t, false)) };
}
