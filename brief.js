// brief.js — 합동 브리핑 대본용 OFP 값 모으기
// 이미 다른 탭 파서가 읽은 값(연료·PAX·MEL·WX·SR)을 재사용하고, 대본에만 필요한 값(기종, 도착지 현지시차, FIR 이름, 디스패치 TURB 문구)만 여기서 읽는다.
// 업로드한 OFP마다 새로 읽는다 (특정 편명·노선 값 없음). OFP에 없는 값은 null로 둔다(추측하지 않음).

export const ALERT_LEVELS = [
  // 브리핑 시트 View 표 기준 — 레벨마다 표에 적힌 조치만 옮김
  { lv: 5, name: 'Green', act: '승무원 보안 브리핑, 비행 전 보안 점검(security check)',
    say: '오늘은 Alert 5 Green으로, 보안 브리핑과 비행 전 보안 점검을 시행합니다.' },
  { lv: 4, name: 'Blue', act: '승무원 보안 브리핑, 비행 전 보안 점검(security check)',
    say: '오늘은 Alert 4 Blue로, 보안 브리핑과 비행 전 보안 점검을 시행합니다.' },
  { lv: 3, name: 'Yellow', act: '위 2개 + 비행 중 30분마다 객실 점검',
    say: '오늘은 Alert 3 Yellow입니다. 보안 브리핑과 비행 전 보안 점검에 더해, 비행 중 30분마다 객실 점검을 해 주십시오.' },
  { lv: 2, name: 'Orange', act: '위 2개 + 항공기 접근 통제 강화, 항공기 보안 점검 강화, 고위협 노선 남승무원 배치, 고위험편은 화장실과 일반 공구로 열리는 구획을 점검한 뒤 봉인, 모든 카트·기내용품·면세품 육안 점검',
    say: '오늘은 Alert 2 Orange입니다. 항공기 접근 통제와 보안 점검을 강화합니다.',
    risk: '고위험편이므로 화장실과 공구로 열 수 있는 구획은 점검 후 봉인하고, 카트·기내용품·면세품은 모두 육안으로 확인해 주십시오.',
    tail: '고위협 노선은 남승무원을 배치합니다.' },
  { lv: 1, name: 'Red', act: '보안 브리핑, 비행 전 보안 수색(search), 이·착륙 전후 30분(국내선 20분) 승객 좌석 이탈 금지, 국제선 남승무원 배치, 조종실 인근 화장실 사용 금지, 위협편은 화장실과 일반 공구로 열리는 모든 구획 점검 후 봉인, 카트·기내용품·면세품 육안 점검 + 카트당 트레이 25% 이상 수색',
    say: '오늘은 Alert 1 Red입니다. 비행 전 보안 수색을 실시하고, 이·착륙 전후 30분간 승객의 좌석 이탈을 금지합니다. 조종실 인근 화장실은 사용을 금지합니다.',
    risk: '위협편이므로 화장실과 공구로 열 수 있는 모든 구획은 점검 후 봉인하고, 카트·기내용품·면세품은 육안으로 확인하되 카트마다 트레이 25% 이상을 수색해 주십시오.',
    tail: '국제선이므로 남승무원을 배치합니다.' },
];

// 회사 표준 문구 — 한 번 입력하면 모든 비행에 쓴다 (비어 있으면 ⟨회사 규정 확인⟩으로 표시)
export const PHRASES = [
  ['seatOrder', '예상치 못한 흔들림 때 착석 지시 문구'],
  ['twoCrew', '조종실 출입 요청 절차 (인터폰 호출·확인)'],
  ['sig10k', '10,000ft 통과 신호 (차임 / 사인)'],
  ['emgCall', 'Emergency Alert Signal (비상 호출 방법)'],
  ['paStation', 'RTO 후 승무원 위치 대기 PA 문구'],
  ['paEvac', '탈출 PA 문구'],
  ['evacSig', 'Evacuation Signal (경보음 / 신호)'],
  ['paNormal', '정상 복귀 PA 문구'],
  ['selfEvac', '객실승무원 자체 탈출 개시 기준'],
  ['intAlt', '인터폰 불능 시 대체 연락 방법'],
  ['cabinReady', 'Cabin Ready 보고 방법'],
  ['unruly', '기내 난동 승객 레벨 구분'],
];

export const CHECKLIST = [
  '편명·기재·STD·비행시간·STA·게이트·PAX',
  '출발·도착·항로 기상',
  '예상 터뷸런스 시간·강도, 좌석벨트 사인·PA',
  '전원 보안요원 강조, Alert Level, Two-Crew Rule',
  '10,000ft 이하 Sterile Cockpit, Emergency Alert Signal',
  'Rejected Takeoff, PA·Evacuation Signal',
  '온도 조절, 택시 시간·Ready 신호, PA 모니터링',
  'Unruly Passenger, CABIN LOG, 서비스 시점(사무장 협의)',
];

export function parseBrief(T, ofp = {}) {
  const r = { warnings: [] };
  const all = T.join('\n');
  // 기종: ATS FPL 9항 "-A359/H-..." (없으면 머리표 첫 칸 "359 HL7771 ...")
  const f9 = /^-([A-Z][A-Z0-9]{1,3})\/([LMHJ])-/m.exec(all);
  if (f9) r.acType = f9[1];
  else { const hi = T.findIndex(t => /^A\/C REG\.MK/.test(t)); const v = hi >= 0 ? (T[hi + 1] || '').trim().split(/\s+/)[0] : ''; if (/^\d{3}$/.test(v)) r.acType = v; }
  // 도착지 현지시차: 연료표 옆 "HRS UTC+0100" (ETA L 칸의 기준) — 출발지 시차는 OFP에 없음
  const hz = /HRS UTC([+-])(\d{2})(\d{2})/.exec(all);
  if (hz) r.destOff = (hz[1] === '-' ? -1 : 1) * (+hz[2] * 60 + +hz[3]);
  // FIR 이름: navlog "/ ZSHA FIR      236 SHANGHAI"
  r.firName = {};
  for (const t of T) { const m = /^\/\s*([A-Z]{4}) FIR\s+\d{3}\s+(.+?)\s*$/.exec(t.trim()); if (m && !r.firName[m[1]]) { const w = m[2].split(/\s+/); r.firName[m[1]] = (w.length > 1 ? w.slice(0, -1) : w).join(' '); } } // 끝 단어는 지점 이름(AGAVO·FIR)
  // 디스패치 노트의 터뷸런스·CB 문구 (DISPATCH NOTES ~ WEATHER BRIEFING / ATTENTION 머리 전까지)
  const ds = T.findIndex(t => /^\d+\.\s*DISPATCH NOTES/.test(t.trim()));
  r.turbNotes = [];
  if (ds >= 0) {
    for (let i = ds + 1; i < Math.min(T.length, ds + 60); i++) {
      const t = T[i].trim();
      if (/WEATHER BRIEFING|\*\*\* ATTENTION \*\*\*|^-{10,}$|NOTAM PACKAGE/.test(t)) break;
      if (/\bTURB|\bCB\b|SIG ?WX/.test(t)) r.turbNotes.push(t.replace(/^-\s*/, ''));
    }
  }
  // FIR 순서: 출발 FIR + FPL EET
  r.firs = [];
  const f0 = ofp.pkgFirs?.[0]; if (f0) r.firs.push({ fir: f0, min: 0 });
  for (const e of ofp.eet || []) if (!r.firs.some(x => x.fir === e.fir)) r.firs.push(e);
  return r;
}

// navlog(SR 파서 결과)에서 순항고도 정보
export function cruiseInfo(sr) {
  const fls = (sr?.legs || []).map(l => l.fl).filter(v => v != null);
  if (!fls.length) return null;
  return { first: fls[0], max: Math.max(...fls) };
}
