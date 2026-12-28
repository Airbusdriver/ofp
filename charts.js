// charts.js — OFP에 그림으로 들어 있는 기상 차트 판독 (DOM 없음, 모두 기기 안에서 계산)
//  · ASC  : FL180~450 난류 예상도 (MOD / MOD~SEV / SEV, 위경도 2° 칸)
//  · CROSS: 항로 수직 단면도 (VWS 등치선, 트로포포즈 별표, 비행 고도선)
// 업로드한 OFP마다 그림에서 새로 읽는다 (특정 편명·노선에 고정된 값 없음).
// 판독한 위치를 navlog 항로와 대조해 맞지 않으면 결과를 내지 않는다(ok:false) — 추측해서 채우지 않는다.
import { interpGC, distNM } from './core.js';
import { SR_LIMIT } from './sr.js';

export const CHART_W = 1848; // 판독 기준 가로 픽셀 (WNI 차트 원본 크기)
export const ASC_KO = ['', 'MOD', 'MOD~SEV', 'SEV'];
const STEP_NM = 2;

/* ---------- 쪽 찾기: 차트 쪽에는 글자가 "a s c", "c ro s s" + 쪽 번호만 있다 ---------- */
export function chartKind(lines) {
  if (!lines.length || lines.length > 4) return null;
  const s = lines.filter(t => !/^Page\s*-?\s*\d+/i.test(t)).join('').replace(/\s+/g, '').toLowerCase();
  const m = /^(asc|cross)\d*$/.exec(s);
  return m ? m[1] : null;
}

// 쪽 글자가 지워진 PDF(다시 저장·인쇄한 파일 등): 글자가 거의 없는 쪽만 그림을 보고 가린다
export function maybeChart(lines) {
  const s = lines.filter(t => !/^Page\s*-?\s*\d+/i.test(t)).join('').replace(/\s+/g, '').toLowerCase();
  return s.length <= 12 && !/^(wintem|sigwx)\d*$/.test(s);
}
export function guessKind(img) {
  const { width: W, height: H } = img; if (H < 1100) return null;
  const cls = classify(img); let dark = 0, mag = 0;
  for (let y = 4; y < 66; y += 3) for (let x = 4; x < 1000; x += 5) if (cls[y * W + x] === C.DARK) dark++;
  if (dark > 21 * 200 * 0.6) return 'asc'; // 왼쪽 위 검은 제목 띠
  for (let x = BX.x0; x < BX.x1; x += 4) for (let y = BX.y530; y < BX.y0; y++) if (cls[y * W + x] === C.MAG) { mag++; break; }
  return mag > 250 ? 'cross' : null; // 자홍색 비행 고도선
}

/* ---------- 항로: navlog 구간(좌표 포함) → 대권 누적거리 + 2NM 간격 표본 ---------- */
const unwrap = (lon, ref) => lon + 360 * Math.round((ref - lon) / 360);
export function buildTrack(legs, dep) {
  const pts = [];
  if (dep && isFinite(dep.lat)) pts.push({ name: dep.name, lat: dep.lat, lon: dep.lon, min: 0, d: 0, fl: null, sr: null });
  for (const l of legs) {
    if (l.lat == null || l.lon == null) continue;
    const p = pts[pts.length - 1];
    const lon = p ? unwrap(l.lon, p.lon) : l.lon;
    pts.push({ name: l.to, lat: l.lat, lon, min: l.cum, d: p ? p.d + distNM([p.lat, p.lon], [l.lat, lon]) : 0, fl: l.fl, sr: l.sr, wind: l.wind });
  }
  const s = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil((b.d - a.d) / STEP_NM));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const f = k / n, q = interpGC([a.lat, a.lon], [b.lat, b.lon], f);
      s.push({ d: a.d + (b.d - a.d) * f, min: a.min + (b.min - a.min) * f, lat: q[0], lon: unwrap(q[1], a.lon), leg: i, f });
    }
  }
  return { pts, s, total: pts.length ? pts[pts.length - 1].d : 0 };
}

/* ---------- 색 분류 ---------- */
const C = { NONE: 0, CYAN: 1, YEL: 2, RED: 3, GRN: 4, MAG: 5, DARK: 6 };
function classify(img) {
  const { data, width, height } = img, out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (r < 75 && g < 75 && b < 95) out[i] = C.DARK;
    else if (b > 150 && r < 110 && g < 110) out[i] = C.DARK; // 항로 파란 선
    else if (r < 150 && g > 185 && b > 185) out[i] = C.CYAN;
    else if (r > 200 && g > 205 && r - g < 32 && b < 140) out[i] = C.YEL; // 주황 공항 글자(RKSI 등)는 제외
    else if (r > 200 && g < 100 && b < 100) out[i] = C.RED;
    else if (g > 190 && r < 130 && b < 130) out[i] = C.GRN;
    else if (r > 160 && g < 150 && b - g > 28 && r - b > 25) out[i] = C.MAG;
  }
  return out;
}

/* ================= ASC (난류 지도, 메르카토르) ================= */
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;

// 옅은 회색 위경도선 위치
function gridLines(img, x0, x1, y0, y1, vertical) {
  const { data, width } = img, A = vertical ? [x0, x1] : [y0, y1], B = vertical ? [y0, y1] : [x0, x1], fr = [];
  for (let a = A[0]; a < A[1]; a++) {
    let n = 0, tot = 0;
    for (let b = B[0]; b < B[1]; b += 2) {
      const p = 4 * (vertical ? b * width + a : a * width + b), r = data[p], g = data[p + 1], bl = data[p + 2];
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
      if (mx - mn > 14) continue; // 색칠된 곳은 빼고 센다
      tot++; if (mn > 190 && mx < 240) n++;
    }
    fr.push(tot > 40 ? n / tot : 0);
  }
  const out = [];
  for (let i = 0; i < fr.length; i++) {
    if (fr[i] < 0.45) continue;
    let j = i, w = 0, m = 0; while (j < fr.length && fr[j] >= 0.45) { w += fr[j]; m += fr[j] * j; j++; }
    if (j - i <= 8) out.push(A[0] + m / w);
    i = j;
  }
  return out;
}

export function readAsc(img, track) {
  const bad = why => ({ ok: false, why });
  if (!track.s.length) return bad('항로 좌표 없음');
  const cls = classify(img), { width: W, height: H } = img;
  // 지도 아래 테두리(검은 가로줄)
  let yb = 0;
  for (let y = Math.floor(H * 0.5); y < H; y++) { let n = 0; for (let x = 0; x < W; x += 4) if (cls[y * W + x] === C.DARK) n++; if (n > W / 4 * 0.85) yb = y; }
  if (!yb) return bad('지도 테두리를 찾지 못함');
  const vx = gridLines(img, 4, W - 4, 90, yb - 4, true), hy = gridLines(img, 4, W - 4, 74, yb - 4, false);
  if (vx.length < 3 || hy.length < 2) return bad('위경도선을 찾지 못함');
  // 세로선 간격 = 경도 10°
  const gaps = vx.slice(1).map((v, i) => v - vx[i]).sort((a, b) => a - b), g0 = gaps[Math.floor(gaps.length / 2)];
  let sx = 0, n = 0; const k0 = vx.map(v => Math.round((v - vx[0]) / g0));
  { const m = vx.length, mk = k0.reduce((a, b) => a + b) / m, mv = vx.reduce((a, b) => a + b) / m; let u = 0; vx.forEach((v, i) => { u += (k0[i] - mk) * (v - mv); n += (k0[i] - mk) ** 2; }); sx = u / n; }
  if (vx.some((v, i) => Math.abs(v - vx[0] - k0[i] * sx) > 5)) return bad('경도선 간격이 고르지 않음');
  const ppd = sx / 10; // 경도 1°당 픽셀
  // 가로선(위도 10° 간격): 첫 줄이 몇 도인지 메르카토르 간격으로 정한다. 세로 배율은 가로와 조금 다르다(두 양식 모두 약 0.97)
  let best = null;
  for (let L = 80; L - 10 * (hy.length - 1) >= -70; L -= 10) {
    const m = hy.map((_, i) => merc(L - 10 * i)), am = m.reduce((a, b) => a + b) / m.length, ay = hy.reduce((a, b) => a + b) / m.length;
    let u = 0, v = 0; hy.forEach((y, i) => { u += (m[i] - am) * (y - ay); v += (m[i] - am) ** 2; });
    const sc = -u / v, y0 = ay + sc * am, e = Math.max(...hy.map((y, i) => Math.abs(y - (y0 - sc * m[i]))));
    if (sc / ppd > 0.85 && sc / ppd < 1.15 && (!best || e < best.e)) best = { e, y0, sc };
  }
  if (!best || best.e > 3) return bad('위도선이 메르카토르 간격과 맞지 않음');
  // 경도 원점: 항로가 그려진 검은 삼각형·파란 선과 가장 잘 겹치는 10° 배수
  const Y = lat => best.y0 - best.sc * merc(lat);
  const near = (x, y) => { x = Math.round(x); y = Math.round(y); for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x + dx, Q = y + dy; if (X >= 0 && X < W && Q >= 0 && Q < yb && cls[Q * W + X] === C.DARK) return true; } return false; };
  const cand = [];
  for (let k = -54; k <= 54; k++) {
    let hit = 0, tot = 0;
    for (let i = 0; i < track.s.length; i += 4) { const q = track.s[i], x = vx[0] + (q.lon - k * 10) * ppd, y = Y(q.lat); tot++; if (x >= 0 && x < W && y >= 0 && y < yb && near(x, y)) hit++; }
    cand.push({ k, f: hit / tot });
  }
  cand.sort((a, b) => b.f - a.f);
  if (cand[0].f < 0.85) return bad(`항로가 지도와 맞지 않음(${Math.round(cand[0].f * 100)}%)`);
  const X = lon => vx[0] + (lon - cand[0].k * 10) * ppd;
  // 2°×2° 칸마다 색으로 강도 판정 (테두리 제외한 안쪽)
  const memo = new Map();
  const cell = (la, lo) => {
    const key = la + ',' + lo; if (memo.has(key)) return memo.get(key);
    const x0 = X(lo), x1 = X(lo + 2), y0 = Y(la + 2), y1 = Y(la), mx = (x1 - x0) * 0.16, my = (y1 - y0) * 0.14;
    const c = [0, 0, 0, 0]; let tot = 0;
    for (let y = Math.max(0, Math.ceil(y0 + my)); y < Math.min(yb, y1 - my); y++) for (let x = Math.max(0, Math.ceil(x0 + mx)); x < Math.min(W, x1 - mx); x++) { const v = cls[y * W + x]; if (v === C.DARK) continue; tot++; if (v >= 1 && v <= 3) c[v]++; }
    let sev = 0; if (tot > 30) { const j = c.indexOf(Math.max(...c)); if (c[j] / tot > 0.035) sev = j; }
    else sev = null; // 글자·항로에 가려 판단 불가
    memo.set(key, sev); return sev;
  };
  const sev = track.s.map(q => cell(Math.floor(q.lat / 2) * 2, Math.floor(q.lon / 2) * 2));
  return { ok: true, sev, fit: cand[0].f, crop: [0, 0, W, yb + 2], xy: track.s.map(q => [Math.round(X(q.lon)), Math.round(Y(q.lat))]) };
}

/* ================= CROSS (수직 단면도) ================= */
// 두 양식 확인(아시아나·대한항공 동일): 항로 x 108~1688, FL530 y161 ~ FL50 y1002 (FL에 비례)
const BX = { x0: 108, x1: 1688, y530: 161, y0: 1091, y50: 1002 };
const PXFL = (BX.y0 - BX.y530) / 530;
export const flOf = y => (BX.y0 - y) / PXFL;

function components(mask, w, h, want) { // 4-연결 성분
  const id = new Int32Array(w * h), list = [null], st = [];
  for (let i = 0; i < id.length; i++) {
    if (id[i] || !want(mask[i])) continue;
    const c = { n: 0, x0: w, x1: 0, y0: h, y1: 0, sx: 0, sy: 0, id: list.length }; list.push(c); st.push(i); id[i] = c.id;
    while (st.length) {
      const p = st.pop(), x = p % w, y = (p - x) / w;
      c.n++; c.sx += x; c.sy += y; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      if (x > 0 && !id[p - 1] && want(mask[p - 1])) { id[p - 1] = c.id; st.push(p - 1); }
      if (x < w - 1 && !id[p + 1] && want(mask[p + 1])) { id[p + 1] = c.id; st.push(p + 1); }
      if (y > 0 && !id[p - w] && want(mask[p - w])) { id[p - w] = c.id; st.push(p - w); }
      if (y < h - 1 && !id[p + w] && want(mask[p + w])) { id[p + w] = c.id; st.push(p + w); }
    }
  }
  return { id, list };
}

// 등치선(col) → 구역별 값. 반환 id: 픽셀별 구역 번호, lv: 구역 → {v, amb}
function levels(col, w, h, r) {
  const wall = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = col[y * w + x]; if (!c) continue; for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) for (let X = Math.max(0, x - r); X <= Math.min(w - 1, x + r); X++) wall[Y * w + X] = c; }
  const { id, list } = components(wall, w, h, v => v === 0);
  const big = list.filter(c => c && c.n >= 60).sort((a, b) => b.n - a.n), ok = new Set(big.map(c => c.id)), lv = new Map(), zones = [];
  if (!big.length) return { id, lv, zones };
  // 구역을 벽 속으로 넓힌다: 색 선 위에서는 멈추고, 두 구역이 만난 곳을 이웃으로 기록
  let q = []; for (let i = 0; i < id.length; i++) if (id[i]) { if (ok.has(id[i])) q.push(i); else id[i] = 0; }
  const adj = new Map(), meet = (a, b, c) => { if (a === b || !a || !b) return; const k = a < b ? a * 65536 + b : b * 65536 + a; const o = adj.get(k) || { a, b, n: 0, c: {} }; o.n++; o.c[c] = (o.c[c] || 0) + 1; adj.set(k, o); };
  const src = Int32Array.from(id); // 선 색을 지나 번진 영역(이웃 판정용)
  while (q.length) {
    const nx = [];
    for (const p of q) { const x = p % w, y = (p - x) / w; for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const n = Y * w + X; if (!src[n]) { src[n] = src[p]; if (!col[n]) id[n] = id[p]; else id[n] = -src[p]; nx.push(n); } else if (src[n] !== src[p]) meet(src[p], src[n], col[n] || col[p] || wall[n] || wall[p]); } }
    q = nx;
  }
  lv.set(big[0].id, { v: 0, amb: false });
  for (let ch = true; ch;) {
    ch = false;
    for (const e of [...adj.values()].sort((a, b) => b.n - a.n)) for (const [p, t] of [[e.a, e.b], [e.b, e.a]]) {
      if (e.n < 6 || !lv.has(p) || lv.has(t)) continue;
      const c = +Object.keys(e.c).sort((m, n) => e.c[n] - e.c[m])[0], P = lv.get(p);
      // 초록 안의 초록은 9 이상일 수도, 6 미만으로 줄어든 곳일 수도 있어 '6 안팎'(amb)으로 둔다
      lv.set(t, c === C.RED ? { v: 15, amb: false } : c === C.YEL ? { v: 12, amb: false } : P.v === 0 ? { v: 6, amb: false } : { v: 6, amb: true });
      ch = true;
    }
  }
  for (const c of big) { const L = lv.get(c.id); if (L && L.v && !L.amb) zones.push({ v: L.v, x0: Math.max(0, c.x0 - r), x1: Math.min(w - 1, c.x1 + r), y0: Math.max(0, c.y0 - r), y1: Math.min(h - 1, c.y1 + r) }); }
  return { id, lv, zones };
}

export function readCross(img, track) {
  const bad = why => ({ ok: false, why });
  if (!track.s.length || !track.total) return bad('항로 좌표 없음');
  const { width: W, height: H } = img; if (H < 1100) return bad('그림 크기가 다름');
  const cls = classify(img);
  // 비행 고도선(자홍색): 열마다 y
  const py = new Float32Array(W).fill(NaN);
  for (let x = BX.x0; x <= BX.x1; x++) { // 열마다 가장 긴 자홍 줄 하나만 쓴다
    let bn = 0, bs = 0, n = 0, t = 0;
    for (let y = BX.y530; y <= BX.y0 + 1; y++) if (y <= BX.y0 && cls[y * W + x] === C.MAG) { n++; t += y; } else { if (n > bn) { bn = n; bs = t; } n = t = 0; }
    if (bn >= 2) py[x] = bs / bn;
  }
  { // 앞뒤 40열의 가운데 값에서 크게 벗어난 열은 버린다 (기온선·글자 근처 오인)
    const src = Float32Array.from(py);
    for (let x = BX.x0; x <= BX.x1; x++) { if (isNaN(src[x])) continue; const v = []; for (let k = Math.max(BX.x0, x - 40); k <= Math.min(BX.x1, x + 40); k++) if (!isNaN(src[k])) v.push(src[k]); v.sort((a, b) => a - b); const lo = v[Math.floor(v.length * 0.1)], hi = v[Math.floor(v.length * 0.9)]; if (src[x] < lo - 12 || src[x] > hi + 12 && x > BX.x0 + 60 && x < BX.x1 - 60) py[x] = NaN; }
  }
  const seen = []; for (let x = BX.x0; x <= BX.x1; x++) if (!isNaN(py[x])) seen.push(x);
  if (seen.length < 300) return bad('비행 고도선을 찾지 못함');
  for (let i = 1; i < seen.length; i++) { const a = seen[i - 1], b = seen[i]; for (let x = a + 1; x < b; x++) py[x] = py[a] + (py[b] - py[a]) * (x - a) / (b - a); }
  // 방향: 출발이 왼쪽/오른쪽인 두 경우 중 navlog 순항고도와 삼각형 위치가 잘 맞는 쪽
  const tri = []; // 고도선 위 검은 삼각형 중심 x
  { let run = 0, s = 0; for (let x = BX.x0; x <= BX.x1 + 1; x++) { let dk = 0; const y = Math.round(py[x]); if (y > 0) for (let q = y - 5; q <= y + 5; q++) if (cls[q * W + x] === C.DARK) dk++; if (dk >= 5) { run++; s += x; } else { if (run >= 4 && run <= 20) tri.push(s / run); run = 0; s = 0; } } }
  const test = dir => {
    const X = d => dir > 0 ? BX.x0 + (BX.x1 - BX.x0) * d / track.total : BX.x1 - (BX.x1 - BX.x0) * d / track.total;
    let ok = 0, n = 0;
    for (const p of track.pts) { if (p.fl == null) continue; const y = py[Math.max(BX.x0, Math.min(BX.x1, Math.round(X(p.d))))]; n++; if (Math.abs(flOf(y) - p.fl) <= 8) ok++; }
    const xs = track.pts.map(p => X(p.d)); let e = 0; for (const t of tri) e += Math.min(12, Math.min(...xs.map(v => Math.abs(v - t))));
    return { dir, X, lvl: n ? ok / n : 0, terr: tri.length ? e / tri.length : 99 };
  };
  const A = test(1), B = test(-1);
  const pick = Math.abs(A.lvl - B.lvl) > 0.12 ? (A.lvl > B.lvl ? A : B) : (A.terr <= B.terr ? A : B);
  if (pick.lvl < 0.8 || pick.terr > 5) return bad(`단면도 고도선이 navlog와 맞지 않음(고도 ${Math.round(pick.lvl * 100)}%)`);

  // VWS 등치선: 틀 안쪽만 잘라 선을 벽으로 보고 구역을 나눈다
  const w = BX.x1 - BX.x0 + 1, h = BX.y50 - BX.y530 + 1, at = (x, y) => cls[(y + BX.y530) * W + x + BX.x0];
  const col = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = at(x, y); if (v === C.GRN || v === C.YEL || v === C.RED) col[y * w + x] = v; }
  // 트로포포즈 별(작은 빨간 덩어리)은 등치선에서 따로 뺀다. 깃발·선에 갈라진 별은 2픽셀 넓혀 한 덩어리로 본다. 틀 가장자리의 별도 읽는다
  const tropo = [], M = 12, rw = w + 2 * M, red = new Uint8Array(rw * h), fat = new Uint8Array(rw * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < rw; x++) {
    const p = 4 * ((y + BX.y530) * W + x + BX.x0 - M), r = img.data[p], g = img.data[p + 1], b = img.data[p + 2];
    if (!(r > 195 && g < 120 && b < 120 && r - g > 95 && Math.abs(g - b) < 45)) continue;
    red[y * rw + x] = 1; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < rw && Y < h) fat[Y * rw + X] = 1; }
  }
  const rb = components(fat, rw, h, v => v > 0);
  for (const c of rb.list) {
    if (!c || c.x1 - c.x0 > 28 || c.y1 - c.y0 > 28) continue;
    let n = 0, sx = 0, sy = 0; for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (rb.id[y * rw + x] === c.id && red[y * rw + x]) { n++; sx += x; sy += y; }
    if (n < 28 || c.x1 - c.x0 < 9 || c.y1 - c.y0 < 9) continue;
    tropo.push({ x: Math.max(BX.x0, Math.min(BX.x1, sx / n + BX.x0 - M)), y: sy / n + BX.y530 });
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (x >= M && x - M < w && col[y * w + x - M] === C.RED) col[y * w + x - M] = 0;
  }
  // 바람 깃발·삼각형에 가려 끊긴 곳을 잇기 위해 선을 r픽셀 두껍게 한 벽으로 구역을 나눈 뒤, 구역을 다시 선까지 넓힌다.
  // 얇은 구역은 r이 크면 사라지므로 여러 r의 결과를 합친다
  const passes = [2, 5, 8, 11].map(r => levels(col, w, h, r));
  const lvAt = (x, y) => {
    x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return null;
    let b = null; for (const P of passes) { const L = P.lv.get(P.id[y * w + x]); if (L && L.v && (!b || L.v > b.v)) b = L; } return b;
  };
  const tol = Math.round(5 * PXFL), reach = Math.round(40 * PXFL);
  const xy = [], vws = track.s.map(q => {
    const x = pick.X(q.d), y = py[Math.max(BX.x0, Math.min(BX.x1, Math.round(x)))]; xy.push([Math.round(x), Math.round(y)]);
    let v = 0, amb = false, up = null, dn = null;
    for (let k = 0; k <= reach; k++) for (const sg of k ? [-1, 1] : [1]) {
      const L = lvAt(x - BX.x0, y + sg * k - BX.y530); if (!L || !L.v) continue;
      if (k <= tol) { if (L.v > v) { v = L.v; amb = L.amb; } }
      else if (sg < 0 && up == null) up = Math.round(k / PXFL); else if (sg > 0 && dn == null) dn = Math.round(k / PXFL);
    }
    return { v, amb, up, dn, fl: Math.round(flOf(y)) };
  });
  // 표본 3개(약 6NM)보다 짧은 VWS 조각은 판독 잡음으로 보고 버린다
  for (let i = 0; i < vws.length;) { if (!vws[i].v) { i++; continue; } let j = i; while (j < vws.length && vws[j].v) j++; if (j - i < 3) for (let k = i; k < j; k++) vws[k].v = 0; i = j; }
  const dOf = x => pick.dir > 0 ? (x - BX.x0) / (BX.x1 - BX.x0) * track.total : (BX.x1 - x) / (BX.x1 - BX.x0) * track.total;
  const zb = [];
  for (const P of passes) for (const z of P.zones) {
    const ov = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    if (!zb.some(o => o.v === z.v && ov(o, z) > 0.5 * Math.min((o.x1 - o.x0) * (o.y1 - o.y0), (z.x1 - z.x0) * (z.y1 - z.y0)))) zb.push(z);
  }
  const zones = zb.map(c => {
    const a = dOf(c.x0 + BX.x0), b = dOf(c.x1 + BX.x0);
    return { v: c.v, d0: Math.max(0, Math.min(a, b)), d1: Math.min(track.total, Math.max(a, b)), fl1: Math.round(flOf(c.y0 + BX.y530) / 5) * 5, fl0: Math.round(flOf(c.y1 + BX.y530) / 5) * 5, base: c.y1 >= h - 4 };
  }).sort((a, b) => a.d0 - b.d0);
  const trop = tropo.map(t => ({ d: Math.max(0, Math.min(track.total, dOf(t.x))), fl: Math.round(flOf(t.y) / 5) * 5 })).sort((a, b) => a.d - b.d);
  return { ok: true, dir: pick.dir, fit: pick.lvl, terr: pick.terr, vws, zones, trop, crop: [0, 0, W, Math.min(H, 1230)], xy };
}

/* ================= 합치기 ================= */
export function analyzeCharts(imgs, legs, dep) {
  const track = buildTrack(legs, dep);
  const A = imgs.filter(i => i.kind === 'asc').map(i => ({ p: i.p, r: safe(() => readAsc(i.img, track)) }));
  const X = imgs.filter(i => i.kind === 'cross').map(i => ({ p: i.p, r: safe(() => readCross(i.img, track)) }));
  return { track, asc: A, cross: X };
}
const safe = f => { try { return f(); } catch (e) { console.error(e); return { ok: false, why: '판독 오류' }; } };

// 구간 묶기: 표본 배열에서 같은 값이 이어지는 곳
function runs(track, val) {
  const out = []; let cur = null;
  track.s.forEach((q, i) => { const v = val(i); if (v && cur && cur.v === v) cur.i1 = i; else { cur = v ? { v, i0: i, i1: i } : null; if (cur) out.push(cur); } });
  return out;
}
export const inSr = (track, i) => { const p = track.pts[track.s[i].leg]; return p && p.sr != null && p.sr >= SR_LIMIT ? p.sr : 0; };

// 지점 이름: 가까운 지점이면 이름만, 아니면 "이전+거리"
export function posName(track, i) {
  const q = track.s[i], a = track.pts[q.leg - 1], b = track.pts[q.leg], da = q.d - a.d, db = b.d - q.d;
  if (da <= 5) return a.name; if (db <= 5) return b.name;
  return da <= db ? `${a.name}+${Math.round(da)}NM` : `${b.name}-${Math.round(db)}NM`;
}

export function overlap(ch) {
  const { track } = ch, n = track.s.length, asc = new Array(n).fill(0), vws = new Array(n).fill(0), amb = new Array(n).fill(false);
  const a = ch.asc.filter(x => x.r.ok), c = ch.cross.filter(x => x.r.ok);
  for (const x of a) x.r.sev.forEach((v, i) => { if (v > asc[i]) asc[i] = v; });
  for (const x of c) x.r.vws.forEach((v, i) => { if (v.v > vws[i]) { vws[i] = v.v; amb[i] = v.amb; } });
  const sr = track.s.map((_, i) => inSr(track, i));
  const cnt = i => (sr[i] ? 1 : 0) + (asc[i] ? 1 : 0) + (vws[i] ? 1 : 0);
  // 겹침: 셋 중 둘 이상이 같은 곳. 요소 구성이 바뀌어도 이어지면 한 구간으로 묶는다
  const segs = runs(track, i => cnt(i) >= 2 ? 1 : 0).map(s => {
    const max = arr => arr.slice(s.i0, s.i1 + 1).reduce((m, v) => Math.max(m, v), 0);
    let lvl = 0; for (let i = s.i0; i <= s.i1; i++) lvl = Math.max(lvl, cnt(i));
    const tri = runs(track, i => i >= s.i0 && i <= s.i1 && cnt(i) === 3 ? 1 : 0);
    return { tri, i0: s.i0, i1: s.i1, sr: max(sr), asc: max(asc), vws: max(vws), amb: amb.slice(s.i0, s.i1 + 1).some(Boolean), n: lvl, nm: Math.round(track.s[s.i1].d - track.s[s.i0].d) };
  }).filter(s => s.nm >= 4);
  return { sr, asc, vws, amb, segs, hasAsc: a.length > 0, hasCross: c.length > 0,
    ascRuns: runs(track, i => asc[i]), vwsRuns: runs(track, i => vws[i]), srRuns: runs(track, i => sr[i] ? 1 : 0) };
}
