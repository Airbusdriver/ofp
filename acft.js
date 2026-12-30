// A350 기번별 KE/OZ 기체 차이 (v1.23.0)
// 출처: 「A350 대한항공·아시아나 기체 차이 정리」(KE/OZ A/C Difference, 운항훈련팀 2026.05.11), FCD keys는 GEN-IFIT-00025413(04 MAR 20)
// 표에 없는 기번은 추측하지 않고 "표에 없음"으로 표시한다. 새 기체가 들어오면 ACFT에 한 줄 추가.
import { esc } from './interp.js';

export const ACFT_SRC = 'A350 KE/OZ A/C Difference · 운항훈련팀 2026.05.11';

// 중량 (kg). 최소 이륙중량 144,000 / 최소 착륙중량 127,000 공통
export const WV = {
  WV000: { mtow: 268000, mlw: 205000, mzfw: 192000, taxi: 268900 },
  WV019: { mtow: 235000, mlw: 205000, mzfw: 192000, taxi: 235900 },
  WV001: { mtow: 275000, mlw: 207000, mzfw: 195700, taxi: 275900 },
  WV014: { mtow: 235000, mlw: 207000, mzfw: 195700, taxi: 235900 },
};
const GROUP = {
  'OZ-A': { label: 'OZ 그룹 A', wv: ['WV000', 'WV019'] },
  'OZ-B': { label: 'OZ 그룹 B', wv: ['WV001', 'WV014'], note: 'WV001·WV014는 OZ 그룹 B 전용' },
  'KE': { label: 'KE', wv: ['WV000', 'WV019'], note: 'KE는 WV000·WV019만 적용' },
};
// 등록부호 → [운영사, MSN, 중량 그룹]  (전 기체 Model 350-941)
const ACFT = {
  HL8078: ['OZ', '0094', 'OZ-A'], HL8079: ['OZ', '0117', 'OZ-A'], HL7578: ['OZ', '0144', 'OZ-A'], HL7579: ['OZ', '0176', 'OZ-A'],
  HL7771: ['OZ', '0198', 'OZ-B'], HL8308: ['OZ', '0218', 'OZ-B'], HL8359: ['OZ', '0224', 'OZ-B'], HL8360: ['OZ', '0234', 'OZ-B'],
  HL8361: ['OZ', '0301', 'OZ-B'], HL8362: ['OZ', '0335', 'OZ-B'], HL8381: ['OZ', '0387', 'OZ-B'], HL8382: ['OZ', '0389', 'OZ-B'],
  HL8383: ['OZ', '0425', 'OZ-A'], HL8521: ['OZ', '0597', 'OZ-A'], HL8522: ['OZ', '0602', 'OZ-A'],
  HL8597: ['KE', '0681', 'KE'], HL8598: ['KE', '0689', 'KE'], HL8746: ['KE', '0771', 'KE'],
};
const RMP_V2 = new Set(['HL8746']); // DRAIMS — 3호기 도입기에만 해당
// Fan Cowl Doors(FCD) keys 장착 기체 (GEN-IFIT-00025413.0002001, 04 MAR 20). 나머지 13대(.0001001)는 No
const FCD_KEYS = new Set(['HL8521', 'HL8522', 'HL8597', 'HL8598', 'HL8746']);
// 'NO GLIDESLOPE CAPTURE DURING APPROACH' TAB 표시 기체 (사용자 지정, v1.23.4)
const TAB_NO_GS = new Set(['HL8521', 'HL8522', 'HL8597', 'HL8598', 'HL8746']);
export const TAB_NO_GS_TEXT = 'NO GLIDESLOPE CAPTURE DURING APPROACH';
// TAB 상세: FCOM DSC-22-FG-120 TEMPORARY ABNORMAL BEHAVIORS 원문 (사용자 제공 PDF, v1.26.2)
const TAB_NO_GS_DETAIL = `<div class="tabsrc">FCOM · 22 - AFS - FLIGHT GUIDANCE · TEMPORARY ABNORMAL BEHAVIORS · DSC-22-FG-120 P 1–2/4 (KAL A350 FLEET, 09 APR 26)<br>Ident.: DSC-22-FG-120-00027659.0004001 / 03 APR 26 · Applicable to: HL8521, HL8522, HL8597, HL8598, HL8746</div>
<h4>DESCRIPTION</h4>
<p>During an ILS approach, the flight crew may observe that:</p>
<ul><li>The Glideslope (G/S) deviations are not displayed on one or both PFDs.</li>
<li>The Localizer (LOC) mode is captured, but the G/S mode remains armed and is not captured.</li></ul>
<p>This scenario occurs due to specific internal failure of one or both MMR units.<br>In this case, <b>no ECAM or dispatch messages</b> are triggered to alert the flight crew.</p>
<h4>OPERATIONAL RECOMMENDATION</h4>
<h5>INITIAL/INTERMEDIATE/FINAL APPROACH</h5>
<p>During the approach, the flight crew must check the display of the glideslope deviations. If the glideslope deviation is missing on <b>one PFD only</b>, the flight crew must <b>deselect the AP on the affected side</b>.</p>
<p>If the glideslope deviations are missing on <b>both PFDs</b>, the flight crew <b>must not continue the approach</b> and revert to an alternative approach type.</p>
<h5>GLIDE INTERCEPTION FROM ABOVE</h5>
<p>The flight crew must pay attention in the case of glide interception from above. Before the start of the descent, they must ensure that the glideslope deviations (half diamond, if the deviation is not within the scale) are displayed. If the deviations are not displayed the aircraft will not intercept the glideslope, and the flight crew must react without delay.</p>
<div class="tabko"><b>요점</b> · ILS 접근 중 PFD G/S deviation 표시 확인 — MMR 내부 고장 시 ECAM·dispatch 메시지 없음 · 한쪽 PFD만 없으면 그쪽 AP 해제 · 양쪽 모두 없으면 접근 중단, 다른 접근 방식으로 · 위에서 G/S 잡을 때는 강하 시작 전 deviation(범위 밖이면 반 다이아몬드) 표시 확인</div>`;

export const ETOC_CONF = [['1', '1A+F', '18/12'], ['1', '1B+F', '18/16'], ['2', '2A', '18/18'], ['2', '2B', '18/20'], ['2', '2C', '18/23'], ['3', '3A', '18/26'], ['3', '3B', '18/28'], ['3', '3C', '18/30']];

// reg: 등록부호(HLxxxx). fu: parseFuel 결과(OFP MTOW·MLDW·MZFW로 적용 WV 추정)
export function acftInfo(reg, fu) {
  const r = { reg: reg ? reg.replace(/-/g, '').toUpperCase() : null, found: false };
  if (!reg) return r;
  const a = ACFT[r.reg];
  if (!a) return r;
  const [op, msn, g] = a, G = GROUP[g];
  Object.assign(r, { found: true, op, msn, group: g, groupLabel: G.label, wv: G.wv, wvNote: G.note || '', etoc: op === 'KE', glazing: op === 'KE', rmp: RMP_V2.has(r.reg) ? 'V2' : 'V1', fcd: FCD_KEYS.has(r.reg), tabNoGs: TAB_NO_GS.has(r.reg) });
  // OFP 제한 중량 → kg, 해당 그룹 WV 중 MTOW·MLW·MZFW가 모두 ±0.5% 안이면 일치
  const w = fu && fu.ok && fu.w;
  if (w && w.mtow) {
    const kg = v => v == null ? null : fu.unit === 'KG' ? v * fu.unitBase : v * fu.unitBase * 0.45359237;
    const o = { mtow: kg(w.mtow), mlw: kg(w.mldw), mzfw: kg(w.mzfw) };
    r.ofpW = o;
    // 화면 표시용 lb (OFP가 100LBS면 원래 값 그대로, KG면 환산)
    const lb = v => v == null ? null : fu.unit === 'KG' ? v * fu.unitBase / KG_PER_LB : v * fu.unitBase;
    r.ofpLb = { mtow: lb(w.mtow), mlw: lb(w.mldw), mzfw: lb(w.mzfw) };
    const near = (x, y) => x == null || Math.abs(x - y) / y < 0.005;
    r.wvMatch = G.wv.filter(k => near(o.mtow, WV[k].mtow) && near(o.mlw, WV[k].mlw) && near(o.mzfw, WV[k].mzfw));
    r.wvOther = r.wvMatch.length ? [] : Object.keys(WV).filter(k => near(o.mtow, WV[k].mtow) && near(o.mlw, WV[k].mlw) && near(o.mzfw, WV[k].mzfw));
  }
  return r;
}

// 표시는 lb 기준(×1000 lb). 문서 값은 kg이라 환산 (1 lb = 0.45359237 kg)
const KG_PER_LB = 0.45359237;
const t1 = kg => (kg / KG_PER_LB / 1000).toFixed(1);
const l1 = lb => (lb / 1000).toFixed(1);
// part 'tab' = 다른 문서로 붙인 TAB 줄만 (FCOM 현행판에 아직 없는 것, fcomtab.js가 OEB·TAB 목록에 함께 놓는다)
export function renderAcft(A, part) {
  if (part === 'tab' && !A.found) return '';
  if (!A.reg) return `<div class="acft none"><span class="acl">기체</span> OFP에서 등록부호를 찾지 못했습니다 — 기체 차이를 표시할 수 없습니다</div>`;
  if (!A.found) return `<div class="acft none"><span class="acl">기체</span> <b>${esc(A.reg)}</b> — A350 KE/OZ 기체 차이 표에 없는 기번입니다</div>`;
  const wvTxt = A.wvMatch && A.wvMatch.length ? A.wvMatch.join('·') : A.wv.join('/');
  const wvWarn = A.ofpW && !A.wvMatch.length;
  const ch = (cls, txt, tip) => `<span class="ac ${cls}" title="${esc(tip)}">${txt}</span>`;
  let h = `<div class="acft"><span class="acl">기체</span>`;
  h += ch(A.op === 'KE' ? 'ke' : 'oz', `${A.op} 운영`, `${A.op} A350-941 · MSN ${A.msn}`);
  h += ch('', `<b>${esc(A.reg)}</b> · MSN <b>${esc(A.msn)}</b>`, 'REG · MSN · Model 350-941');
  h += ch(wvWarn ? 'bad' : A.group === 'OZ-B' ? 'hi' : '', `${esc(A.groupLabel)} · <b>${esc(wvTxt)}</b>${wvWarn ? ' ?' : ''}`, wvWarn ? 'OFP 제한 중량이 이 기체의 WV와 맞지 않습니다 — 자세히 보기' : A.wvMatch && A.wvMatch.length ? 'OFP MTOW·MLDW·MZFW와 일치하는 Weight Variant' : '적용 가능한 Weight Variant (현재 MTOW는 조종실 Placard)');
  h += A.etoc ? ch('hi', 'ETOC <b>1A+F~3C</b>', 'Enhanced Takeoff Configuration — 추가 이륙 Slat/Flap CONF') : ch('off', 'ETOC 없음', 'OZ 기체: 표준 CONF');
  if (A.glazing) h += ch('', 'T/O Light Glazing', 'Nose gear Takeoff Light의 Glazing (KE)');
  h += A.rmp === 'V2' ? ch('hi', 'RMP <b>V2</b> DRAIMS', 'Digital Audio · RAD NAV → NAV 페이지 · Common Area SQWK') : ch('off', 'RMP V1', 'Analog Audio');
  h += A.fcd ? ch('hi', 'FCD keys <b>Yes</b>', 'Fan Cowl Doors(FCD) keys 장착 (GEN-IFIT-00025413.0002001)') : ch('off', 'FCD keys No', 'Fan Cowl Doors(FCD) keys 없음 (GEN-IFIT-00025413.0001001)');
  h += `</div>`;
  const tabRow = `<details class="actab-row"><summary><span class="acl">TAB</span><span class="actab" title="${esc(A.reg)} 해당 TAB — 눌러서 상세">${TAB_NO_GS_TEXT}</span><span class="tabmore o">▸ 상세 보기</span><span class="tabmore c">▾ 상세 닫기</span></summary><div class="tabdet">${TAB_NO_GS_DETAIL}</div></details>`;
  if (part === 'tab') return A.tabNoGs ? tabRow : '';

  // 자세히
  let d = `<table class="actbl"><tr><th>WV</th><th>MTOW</th><th>MLW</th><th>MZFW</th><th>Max Taxi</th></tr>`;
  for (const k of A.wv) { const v = WV[k], on = A.wvMatch && A.wvMatch.includes(k); d += `<tr class="${on ? 'on' : ''}"><td>${k}${on ? ' ✓' : ''}</td><td>${t1(v.mtow)}</td><td>${t1(v.mlw)}</td><td>${t1(v.mzfw)}</td><td>${t1(v.taxi)}</td></tr>`; }
  if (A.ofpW) d += `<tr class="ofp"><td>OFP</td><td>${A.ofpLb.mtow ? l1(A.ofpLb.mtow) : '—'}</td><td>${A.ofpLb.mlw ? l1(A.ofpLb.mlw) : '—'}</td><td>${A.ofpLb.mzfw ? l1(A.ofpLb.mzfw) : '—'}</td><td></td></tr>`;
  d += `</table><div class="note">단위 ×1000 lb (문서 kg 값 환산) · ${esc(A.wvNote || '')}${A.wvNote ? ' · ' : ''}최소 이륙중량 ${t1(144000)} / 최소 착륙중량 ${t1(127000)} 공통 · 현재 MTOW는 조종실 Placard로 확인</div>`;
  if (wvWarn) d += `<div class="warn">OFP 제한 중량(MTOW·MLDW·MZFW)이 ${esc(A.groupLabel)} WV(${A.wv.join('·')})와 맞지 않습니다${A.wvOther.length ? ` — 다른 그룹 ${A.wvOther.join('·')}와 일치` : ''}. 등록부호·Placard를 확인하세요.</div>`;
  if (A.etoc) {
    d += `<div class="acsub">ETOC 이륙 CONF (Slat/Flap °) — FMS PERF FLAPS 리스트에서 선택, 첫 FLAPS 레버 조작 이후 표준 CONF만</div><table class="actbl"><tr><th>Lever</th><th>CONF</th><th>Slat/Flap</th></tr>`;
    for (const [l, c, s] of ETOC_CONF) d += `<tr><td>${l}</td><td>${c}</td><td>${s}</td></tr>`;
    d += `</table><div class="note">PERF FLAPS 리스트만 바꾸면 Slat/Flap은 움직이지 않음 — 레버를 움직여야 반영. 같은 레버 위치(예: 2A→2B)는 RECYCLE FLAPS LEVER 메시지 → 레버를 다른 위치로 옮겼다가 복귀.</div>`;
  }
  if (A.rmp === 'V2') d += `<div class="acsub">RMP V2 (DRAIMS)</div><div class="note">LSK L4·R4와 Common Area(SQWK·IDENT·NAV 상태) 신설 · RAD NAV 버튼 → NAV 키 NAV 페이지(LS·VOR·ADF 하위 페이지, RETURN 복귀) · IDENT Generic Key · NAV Reception Knob 별도 · VHF3 옆 SELCAL RESET</div>`;
  d += `<div class="acsub">Fan Cowl Doors (FCD) keys: ${A.fcd ? 'Yes' : 'No'}</div><div class="note">Yes: HL8521·HL8522·HL8597·HL8598·HL8746 / No: 그 외 OZ 13대 (GEN-IFIT-00025413, 04 MAR 20)</div>`;
  return h + `<details class="acdet"><summary>기체 차이 자세히</summary>${d}<div class="note">출처: ${esc(ACFT_SRC)}</div></details>`;
}
