// notice.js — OFP "DISPATCH RELEASE INFORMATION" 페이지의 "FLIGHT SPECIAL NOTICE" 항목
// 업로드한 OFP마다 새로 읽는다. 아는 형식만 우리말로 요약하고, 나머지는 원문만 보여준다(추측하지 않음)

const HEAD = /^\s*(\d{1,2})\s*\.\s*FLIGHT\s+SPECIAL\s+(NOTICES?|NOTES?)\b/i;  // "2. FLIGHT SPECIAL NOTICE"
const MELHEAD = /^\s*\d{1,2}\s*\.\s*MEL\s*\/\s*CDL\s+ITEMS?\b/i;
const STOP = /\*\*\* ATTENTION \*\*\*|WEATHER BRIEFING/;
const NIL = /^\s*-?\s*(NIL|NONE|N\/A)\s*$/i;
const NEG = /\b(DO NOT|DON'T|NOT (AVBL|AVAILABLE|ALLOWED|PERMITTED|REQUEST)|CANCEL(L?ED)?|NO LONGER)\b/; // 부정문이면 규칙 요약을 쓰지 않는다
const n = s => +s.replace(/,/g, '');
const words = s => s.trim().split(/\s+/).filter(w => w && !/^(DCT|DIRECT|THEN)$/.test(w));

/** 연속한 낱말 b가 a 안에 그대로 있는지 */
const hasSeq = (a, b) => b.length > 0 && a.some((_, i) => b.every((w, k) => a[i + k] === w));

// 항목 하나 분류. tx: 줄바꿈을 이어 붙인 원문
function classify(tx, ofp) {
  if (/^RECORD ALTIMETERS? FOR RVSM\b/i.test(tx)) return { kind: 'rvsm', common: true };
  if (/ATS FPL/i.test(tx) && /MAY DIFFER/i.test(tx) && /COPY OF ATS FPL/i.test(tx)) return { kind: 'fpl', common: true };
  if (/^ROUTE FUEL CONSUMPTION STATISTICS/i.test(tx)) {
    const m = /MEAN\/\s*(-?[\d,]+)\s*(LBS?|KGS?)\s*,\s*90% STAT\/\s*(-?[\d,]+)\s*\w+\s*,\s*99% STAT\/\s*(-?[\d,]+)/i.exec(tx);
    if (m) return { kind: 'stat', mean: m[1], p90: m[3], p99: m[4], unit: m[2] };
  }
  if (NEG.test(tx)) return { kind: 'other' };
  const rq = [...tx.matchAll(/\bREQUEST\s+([A-Z][A-Z0-9]{1,10})\s+(?:DIRECT|DCT)(?:\s+TO)?\s+([A-Z][A-Z0-9]{1,10})\b(?:\s+INSTEAD\s+OF\s+([A-Z0-9 ]+?)(?=\s+TO\s+(?:THE\s+)?ATC\b|\s*[.,(]|$))?/g)];
  // 직항 요청이 하나뿐일 때만 요약한다 (괄호 안 대안 등 다른 DIRECT가 남으면 원문 확인으로)
  if (rq.length === 1 && !/\b(DIRECT|DCT)\b/.test(tx.replace(rq[0][0], ''))) {
    const [, from, to, inst] = rq[0], old = inst ? words(inst) : null;
    const co = /COORDINATED WITH (?:THE )?([A-Z ]+?)(?= FOR\b|\s*[.,]|$)/.exec(tx);
    return { kind: 'route', from, to, old, inPlan: old && ofp.item15 ? hasSeq(words(ofp.item15).map(w => w.split('/')[0]), old) : null,
      coord: co ? co[1] : null, traffic: /DEPENDING ON TRAFFIC/.test(tx) };
  }
  const fr = /TOTAL FUEL QUANTITY IS WITHIN\s+([\d,]+)\s*(LB|KG)S?\s*~\s*([\d,]+)\s*(LB|KG)S?/.exec(tx), ck = /CHECK\s+([\d,]+)\s*(LB|KG)S?\s+IN THE CENTER TANK/.exec(tx);
  if (fr && ck && fr[2] === fr[4] && ck[2] === fr[2]) return { kind: 'ctank', lo: n(fr[1]), hi: n(fr[3]), unit: fr[2], ctr: n(ck[1]), lcc: /IF NOT,?\s+(PLZ|PLEASE)?\s*INFORM LCC THE AMOUNT OF FUEL IN EACH WING AND CENTER TANK/.test(tx) };
  const sec = /REPORT SECURITY STATUS TO ATC AT ([A-Z]{2,5})\b/.exec(tx);
  if (sec) {
    const c = /REPORTING CONTENT\s*:\s*([^.]+)\./.exec(tx), a = /ENTRY INTO (\S+)/.exec(tx);
    return { kind: 'sec', fix: sec[1], area: a ? a[1] : null, content: c ? c[1].trim() : null, notams: [...new Set(tx.match(/\b[A-Z]\d{4}\/\d{2}\b/g) || [])] };
  }
  return { kind: 'other' };
}

export function parseNotice(T, ofp = {}) {
  const r = { ok: false, items: [], warnings: [], raw: [] };
  const di = T.findIndex(t => /DISPATCH RELEASE INFORMATION/.test(t));
  const hi = T.findIndex((t, i) => i >= Math.max(di, 0) && HEAD.test(t));
  if (hi < 0) { r.warnings.push('DISPATCH RELEASE INFORMATION 페이지에서 "FLIGHT SPECIAL NOTICE" 항목을 찾지 못했습니다.'); return r; }
  // 끝: MEL / CDL ITEMS 머리 → 없으면 다음 번호 머리 → 날씨 쪽 앞
  let stop = T.findIndex((t, i) => i > hi && STOP.test(t)); if (stop < 0) stop = Math.min(T.length, hi + 120);
  let end = T.findIndex((t, i) => i > hi && i < stop && MELHEAD.test(t));
  if (end < 0) { const nx = new RegExp(`^\\s*${+HEAD.exec(T[hi])[1] + 1}\\s*\\.\\s+[A-Z]`); end = T.findIndex((t, i) => i > hi && i < stop && nx.test(t)); }
  if (end < 0) end = stop;
  r.raw = T.slice(hi, end);
  for (const t of T.slice(hi + 1, end)) {
    const s = t.trim(); if (!s || /^[-_=]+$/.test(s)) continue;
    if (NIL.test(s)) continue;
    // 새 항목: "- …" 또는 한 줄 전체가 "// … //"인 머리 (앞 항목에 이어 적힌 별도 공지)
    if (/^-\s*\S/.test(s) || /^\/\/.*\/\/$/.test(s) || !r.items.length) r.items.push({ lines: [s] });
    else r.items[r.items.length - 1].lines.push(s);
  }
  for (const it of r.items) {
    it.text = it.lines.join(' ').replace(/^-\s*/, '').replace(/\s+/g, ' ');
    Object.assign(it, classify(it.text, ofp));
  }
  r.special = r.items.filter(i => !i.common);
  r.common = r.items.filter(i => i.common);
  r.ok = true;
  return r;
}

/** BLOCK(blk: FUEL & LOAD에서 바꾼 값, 없으면 OFP RAMP OUT)과 센터 탱크 확인 범위 비교. 단위가 다르거나 값이 없으면 null */
export function blockVsRange(it, fu, blk = null) {
  if (!fu || !fu.ramp || fu.unit !== it.unit) return null;
  const v = (blk ?? fu.ramp.f) * fu.unitBase;
  return { v, st: v < it.lo ? 'below' : v > it.hi ? 'above' : 'in', d: v < it.lo ? it.lo - v : v > it.hi ? v - it.hi : 0 };
}
