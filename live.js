// live.js — 지도 탭 항공기 위치 계산 (화면은 live-view.js)
// - 기본은 OFP 시간 추정: 이륙 시각(또는 통과 기록 ATO)에서 흐른 시간을 navlog 누적시간에 맞춰 대권으로 잇는다. 네트워크·GPS가 필요 없다
// - 모든 시각은 UTC ms. 저장·화면과 무관한 순수 계산만 둔다
import { distNM, interpGC } from './core.js';
import { unwrapTo } from './map.js';

const MIN = 60000, D = Math.PI / 180;
export const GPS_STALE = 20000;    // 이 시간 동안 좌표가 없으면 유실
export const GPS_MAX_ACC = 2000;   // m. 이보다 부정확하면(기지국·Wi-Fi 추정 등) 쓰지 않는다
const OFF_ROUTE = 100;             // NM. 항로에서 이만큼 벗어나면 다음 지점·잔여시간을 계산하지 않는다

/** 초기 방위각(진북 0~360). 거의 같은 점이면 null */
export function bearing(a, b) {
  if (distNM(a, b) < 0.05) return null;
  const p = a[0] * D, q = b[0] * D, dl = (b[1] - a[1]) * D;
  return (Math.atan2(Math.sin(dl) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(dl)) / D + 360) % 360;
}

/** 지도 지점 → 추적용 항로. 누적시간이 빠진 지점은 앞뒤 지점 사이 거리 비율로 채운다. 채울 수 없으면 null */
export function buildTrack(pts) {
  const T = (pts || []).map((p, i) => ({ i, name: p.name, lat: p.lat, lon: p.lon, cum: Number.isFinite(p.cum) ? p.cum : null }));
  if (T.length < 2 || T[0].cum == null || T[T.length - 1].cum == null) return null;
  for (let a = 0; a < T.length - 1;) {
    let b = a + 1; while (T[b].cum == null) b++;
    if (b > a + 1) {
      const d = [0]; for (let k = a + 1; k <= b; k++) d.push(d[d.length - 1] + distNM([T[k - 1].lat, T[k - 1].lon], [T[k].lat, T[k].lon]));
      const all = d[d.length - 1];
      for (let k = a + 1; k < b; k++) { T[k].cum = T[a].cum + (T[b].cum - T[a].cum) * (all > 0 ? d[k - a] / all : (k - a) / (b - a)); T[k].filled = true; }
    }
    a = b;
  }
  for (let k = 1; k < T.length; k++) if (T[k].cum < T[k - 1].cum) return null; // 시간이 거꾸로 가면 믿을 수 없다
  return T[T.length - 1].cum > T[0].cum ? T : null;
}

/** 항로 위 누적시간 c의 자리: 위치·방위·직전/다음 지점 */
export function atCum(T, c) {
  const n = T.length - 1;
  let i = 0; while (i < n - 1 && T[i + 1].cum <= c) i++;
  const a = T[i], b = T[i + 1], span = b.cum - a.cum, f = span > 0 ? Math.min(1, Math.max(0, (c - a.cum) / span)) : 0;
  const A = [a.lat, a.lon], B = [b.lat, b.lon], q = interpGC(A, B, f), pos = [q[0], unwrapTo(q[1], a.lon)];
  // 방위: 다음 지점 방향. 지점 위에 있으면 그 구간이 끝나는 방향, 구간 길이가 0이면 앞뒤에서 찾는다
  let hdg = f < 1 ? bearing(pos, B) : null;
  for (let k = i; hdg == null && k >= 0; k--) { const r = bearing([T[k + 1].lat, T[k + 1].lon], [T[k].lat, T[k].lon]); if (r != null) hdg = (r + 180) % 360; }
  for (let k = i; hdg == null && k < n; k++) hdg = bearing([T[k].lat, T[k].lon], [T[k + 1].lat, T[k + 1].lon]);
  return { lat: pos[0], lon: pos[1], hdg, from: i, to: i + 1 };
}

/** 기준점: 통과 기록이 있으면 그것, 없으면 이륙. 둘 다 없으면 null → {t, cum} */
export const baseOf = (T, takeoff, ato) => ato ? { t: ato.t, cum: T[ato.i].cum } : takeoff != null ? { t: takeoff, cum: T[0].cum } : null;

/** OFP 시간 추정 위치. 기준점이 없으면 null */
export function estimate(T, base, now) {
  if (!T || !base) return null;
  const c = base.cum + (now - base.t) / MIN, end = T[T.length - 1].cum, st = c < T[0].cum ? 'pre' : c >= end ? 'arr' : 'enr';
  return { ...atCum(T, Math.min(end, Math.max(T[0].cum, c))), cum: c, st };
}

/** GPS 좌표에서 가장 가까운 항로 위 자리. 같은 거리면 추정 진행(c0)에 가까운 쪽 → {cum, off(NM), lon(지도용으로 펼친 경도)} */
export function project(T, lat, lon, c0 = null) {
  let best = null;
  const see = (cum, la, lo) => { const off = distNM([lat, lon], [la, lo]), s = off + (c0 == null ? 0 : Math.min(5, Math.abs(cum - c0) / 60)); if (!best || s < best.s) best = { s, off, cum, ref: lo }; };
  for (let i = 0; i < T.length - 1; i++) {
    const a = T[i], b = T[i + 1], A = [a.lat, a.lon], B = [b.lat, b.lon], n = Math.min(400, Math.max(1, Math.ceil(distNM(A, B) / 5)));
    for (let k = 0; k <= n; k++) { const q = interpGC(A, B, k / n); see(a.cum + (b.cum - a.cum) * k / n, q[0], unwrapTo(q[1], a.lon)); }
  }
  return { cum: best.cum, off: best.off, lon: unwrapTo(lon, best.ref), on: best.off <= OFF_ROUTE };
}

/** UTC HHMM → 기준 시각(ref)에 가장 가까운 날짜의 ms. 형식이 틀리면 null */
export function nearHHMM(v, ref) {
  if (!/^\d{4}$/.test(v) || +v.slice(0, 2) > 23 || +v.slice(2) > 59) return null;
  const day = 86400000, t = Math.floor(ref / day) * day + (+v.slice(0, 2) * 60 + +v.slice(2)) * MIN;
  return t + day * Math.round((ref - t) / day);
}

/** 통과 기록 검사. exp: 그 지점의 예상 통과 시각 → {err} 거절 | {ask} 한 번 더 확인 | {} */
export function checkAto(t, exp, takeoff, now) {
  if (t == null) return { err: '시각은 UTC 네 자리(HHMM)로 넣으세요.' };
  if (t > now + MIN) return { err: '아직 지나지 않은 시각입니다.' };
  if (takeoff != null && t <= takeoff) return { err: '이륙 시각보다 빠릅니다.' };
  const d = Math.round(Math.abs(t - exp) / MIN);
  return d > 30 ? { ask: `예상보다 ${d}분 ${t > exp ? '늦습니다' : '빠릅니다'}. 맞으면 한 번 더 누르세요.` } : {};
}

/** GPS 수신값 → 쓸 수 있는 좌표. 방위가 없으면 이전 좌표에서 계산한다(0.1NM 넘게 움직였을 때만) */
export function takeFix(pos, prev, now) {
  const c = pos && pos.coords; if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude) || Math.abs(c.latitude) > 90) return null;
  if (Number.isFinite(c.accuracy) && c.accuracy > GPS_MAX_ACC) return null;
  const ts = Number(pos.timestamp), age = now - ts; if (Number.isFinite(ts) && age > GPS_STALE && age < 86400000) return null; // 오래된 저장 좌표
  const p = [c.latitude, c.longitude];
  if (prev && now - prev.t > 10 * MIN) prev = null;
  let hdg = Number.isFinite(c.heading) && c.heading >= 0 ? c.heading % 360 : null, from = p;
  if (hdg == null && prev) { if (distNM(prev.from, p) >= 0.1) hdg = bearing(prev.from, p); else { hdg = prev.hdg; from = prev.from; } }
  return { lat: p[0], lon: p[1], hdg, from, t: now };
}
