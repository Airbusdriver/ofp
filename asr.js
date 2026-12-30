// ASR(Air Safety Report) 도구에 넘길 OFP 값. OFP에 없는 값은 비워 둔다(추측하지 않음)
import { distNM } from './core.js';
import { airName } from './airnames.js';

const hm = t => new Date(t).toISOString().slice(11, 16).replace(':', '');
const ap = ic => ic ? [ic, airName(ic)?.iata].filter(Boolean).join(' / ') : '';

// 편명은 회사 양식에 맞춰 IATA 코드로 (KAL0436 → KE436, AAR541 → OZ541). 다른 항공사는 OFP 표기 그대로
export function asrFlight(f) {
  const m = /^(KAL|AAR)0*(\d+[A-Z]*)$/.exec(f || '');
  return m ? (m[1] === 'KAL' ? 'KE' : 'OZ') + m[2] : f || '';
}

// takeoff: 입력한 이륙시간(ms). 없으면 null — 계획 ETD로는 위치·고도를 만들지 않는다
export function asrOfp({ ofp, ctx, pax, reg, type, takeoff }) {
  const std = ofp.etd ?? null, sta = std != null && ofp.flightMin > 0 ? std + ofp.flightMin * 60000 : null, v = {};
  const put = (k, x) => { if (x != null && x !== '') v[k] = String(x); };
  put('date', std != null ? new Date(std).toISOString().slice(0, 10) : null);
  put('flt', asrFlight(ofp.flight)); put('reg', reg); put('type', type);
  put('dep', ap(ofp.dep)); put('dest', ap(ofp.dest));
  put('std', std != null ? hm(std) : null); put('sta', sta != null ? hm(sta) : null);
  // F/C/V/Y: OFP에는 V가 없다. 세 등급을 모두 읽었을 때만 채운다
  const c = n => (pax?.cls || []).find(x => x.c === n), [F, C, Y] = ['FIRST', 'BUSINESS', 'ECONOMY'].map(c);
  if (F && C && Y) { put('seat', [F.cap, C.cap, 0, Y.cap].join('/')); put('pax', [F.n, C.n, 0, Y.n].join('/')); }
  let d = 0, prev = null; const pts = [];
  for (const p of ctx.pts || []) { // d = 앞 지점에서의 거리(NM). 누적시간이 없는 지점은 거리만 더한다
    if (prev) d += distNM([prev.lat, prev.lon], [p.lat, p.lon]);
    prev = p;
    if (Number.isFinite(p.cum)) { pts.push({ n: p.name, c: p.cum, d: Math.round(d * 10) / 10, fl: Number.isFinite(p.fl) ? p.fl : null }); d = 0; }
  }
  return { key: [ofp.flight, ofp.date, ofp.dep, ofp.dest].join('|'), label: `${v.flt || ''} ${ofp.dep || ''}→${ofp.dest || ''}`.trim(), v, takeoff: takeoff ?? null, ref: std ?? ctx.etd ?? null, pts };
}
