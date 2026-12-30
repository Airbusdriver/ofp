// ASR 도구 계산 (화면과 무관). 시각은 모두 UTC
const DAY = 86400000, p2 = n => String(n).padStart(2, '0');

export const fmtTime = t => { const d = new Date(t); return `${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}`; };

/** '12-30 0812' 또는 '0812' → 기준 시각에 가장 가까운 ms. 읽을 수 없으면 null */
export function readTime(s, ref) {
  const m = /^(?:(\d{1,2})-(\d{1,2})\s+)?(\d{2}):?(\d{2})$/.exec(String(s || '').trim());
  if (!m || +m[3] > 23 || +m[4] > 59 || ref == null) return null;
  const hm = (+m[3] * 60 + +m[4]) * 60000;
  if (!m[1]) { const t = Math.floor(ref / DAY) * DAY + hm; return t + DAY * Math.round((ref - t) / DAY); }
  const y = new Date(ref).getUTCFullYear();
  const c = [y - 1, y, y + 1].map(Y => Date.UTC(Y, m[1] - 1, m[2])).filter(t => new Date(t).getUTCDate() === +m[2] && new Date(t).getUTCMonth() === m[1] - 1);
  return c.length ? c.sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref))[0] + hm : null;
}

/** 그 시각의 OFP 계획 위치·고도. 이륙시간이 없거나 비행 중이 아니면 {} · 상승·강하 구간은 고도를 비운다 */
export function spotAt(o, t) {
  if (!o || o.takeoff == null || t == null || !(o.pts?.length > 1)) return {};
  const P = o.pts, c = (t - o.takeoff) / 60000;
  if (c < P[0].c || c > P[P.length - 1].c) return {};
  let i = 0; while (i < P.length - 2 && P[i + 1].c <= c) i++;
  const a = P[i], b = P[i + 1], f = b.c > a.c ? Math.min(1, (c - a.c) / (b.c - a.c)) : 0, nm = Math.round(b.d * f);
  const r = { pos: f >= 1 || nm >= Math.round(b.d) ? b.n : nm < 1 ? a.n : `${a.n} → ${b.n}, ${a.n}에서 ${nm}NM` };
  if (a.fl != null && b.fl != null) { r.alt = String(b.fl); r.altU = 'FL'; } // navlog의 FL은 앞 지점에서 그 지점까지의 고도
  return r;
}

/** 초안에 넣을 자동 값 (직접 입력이면 없음). edit.time을 고치면 위치·고도도 그 시각으로 다시 계산한다 */
export function autoOf(d) {
  if (d.man) return {};
  const s = { ...(d.ofp?.v || {}) };
  if (d.now != null) s.time = fmtTime(d.now);
  const txt = 'time' in d.edit ? d.edit.time : s.time;
  return { ...s, ...spotAt(d.ofp, txt === s.time && d.now != null ? d.now : readTime(txt, d.ofp?.takeoff ?? d.ofp?.ref)) };
}
export const valOf = (d, auto, k) => k in d.edit ? d.edit[k] : auto[k] ?? '';
export const isBlank = d => d.now == null && !Object.values(d.edit).some(v => String(v).trim());
