// airmap.js — "공항 지도" 탭용 데이터 만들기 (화면은 airmap-view.js)
// 1) 공항 NOTAM 본문에서 활주로·유도로·주기장 폐쇄/제한 문장을 읽는다 (parseSurface)
// 2) airports/<ICAO>.js의 지도 요소와 이름(ref)으로 맞춘다 (buildAirMap)
// 원칙: 읽지 못했거나 지도에서 못 찾은 것은 추측해서 칠하지 않고 missed 목록에 남긴다. 구간을 정확히 못 자르면 전체를 점선(partial)으로 표시한다.

/* ---------- 본문 읽기 ---------- */
const CLOSED = /\b(?:CLSD|CLOSED)\b/;
const VERB = /\b(?:CLSD|CLOSED|NOT PERMITTED|NOT POSS(?:IBLE)?|NOT AVBL|NOT AVAILABLE|NOT IN USED?|LTD TO|LIMITED TO|RESTRICTED)\b/;
const T = '(?:[A-Z]{1,2}\\d{0,3}[A-Z]?)', RW = '(?:\\d{2}[LRC]?(?:\\s?\\/\\s?\\d{2}[LRC]?)?)', ST = '(?:[A-Z]{0,2}\\d{1,3}[A-Z]?)';
const PT = `(?:(?:TWYS?|TAXIWAYS?|RWY|RUNWAY|THR)\\s*)?(?:THR\\s*)?(?:RWY\\s*)?(?:\\d{2}[LRC]?(?:\\/\\d{2}[LRC]?)?|[A-Z]{1,2}\\d{0,3}[A-Z]?)`;
const DIRS = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', N: 'N', S: 'S', E: 'E', W: 'W' };
const NOTREF = new Set(['AT', 'BY', 'DUE', 'TO', 'OF', 'IS', 'ON', 'IN', 'OR', 'NR', 'FM', 'AS', 'BE', 'CL', 'WI', 'NO', 'AD', 'IF', 'UP', 'LT', 'ALL', 'THR', 'BTN', 'INT', 'AND', 'FOR', 'NOT']);
const cleanPt = s => { const thr = /\bTHR\b/.test(s) || /^(?:RWY\s*)?\d{2}[LRC]?$/.test(s.trim()); const v = s.replace(/\b(?:TWYS?|TAXIWAYS?|RWY|RUNWAY|THR)\b/g, '').replace(/^(?:RWY|TWY)/, '').trim(); return (thr && /^\d{2}[LRC]?$/.test(v) ? 'THR' : '') + v; };

// 문장 → 항목들 [{kind:'rwy'|'twy'|'stand', ref, level:'closed'|'limited', seg:null|{t:'btn',a,b}|{t:'side',d,of}, partial, note, sent}]
export function parseSurface(E) {
  const out = [];
  const flat = String(E || '').toUpperCase().replace(/\s+/g, ' ').replace(/\b(RWY|TWY)(?=\d|[A-Z]\d)/g, '$1 ');
  // 여러 단계·구역으로 나뉜 긴 공사 NOTAM은 문장 단위로 읽으면 시기를 놓친다 → 자동으로 칠하지 않는다
  const complex = /\bPHASE\b/.test(flat) || (flat.match(/\b\d{10}\b/g) || []).length > 2;
  if (complex) return { items: [], skipped: [], complex: true, mentions: true };
  const HEAD = '(?:RWYS?|RUNWAYS?|TWYS?|TAXIWAYS?|(?:ACFT |AIRCRAFT )?(?:PARKING )?STANDS?|PRKG PSN|SPOTS?)';
  const sents = flat.split(/\.(?=\s|$|[A-Z])|;|(?=\b\d\. ?(?:TWY|RWY|ACFT STAND|STAND)\b)/)
    // 한 문장에 서술어가 여럿이면 나눈다: "TWY K LGT U/S, TWY N CLSD" · "TWY A CLSD AND TWY B CLSD"
    .flatMap(s => s.split(new RegExp(`(?<=\\b(?:U/S|CLSD|CLOSED|RELOCATED|UNSERVICEABLE|OPEN|AVBL|WIP|REMOVED))\\s*(?:,|AND|-)?\\s*(?=${HEAD}\\b)`)))
    .map(s => s.trim()).filter(Boolean);
  const skipped = []; // 폐쇄 문장에 나왔지만 칠하지 않은 이름 — 화면에 알린다
  for (const s of sents) {
    const vm = VERB.exec(s); if (!vm) continue;
    let subj = s.slice(0, vm.index), after = s.slice(vm.index + vm[0].length);
    let level = CLOSED.test(vm[0]) ? 'closed' : 'limited';
    const notes = [];
    if (/^\s*(?:TO|FOR)\s+(?:ALL\s+)?(?:LANDINGS?|LDG|TKOF|TAKE-?OFF|DEP|ARR|ACFT|AIRCRAFT|TFC|CODE)\b/.test(after) && !/^\s*TO ALL (?:TFC|ACFT|AIRCRAFT)\s*(?:$|DUE)/.test(after)) { level = 'limited'; }
    if (/\bWILL BE\s*$/.test(subj)) notes.push('예정 문구(WILL BE) — 적용 시기 확인');
    if (/\bEXC(?:EPT|L)?\b/.test(flat)) notes.push('예외 조건 있음');
    if (/\b\d{4}\s?-\s?\d{4}\b|\bBTN \d{4}\b/.test(s)) notes.push('본문에 시각이 있음 — 시간 확인');
    // 구간 표현을 표식으로 바꾼다 (대상 이름 목록과 섞이지 않게)
    const segs = [];
    const mark = x => ` <${segs.push(x) - 1}> `;
    const segize = t => t
      .replace(new RegExp(`\\b(?:(?:SEGMENT|SECTION|SEC|PORTION|PART)\\s+)?(?:BTN|BETWEEN)\\s+(${PT})\\s+(?:AND|-|TO)\\s+(${PT})(?![A-Z0-9])`, 'g'), (_, a, b) => mark({ t: 'btn', a: cleanPt(a), b: cleanPt(b) }))
      .replace(new RegExp(`\\b(?:(?:SEGMENT|SECTION|SEC|PORTION|PART)\\s+)?(?:FM|FROM)\\s+(${PT})\\s+(?:TO|TIL|UNTIL)\\s+(${PT})(?![A-Z0-9])`, 'g'), (_, a, b) => mark({ t: 'btn', a: cleanPt(a), b: cleanPt(b) }))
      .replace(new RegExp(`\\b(NORTH|SOUTH|EAST|WEST|[NSEW])\\s+OF\\s+(${PT})(?![A-Z0-9])`, 'g'), (_, d, p) => mark({ t: 'side', d: DIRS[d], of: cleanPt(p) }));
    // 일본식 괄호 구간: "K(BTN B AND B6),C(INT OF E1)" — 정확한 구간으로 읽히지 않으면 원문을 남기고 점선으로
    subj = segize(subj.replace(/\(([^()]*)\)/g, (_, x) => { const t = segize(x).trim(); return /^<\d+>$/.test(t) ? ` ${t} ` : mark({ t: 'text', txt: x.trim() }); }));
    const aSeg = /^\s*<(\d+)>/.exec(segize(after)); // "TWY A CLSD BTN B AND C"
    const headRe = new RegExp(`\\b(RWYS?|RUNWAYS?|TWYS?|TAXIWAYS?|(?:ACFT |AIRCRAFT )?(?:PARKING )?STANDS?|PRKG PSN|PRKG STANDS?|SPOTS?)\\s+(?:(?:NR|NO|NUMBER)S?\\.?\\s*)?`, 'g');
    const heads = [...subj.matchAll(headRe)];
    heads.forEach((h, hi) => {
      const kind = /^(RWY|RUNWAY)/.test(h[1]) ? 'rwy' : /^(TWY|TAXIWAY)/.test(h[1]) ? 'twy' : 'stand';
      const chunk = subj.slice(h.index + h[0].length, hi + 1 < heads.length ? heads[hi + 1].index : subj.length);
      const lead = subj.slice(Math.max(0, h.index - 24), h.index);
      if (/\b(?:VIA|ADJACENT TO|ALONG|ONTO|INTO|USE OF|FACING|CROSSING|NEAR|DUE TO|LGTS? (?:ON|OF)|ACCESS TO|ENTRY TO|EXIT TO|WIP ON)\s+$/.test(lead) && !/USE OF\s+$/.test(lead)) { skipped.push(`${h[1]} ${chunk.replace(/<\d+>/g, '').trim().slice(0, 24)}`); return; }
      const re = new RegExp(`^\\s*(${kind === 'rwy' ? RW : kind === 'twy' ? T : ST})(?![A-Z0-9])(?:\\s*(?:${kind === 'stand' ? '-|' : ''}\\bTHRU\\b)\\s*(${kind === 'rwy' ? 'ZZZ' : '[A-Z]{0,2}\\d{1,3}'})(?![A-Z0-9]))?((?:\\s*<\\d+>)?)`);
      let rest = chunk; const got = [];
      for (;;) {
        const m = re.exec(rest); if (!m || (kind === 'twy' && NOTREF.has(m[1]))) break;
        const sg = /<(\d+)>/.exec(m[3] || ''), seg = sg ? segs[+sg[1]] : null;
        const refs = [m[1].replace(/\s/g, '')];
        if (m[2]) { // "A1 THRU A10", "STAND 101-105"
          const a = /^([A-Z]*)(\d+)$/.exec(refs[0]), z = /^([A-Z]*)(\d+)$/.exec(m[2]);
          if (a && (!z[1] || z[1] === a[1]) && +z[2] > +a[2] && +z[2] - +a[2] <= 60) for (let k = +a[2] + 1; k <= +z[2]; k++) refs.push(a[1] + String(k).padStart(a[2].length, '0'));
          else skipped.push(m[0].trim()); // 범위를 펼치지 못함
        }
        for (const ref of refs) got.push({ kind, ref, level, seg, partial: false, note: '', sent: s });
        rest = rest.slice(m[0].length);
        const sep = /^\s*(?:,\s*AND|,|AND|&|\+|\/|OR)\s*/.exec(rest); if (!sep) break;
        rest = rest.slice(sep[0].length);
      }
      if (!got.length) return;
      // 이름 목록과 동사 사이에 남은 말(예: "B3 M F", "HLDG POINT")은 일부 구간·부속시설이라는 뜻 → 전체를 점선으로
      const left = rest.replace(/<\d+>/g, ' SEG ').replace(/\b(?:IS|ARE|WILL|BE|REMAINS?|AND|THE|WAS|TEMPO|TEMPORARILY|USE|OF|MAY|ALSO|FULLY|ENTIRE|TAXI IN|FOR|LANDING)\b|[(),:&-]/g, ' ').replace(/\s+/g, ' ').trim();
      if (/\b(?:U\/S|DUE|VIA|MUST|SHALL|UNSERVICEABLE|OPEN|AVBL)\b/.test(left)) { skipped.push(`${h[1]} ${got.map(g => g.ref).join(' ')}`); return; }
      const li = got[got.length - 1];
      if (left) { li.partial = true; notes.push(`일부일 수 있음: ${left.replace(/\bSEG\b/g, '구간')}`); }
      if (aSeg && hi === heads.length - 1 && !li.seg) { const sg = [...segs][+aSeg[1]]; got.forEach(g => { if (!g.seg) g.seg = sg; }); }
      out.push(...got);
    });
    for (const o of out) if (o.sent === s && notes.length) o.note = [...new Set(notes)].join(' · ');
  }
  const mentions = VERB.test(flat) && /\b(?:RWYS?|RUNWAYS?|TWYS?|TAXIWAYS?|TLN|TAXILANES?|STANDS?|SPOTS?|PRKG|APN|APRONS?|DE-?ICING PAD)\b/.test(flat);
  return { items: out, skipped, complex: false, mentions };
}

/* ---------- 지도 요소 ---------- */
// airports/<ICAO>.js: 기준점 c에서 동(+x)·북(+y) 방향 0.1m 정수, 첫 점 뒤는 앞 점과의 차이
export function decode(a) { const o = []; let x = 0, y = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / 10, y / 10]); } return o; }
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const densify = (p, st = 5) => { const o = []; for (let i = 0; i + 1 < p.length; i++) { const n = Math.max(1, Math.ceil(D(p[i], p[i + 1]) / st)); for (let k = 0; k < n; k++) o.push([p[i][0] + (p[i + 1][0] - p[i][0]) * k / n, p[i][1] + (p[i + 1][1] - p[i][1]) * k / n]); } o.push(p[p.length - 1]); return o; };
function nearest(A, B) { let best = null; for (const p of A) for (const q of B) { const d = D(p, q); if (!best || d < best.d) best = { d, p, q }; } return best; }
export function prepAirport(raw) {
  const line = l => (l || []).map(e => ({ ref: e.ref || '', p: decode(e.p) }));
  return { ...raw, rwy: line(raw.rwy), twy: line(raw.twy), apron: (raw.apron || []).map(decode), bld: (raw.bld || []).map(decode), stand: (raw.stand || []).map(s => ({ ref: s.ref, x: s.p[0] / 10, y: s.p[1] / 10 })) };
}
const refsOf = e => e.ref.toUpperCase().split(/[;,]/).map(s => s.replace(/\s/g, ''));
const normRwy = r => r.split('/').map(x => x.replace(/^(\d)(?!\d)/, '0$1')).sort().join('/');
const find = (A, kind, ref) => {
  if (kind === 'stand') return A.stand.filter(s => s.ref.toUpperCase().split(/[;,]/).includes(ref));
  if (kind === 'twy') return A.twy.filter(e => refsOf(e).includes(ref));
  const both = ref.includes('/');
  return A.rwy.filter(e => refsOf(e).some(r => both ? normRwy(r) === normRwy(ref) : normRwy(r).split('/').includes(normRwy(ref))));
};
// 활주로 끝점: 번호(방위×10)와 선 방향을 비교해 어느 끝이 그 활주로의 시단인지 정한다
function thr(A, id) {
  const es = find(A, 'rwy', id); if (!es.length) return null;
  const pts = es.flatMap(e => [e.p[0], e.p[e.p.length - 1]]); let far = null;
  for (const a of pts) for (const b of pts) { const d = D(a, b); if (!far || d > far.d) far = { d, a, b }; }
  const h = (Math.atan2(far.b[0] - far.a[0], far.b[1] - far.a[1]) * 180 / Math.PI + 360) % 360, want = parseInt(id, 10) * 10;
  const diff = Math.abs(((h - want + 540) % 360) - 180);
  return diff < 90 ? far.a : far.b;
}
function anchor(A, line, name) { // line 위에서 이름(유도로·시단·활주로)에 가장 가까운 점
  if (name.startsWith('THR')) { const t = thr(A, name.slice(3)); if (!t) return null; const n = nearest(line, [t]); return n && n.d < 400 ? n.p : null; }
  const es = [...find(A, 'twy', name), ...(/^\d{2}/.test(name) ? find(A, 'rwy', name) : [])]; if (!es.length) return null;
  const n = nearest(line, es.flatMap(e => densify(e.p, 10))); return n && n.d < 80 ? n : null;
}
const runs = (lines, keep) => { const o = []; for (const l of lines) { let c = []; for (const p of l) { if (keep(p)) c.push(p); else { if (c.length > 1) o.push(c); c = []; } } if (c.length > 1) o.push(c); } return o; };
function cut(A, els, seg) { // → 잘린 선들 | null(자르지 못함)
  if (seg.t === 'text') return null;
  const lines = els.map(e => densify(e.p)), all = lines.flat();
  if (seg.t === 'btn') {
    const a = anchor(A, all, seg.a), b = anchor(A, all, seg.b); if (!a || !b) return null;
    const p = a.p || a, q = b.p || b, L = D(p, q); if (L < 15) return null;
    const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
    const r = runs(lines, z => { const dx = z[0] - p[0], dy = z[1] - p[1], t = dx * ux + dy * uy, w = Math.abs(dx * uy - dy * ux); return t >= -3 && t <= L + 3 && w < Math.max(60, L * 0.25); });
    return r.length ? r : null;
  }
  const n = anchor(A, all, seg.of); if (!n) return null;
  const o = n.p || n, ax = seg.d === 'N' || seg.d === 'S' ? 1 : 0, sg = seg.d === 'N' || seg.d === 'E' ? 1 : -1;
  const r = runs(lines, z => (z[ax] - o[ax]) * sg >= -2);
  return r.length ? r : null;
}

export const AP_SECTS = ['DEP', 'DEST', 'ALTN', 'REFILE'];
export function airportList(R) { // 이 비행의 출발·도착·교체·REFILE 공항 (중복 없이)
  const o = []; const add = (icao, role) => { if (icao && !o.some(a => a.icao === icao)) o.push({ icao, role }); };
  add(R.ofp.dep, 'DEP'); add(R.ofp.dest, 'DEST'); add(R.ofp.altn, 'ALTN');
  for (const n of R.notams) if (n.sect === 'REFILE') add(n.sectIcao, 'REFILE');
  return o;
}
const cache = new WeakMap();
export function surfaceOf(n) { let v = cache.get(n); if (!v) { v = n.coad ? { items: [], skipped: [], complex: false, mentions: false } : parseSurface(n.E); cache.set(n, v); } return v; }

// A: prepAirport 결과 또는 null(지도 데이터 없음). 반환 {draw:[{key,id,status,level,kind,ref,lines|pt,partial,cutOk,note}], missed:[{key,id,status,why}]}
export function buildAirMap(R, icao, A) {
  const draw = [], missed = [];
  for (const n of R.notams) {
    if (n.sectIcao !== icao || !AP_SECTS.includes(n.sect)) continue;
    const s = surfaceOf(n), base = { key: n.key, id: n.id, status: n.a.status };
    if (!s.items.length) { if (!n.coad && (s.mentions || /RUNWAY$|TAXIWAY|RAMP|APRON/.test(n.cat))) missed.push({ ...base, why: s.complex ? '단계별 공사 NOTAM' : s.mentions ? '문장을 자동으로 읽지 못함' : '폐쇄·제한 문구 없음', weak: !s.complex && !s.mentions }); continue; }
    const no = [];
    const tq = (n.a.notes || []).some(x => /^D\) 시간표/.test(x)) ? '운용 시간(D항)을 해석하지 못함 — 시간대 확인 필요' : '';
    for (const it of s.items) {
      const els = A ? find(A, it.kind, it.ref) : [];
      const nm = `${{ rwy: 'RWY', twy: 'TWY', stand: 'STAND' }[it.kind]} ${it.ref}`;
      if (!els.length) { no.push(nm); continue; }
      const d = { ...base, name: nm, kind: it.kind, ref: it.ref, level: it.level, partial: it.partial, note: [tq, it.note].filter(Boolean).join(' · ') };
      if (it.kind === 'stand') { draw.push({ ...d, pts: els.map(e => [e.x, e.y]) }); continue; }
      let lines = els.map(e => e.p);
      if (it.seg) {
        const c = cut(A, els, it.seg), g = it.seg, tx = g.t === 'text' ? g.txt : g.t === 'btn' ? `${g.a}~${g.b}` : `${g.of} ${{ N: '북', S: '남', E: '동', W: '서' }[g.d]}쪽`;
        if (c) { lines = c; d.note = [`${tx} 구간(지도에서 계산)`, d.note].filter(Boolean).join(' · '); }
        else { d.partial = true; d.note = [`${tx} 구간만 해당 — 지도에서 자르지 못해 전체를 점선으로 표시`, d.note].filter(Boolean).join(' · '); }
      }
      draw.push({ ...d, lines });
    }
    if (s.skipped.length) missed.push({ ...base, why: `이 문구는 칠하지 않음: ${s.skipped.join(', ')}` });
    if (no.length) missed.push({ ...base, why: `${A ? '지도에 없는 이름' : '지도 데이터 없음'}: ${no.join(', ')}` });
  }
  return { draw, missed };
}
