// secy.js — 대한항공 OFP NOTAM 패키지의 'SECY / SECURITY INFORMATION' (회사 보안 공지) 읽기
// 원문 줄바꿈을 이어 붙여 시행기간·공항별 보안 경보 단계(ALERT 1~5)·단계별 대응 조치를 뽑는다.
// OFP에 적힌 내용만 쓰고, 읽지 못한 부분은 비워 둔다(추측하지 않음).

export const ALERT_NAMES = { 5: 'LOW', 4: 'MODERATE', 3: 'SUBSTANTIAL', 2: 'SEVERE', 1: 'CRITICAL' };

/** 줄바꿈으로 끊긴 문장 잇기: 번호·글머리·<머리>로 시작하는 줄만 새 줄로 둔다 */
export function joinLines(lines) {
  const out = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) continue;
    if (/^-{6,}$/.test(t)) { out.push('---'); continue; }
    const prev = out[out.length - 1];
    const newItem = /^(\d+[.)]\s|\d+\)|-\s|<|>>>|---)/.test(t) || /^-[A-Z]/.test(t) && !(prev || '').endsWith('-');
    if (prev == null || newItem || prev === '---') { out.push(t.replace(/\s{2,}/g, ' ')); continue; }
    out[out.length - 1] = prev.endsWith('-') && !/\s-$/.test(prev) ? prev + t : `${prev} ${t}`;
    out[out.length - 1] = out[out.length - 1].replace(/\s{2,}/g, ' ');
  }
  return out;
}

const lvList = s => [...s.matchAll(/\d/g)].map(m => +m[0]).filter(n => n >= 1 && n <= 5);

/** SECY NOTAM 하나를 구조로 읽기 */
export function parseSecy(n) {
  const L = joinLines(n.lines || String(n.raw || '').split('\n'));
  const r = { key: n.key, id: n.id, loc: n.loc, name: n.sectName, start: n.start, end: n.end, startTxt: n.startTxt, endTxt: n.endTxt,
    lines: L, period: '', stations: [], nil: [], application: '', measures: [], intro: [] };
  let cur = null;
  for (const t of L) {
    let m;
    if ((m = /EFFECTIVE PERIOD\s*:\s*(.+)$/.exec(t))) { r.period = m[1].trim(); continue; }
    if ((m = /^(?:\d+[.)]\s*)?APPLICATION\s*:\s*(.+)$/.exec(t))) { r.application = m[1].trim(); continue; }
    if ((m = /^(?:\d+\)\s*)?ALERT\s+([\d,\s]+?)\s+ARE\s+(?:CURRENTLY\s+)?NIL/.exec(t))) { r.nil.push(...lvList(m[1])); continue; }
    if ((m = /^(?:\d+\)\s*)?ALERT\s+([\d,\s]+?)\s*-\s*(.+)$/.exec(t))) {
      const who = m[2].trim();
      const codes = (who.match(/\b[A-Z]{3,4}\b/g) || []).filter(c => !/^(ALL|AND|THE|FOR|STATIONS?)$/.test(c));
      for (const lv of lvList(m[1])) r.stations.push({ lv, who, all: /\bALL\s+STATIONS\b/.test(who), codes });
      continue;
    }
    if ((m = /^<\s*(.+?)\s*COUNTER-?\s*MEASURES\s*>$/.exec(t))) {
      cur = { title: m[1].trim(), lvs: [...m[1].matchAll(/ALERT\s+(\d)/g)].map(x => +x[1]), items: [] };
      r.measures.push(cur); continue;
    }
    if (cur && /^-\s*/.test(t)) { cur.items.push(t.replace(/^-\s*/, '')); continue; }
    if (cur && cur.items.length && !/^<|^---/.test(t)) { cur.items[cur.items.length - 1] += ' ' + t; continue; }
    if (/^<</.test(t)) { r.heading = t.replace(/^<<\s*|\s*>>$/g, ''); continue; }
    if (!r.measures.length && !/^>>>|^---$/.test(t) && !/^\d+[.)]\s*(RELATED STATIONS|EFFECTIVE PERIOD|ALERT LEVELS BY STATION)/.test(t)) r.intro.push(t);
  }
  const rel = /RELATED STATIONS\s*:\s*(.+)$/.exec(L.join('\n').replace(/\n/g, ' ').match(/RELATED STATIONS\s*:\s*[^0-9]+/)?.[0] || '');
  r.related = rel ? rel[1].trim() : '';
  r.ok = r.stations.length > 0 || r.measures.length > 0;
  return r;
}

/** 공항(ICAO/IATA)에 적용되는 경보 단계: 공항을 직접 적은 단계가 우선, 없으면 ALL STATIONS 단계 */
export function levelFor(r, icao, iata) {
  if (!r || !icao) return null;
  const hit = r.stations.find(s => s.codes.includes(icao) || (iata && s.codes.includes(iata)));
  if (hit) return { lv: hit.lv, by: hit.who };
  const all = r.stations.find(s => s.all);
  return all ? { lv: all.lv, by: all.who } : null;
}
