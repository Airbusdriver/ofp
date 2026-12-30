// 출발·도착 공항의 COMPANY RADIO — OFP NOTAM 패키지의 공항 머리 아래 "2. COMPANY RADIO : 129.35 …" 줄
// 콜사인·주파수는 OFP에 적힌 글자 그대로 쓴다. 없는 값은 채우지 않는다.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HDR = /^\[(?:\d+%\s*)?([A-Z]+)\]\s*([A-Z]{4})\b/;
const RADIO = /^(?:\d+\.\s*)?COMPANY (?:RADIO|FREQ(?:UENCY)?)\s*:\s*(.*)$/;
// 다음 항목이 시작되는 줄(기호로 시작하는 분류 머리, 번호, NOTAM 머리, 쪽 번호, 패키지 머리·끝, NOTAM 없음)
const STOP = /^(?:[^A-Z0-9(]|\d+\.\s|\d{2}[A-Z]{3}\d{2} \d{2}:\d{2}|Page \d|END OF |SEE THE SAME|SECY\s*\/|(?:[A-Z]+ ){0,3}NOTAM PACKAGE \d)/;
const FREQ = /(?<![\d.])(1[1-3]\d\.\d{1,3})(?![\d.])\s*(?:MHZ\b)?/gi; // VHF 118~136 MHz

// "129.35 ASIANA INCHEON/…" → [{freq, call}]. 주파수 앞뒤 글자를 나눌 수 없으면 list를 비우고 원문(raw)만 남긴다
export function splitRadio(raw) {
  const s = raw.replace(/\bnull\b/gi, ' ').replace(/\s+/g, ' ').trim(), m = [...s.matchAll(FREQ)];
  const tidy = x => x.replace(/^[\s,/:;-]+|[\s,/:;-]+$/g, '');
  if (!m.length) return { raw: s, list: [] };
  if (m.length === 1) return { raw: s, list: [{ freq: m[0][1], call: tidy(s.slice(0, m[0].index) + ' ' + s.slice(m[0].index + m[0][0].length)).replace(/\s+/g, ' ') }] };
  if (tidy(s.slice(0, m[0].index))) return { raw: s, list: [] };
  return { raw: s, list: m.map((x, i) => ({ freq: x[1], call: tidy(s.slice(x.index + x[0].length, m[i + 1] ? m[i + 1].index : s.length)) })) };
}

function radioOf(T, type, icao) {
  const at = T.map((t, i) => [HDR.exec(t), i]).filter(([m]) => m && m[2] === icao);
  at.sort((a, b) => (b[0][1] === type) - (a[0][1] === type)); // 출발·도착 머리 먼저, 없으면 같은 공항의 다른 머리
  for (const [, h] of at) {
    for (let i = h + 1; i < T.length && !/^[^A-Z0-9(]/.test(T[i]) && !/^END OF /.test(T[i]); i++) {
      const m = RADIO.exec(T[i]); if (!m) continue;
      let s = m[1];
      for (let k = i + 1; k < T.length && k <= i + 2 && /[/,&]$/.test(s) && !STOP.test(T[k]); k++) // 구분 기호로 끝난 줄만 다음 줄로 잇는다
        s += ' ' + T[k];
      return splitRadio(s);
    }
  }
  return null;
}

// 회사 공지(COAD) 가운데 회사 무선 교신을 다룬 것 (예: 비상시에만 교신, 다른 콜사인)
const CO_TALK = /\bCO\.? ?RADIO\b|COMPANY (?:RADIO|FREQ)|CALL ?SIGN|(?:DO NOT|NOT) CONTACT|DEP\/ARR REPORT/i;

export function parseCoFreq(T, ofp, notams = []) {
  return [['출발', 'DEP', ofp.dep], ['도착', 'DEST', ofp.dest]].filter(x => x[2]).map(([lbl, type, icao]) => ({
    lbl, icao, radio: radioOf(T, type, icao),
    coad: notams.filter(n => n.coad && n.sect === type && n.sectIcao === icao && CO_TALK.test(n.raw)).map(n => ({ id: n.id, key: n.key, raw: n.raw })),
  }));
}

export function renderCoFreq(C, notams = []) {
  if (!C || !C.length) return '';
  const st = new Map(notams.map(n => [n.key, n.a && n.a.status]));
  return `<div class="cofreq">${C.map(a => {
    const r = a.radio;
    const v = !r || !r.raw ? '<span class="note">OFP에 COMPANY RADIO 없음</span>'
      : r.list.length ? r.list.map(x => `<span class="cfi"><b class="cff">${esc(x.freq)}</b> <span class="cfc">${x.call ? esc(x.call) : '<span class="note">콜사인 없음</span>'}</span></span>`).join('')
      : `<span class="cfc">${esc(r.raw)}</span>`;
    const co = a.coad.filter(n => st.get(n.key) !== 'excluded');
    return `<div class="cfl"><span class="apl">${a.lbl}</span> <b class="apc">${esc(a.icao)}</b> <span class="cft">CO RADIO</span> ${v}${co.length ? `<details class="cfd"><summary>교신 관련 회사 공지 ${co.length}건</summary>${co.map(n => `<pre>${esc(n.id)}\n${esc(n.raw)}</pre>`).join('')}</details>` : ''}</div>`;
  }).join('')}</div>`;
}
