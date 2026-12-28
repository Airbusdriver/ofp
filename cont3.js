// cont3.js — "3% CONT" 탭: 3% Contingency Fuel OFP일 때 FOM 5.6.4.3 a) 요약과 이 비행의 해당 값
// 근거: 비행 운영 교범(FOM) 제5장 5.6.4.3 Contingency Fuel, 5-26(Rev.36, 2024.06.26) · 5-27~28(Rev.39, 2026.06.29)
// 원문을 옮기지 않고 요약만 둔다. FOM이 개정되면 FOM_REV와 문구를 함께 고친다.
import { esc } from './interp.js';
import { fmtZ } from './core.js';

export const FOM_REV = 'FOM 5.6.4.3 a) · 5-26 Rev.36 (2024.06.26) · 5-27, 5-28 Rev.39 (2026.06.29)';

/** 3% Contingency OFP 판별. 연료표 'n PCT CONT'와 NOTAM 패키지의 '3% ERA' 중 하나라도 3%면 적용으로 본다 */
export function parseCont3(fu, ofp = {}, sections = [], isRefile = false) {
  const pct = fu?.cont?.pct ?? null;
  const era = [...new Set([...(ofp.era3Pct === '3%' ? ofp.era3 || [] : []), ...sections.filter(s => s.type === 'ERA' && s.pct === '3%').map(s => s.icao)])];
  const byCont = pct === 3, r = { on: byCont || era.length > 0, pct, era, warnings: [] };
  if (!r.on) return r;
  if (isRefile) r.warnings.push('REFILE 비행계획입니다. FOM상 3% 절차는 REFILE 비행계획에 적용되지 않으니 OCC/운항관리사에게 확인하세요.');
  if (!era.length) r.warnings.push('OFP에서 3% ERA 공항을 찾지 못했습니다. FOM은 3% ERA를 OFP에 표시하도록 정하고 있습니다.');
  if (!byCont) r.warnings.push(pct == null ? '연료표에서 CONT 비율을 읽지 못했습니다. OFP 원문을 확인하세요.' : `3% ERA가 있지만 연료표는 ${pct} PCT CONT입니다. OFP 원문을 확인하세요.`);
  // 3% ERA 원: 중심 = 목적공항에서 max(25%, 20% + 50 NM), 반경 = 20% (총 비행계획 거리 기준)
  const D = fu?.dist;
  if (D) r.circle = { D, center: Math.round(Math.max(D * 0.25, D * 0.2 + 50)), radius: Math.round(D * 0.2) };
  return r;
}

export const cont3Count = r => (!r || !r.on ? '' : r.warnings.length ? '확인' : r.era.join(' '));

const W = x => (x == null ? '—' : (x / 10).toFixed(1));
const N = x => x.toLocaleString('en-US');
const ul = a => `<ul class="c3-l">${a.map(x => `<li>${x}</li>`).join('')}</ul>`;

export function renderCont3(r, { ofp, ctx, fu }) {
  const c = fu?.cont, U = fu?.unit === 'KG' ? '×1000 KG' : '×1000 LB';
  const noAltn = !fu?.altn, min = !noAltn && fu?.final ? fu.altn.f + fu.final.f : null;
  const k = [];
  k.push(['3% ERA', r.era.length ? `<b class="nt-m">${esc(r.era.join(' · '))}</b> <span class="note">NOTAM은 REFILE·ERA 탭</span>` : '—']);
  k.push(['CONT', c ? `<b>${W(c.f)}</b> ${U} <span class="note">${c.pct ?? '?'} PCT${fu.trip ? ` · TRIP ${W(fu.trip.f)}의 ${(c.f / fu.trip.f * 100).toFixed(1)}%` : ''}</span>` : '—']);
  k.push(['ETA + 15분', ctx.eta != null ? `<b>${fmtZ(ctx.eta + 15 * 60000, false)}</b> <span class="note">ETA ${fmtZ(ctx.eta, false)} 기준, 이륙시간 입력 반영</span>` : '—']);
  k.push(['목적지 최소 잔량', min != null ? `<b>${W(min)}</b> ${U} <span class="note">ALTN ${W(fu.altn.f)} + FINAL ${W(fu.final.f)}. DEST EFOB와 비교</span>` : 'FINAL + 목적지 상공 1,500 ft 15분 체공 연료 <span class="note">OFP에서 ALTN을 찾지 못함</span>']);
  if (r.circle) k.push(['3% ERA 범위', `목적공항에서 ${N(r.circle.center)} NM 지점 중심, 반경 ${N(r.circle.radius)} NM <span class="note">OFP TRIP DIST ${N(r.circle.D)} NM으로 계산</span>`]);

  return r.warnings.map(w => `<div class="warn">${esc(w)}</div>`).join('')
  + `<div class="rc-sum ${r.warnings.length ? 'chk' : 'ok'}">3% Contingency Fuel 적용 OFP<span class="note">${esc(FOM_REV)}</span></div>
  <div class="panel"><div class="orig-lbl">이 비행</div><dl class="nt-k">${k.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b}</dd>`).join('')}</dl></div>
  <div class="grp">비행 중 절차 <span class="ln"></span></div>
  <div class="panel nt act"><div class="nt-h"><span class="nt-tag">통보</span><b>OCC/운항관리사에 알릴 때</b></div>
    <p class="nt-ko">계획보다 연료를 더 썼거나 더 쓸 것으로 예상되고, 아래 중 하나에 해당할 때 PIC가 통보합니다.</p>
    ${ul(['도착 예정시간이 비행계획 대비 <b>15분 초과</b>', '순항고도가 <b>4,000 ft 넘게</b> 바뀜', '계획 항로에서 <b>100 NM 넘게</b> 우회'])}
    <p class="nt-ko"><b>연료 지시·감시 계통이 항로상에서 고장 나면 즉시</b> 통보합니다.</p></div>
  <div class="panel nt act"><div class="nt-h"><span class="nt-tag">보고</span><b>위치·연료 보고</b></div>
    ${ul(['정상: ACARS가 <b>15분마다</b> 자동으로 보냄', 'ACARS 불가: 다른 통신 수단으로 <b>1시간 30분을 넘지 않는 간격</b>마다 Position Report, 연료량 포함'])}</div>
  <div class="panel nt act"><div class="nt-h"><span class="nt-tag">협의</span><b>CONT를 모두 쓸 것으로 예상될 때</b></div>
    <p class="nt-ko">PIC와 OCC/운항관리사가 계속 비행할지 변경할지 협의해 정합니다.</p>
    ${ul(['잔량을 <b>목적공항까지 TRIP + ALTN + FINAL</b> 이상으로 유지', '목적지 교체공항이 필요 없는 비행은 <b>TRIP + FINAL + 목적지 상공 1,500 ft 15분 체공 연료</b> 이상', '이 상황이 되면 OCC/운항관리사는 새 교체공항 선정이나 회항을 계획해 위 조건을 맞추도록 관리', 'ERA로 회항을 정하면 OCC/운항관리사가 ERA를 못 쓸 때에 대비해 필요 시 추가 교체공항과 검토사항을 조언하며, 착륙에 가장 적합한 공항을 다시 고를 수 있음', '<b>PIC는 더 안전하다고 판단하면 원래 목적지로 갈 수 있음</b>'])}</div>
  <div class="grp">출발 전 확인: 적용 조건 <span class="ln"></span></div>
  <div class="panel">${ul(['REFILE 비행계획이 아닐 것', '출발 시 조종실 연료 지시·감시 계통 정상', '항로 어디서나 ACARS·HF·VHF·SATCOM 등으로 OCC/운항관리사와 통신 가능', '목적지 ETA의 기상 보고·예보가 착륙기상최저치 이상', '3% ERA를 선정해 OFP에 표시'])}
    <p class="note">OPSPECS로 인가된 절차. 적용 기종: A380, A350, A330, A321, B747-400/8, B777, B737, B787</p></div>
  <div class="grp">3% ERA 선정 기준 <span class="ln"></span></div>
  <div class="panel">${ul(['위치: 목적공항에서 <b>총 비행계획 거리의 25%</b>와 <b>20% + 50 NM</b> 중 먼 지점이 중심, <b>거리의 20%</b>가 반경인 원 안', '착륙거리: 도착 예상 시간대의 공항 표고, 활주로와 표면상태, 바람, 조종 특성을 고려한 요구 착륙거리가 가용 착륙거리 이내', '공항 업무와 시설이 운항에 적합', '기상: 도착 예상시각 <b>전후 1시간</b> 동안 FOM 4장 Alternate Airport IFR Weather Minima 충족. 바람 제한은 <b>Max Wind(Gust)</b> 적용'])}</div>
  <div class="grp">CONT 연료 기준 <span class="ln"></span></div>
  <div class="panel">${ul(['기본은 TRIP의 5%, 이 절차를 따르면 3%', '기본 규정의 하한: 목적공항 상공 1,500 ft AFE, 표준대기에서 <b>5분</b> 비행할 연료 <span class="note">(3% 절차 항목에는 하한이 따로 적혀 있지 않음)</span>'])}</div>
  <p class="note">FOM 요약입니다. 적용 전 최신 FOM 원문을 확인하세요. 앱은 기상, 착륙거리, 3% ERA가 원 안에 있는지는 판정하지 않습니다.</p>`;
}
