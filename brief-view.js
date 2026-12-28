// brief-view.js — "BRIEF" 탭: 합동 브리핑 대본 (Flight Information · Weather · Security · Sterile Cockpit · Emergency · Crew Coordination)
// OFP 값은 자동으로 채우고, OFP에 없는 값(이름·게이트·Alert Level·택시 시간 등)은 입력칸으로 둔다.
// 입력 모드: 빈칸이 입력칸 / 읽기 모드: 입력한 값을 굵게, 빈칸은 [ ]로 표시해 그대로 읽는다.
import { esc } from './interp.js';
import { fmtZ } from './core.js';
import { classifyTaf } from './wx.js';
import { SR_LIMIT } from './sr.js';
import { ALERT_LEVELS, CHECKLIST, cruiseInfo } from './brief.js';
import { pickGate, gateHtml } from './gate.js';

const MIN = 60000;
const HM = m => m == null ? '—' : `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
const Z = t => t == null || !isFinite(t) ? '—' : fmtZ(t, false).slice(0, 4); // HHMM (Z는 문장에서 붙임)
const LT = (t, off) => { if (t == null || off == null) return null; const d = new Date(t + off * MIN); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const offTxt = off => off == null ? '' : `UTC${off < 0 ? '−' : '+'}${Math.floor(Math.abs(off) / 60)}${Math.abs(off) % 60 ? ':' + String(Math.abs(off) % 60).padStart(2, '0') : ''}`;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dateKo = (t, off = 0) => { if (t == null) return '—'; const d = new Date(t + off * MIN); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}(${DOW[d.getUTCDay()]})`; };
// "+9", "-5", "+5:30" → 분. 잘못된 값은 null
export function parseOff(s) { const m = /^\s*([+-−]?)(\d{1,2})(?::?(\d{2}))?\s*$/.exec(s || ''); if (!m || +m[2] > 14) return null; return (m[1] === '-' || m[1] === '−' ? -1 : 1) * (+m[2] * 60 + (m[3] ? +m[3] : 0)); }

const INTENS = ['', 'LGT', 'LGT-MOD', 'MOD', 'MOD-SEV'];

export function renderBrief(D, f, g, mode) {
  const { B, ofp, ctx, fu, mel, wx, sr, gate, gateSt, gateReg } = D;
  const read = mode === 'read';
  // ---- 입력칸 / 값 표시 ----
  const fld = (k, ph, w = 8, src = f, pre = 'f') => {
    const v = src[k] ?? '';
    if (read) return v ? `<b class="bf-v">${esc(v)}</b>` : `<span class="bf-blank">[ ${esc(ph)} ]</span>`;
    return `<input class="bf-in" data-k="${pre}.${k}" value="${esc(v)}" placeholder="${esc(ph)}" style="width:${w + 2}ch" autocomplete="off">`;
  };
  // 게이트 칸: 인천공항 자료 우선, 직접 입력하면 그 값 (gate.js pickGate)
  const gp = pickGate(gate, f);
  const gInp = (k, ph, val, man) => read ? (val ? `<b class="${man ? 'bf-v' : 'bf-o'}">${esc(val)}</b>` : `<span class="bf-blank">[ ${esc(ph)} ]</span>`)
    : `<input class="bf-in${val && !man ? ' bf-o' : ''}" data-k="f.${k}" value="${esc(val)}" placeholder="${esc(ph)}" style="width:8ch" autocomplete="off" autocapitalize="characters">`;
  const depArr = gate?.dir === 'A'; // 인천 도착편: 출발 게이트(해외)는 자료에 없어 입력값만
  const gateFld = () => depArr ? gInp('gate', '게이트', f.gate || '', true) : gInp('gate', '게이트', gp.val, gp.man);
  const sel = (k, opts, ph) => {
    const v = f[k] ?? '';
    if (read) return v ? `<b class="bf-v">${esc(v)}</b>` : `<span class="bf-blank">[ ${esc(ph)} ]</span>`;
    return `<select class="bf-in" data-k="f.${k}">${opts.map(o => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(o || ph)}</option>`).join('')}</select>`;
  };
  const ofpV = v => v == null || v === '' ? '<span class="bf-blank">[ OFP에 없음 ]</span>' : `<b class="bf-o">${v}</b>`; // OFP에서 읽은 값

  const depOff = parseOff(f.depOff ?? (/^RK/.test(ofp.dep || '') ? '+9' : ''));
  const destOff = f.destOff != null && f.destOff !== '' ? parseOff(f.destOff) : B.destOff ?? (/^RK/.test(ofp.dest || '') ? 540 : null);
  const etd = ctx.etd, eta = ctx.eta;
  const ft = ofp.flightMin;
  const reg = mel?.reg || null;
  const biz = g.biz || '프레스티지';
  const clsKo = { FIRST: '퍼스트', BUSINESS: biz, ECONOMY: '이코노미' };
  const pax = fu?.pax;
  const ci = cruiseInfo(sr);
  const altnMin = wx?.altnMin ?? null;

  let h = `<div class="bf-top noprint">
    <div class="seg" id="bfMode"><button data-m="edit" class="${read ? '' : 'on'}">입력</button><button data-m="read" class="${read ? 'on' : ''}">읽기</button></div>
    <span class="note">파란 굵은 글씨 = OFP에서 읽은 값(인천 게이트는 인천공항 자료) · [ ] = 직접 채울 값</span>
    <span class="grow"></span><button id="bfClear" class="mini">이 비행 입력 지우기</button>
  </div>`;

  // ================= 1. Flight Information =================
  const depLT = LT(etd, depOff), arrLT = LT(eta, destOff);
  h += `<h3 class="bf-h">1. Flight Information</h3><div class="panel"><table class="rc-t bf-t"><tbody>
    <tr><th>편명 / 날짜</th><td>${ofpV(esc(ofp.flight || ''))} · ${ofpV(dateKo(etd, depOff ?? 0))}${depOff == null ? ' <span class="note">(UTC 날짜)</span>' : ''}</td></tr>
    <tr><th>구간</th><td>${ofpV(`${esc(ofp.dep || '')} → ${esc(ofp.dest || '')}`)} · ALTN ${ofpV(esc(ofp.altn || ''))}</td></tr>
    <tr><th>기재</th><td>${ofpV(esc(B.acType || ''))} / ${ofpV(esc(reg || ''))}</td></tr>
    <tr><th>STD</th><td>${ofpV(Z(etd) + 'Z')}${depLT ? ` = <b class="bf-o">${depLT} LT</b>` : ''} ${read ? '' : ` <span class="note">출발지 시차</span> ${fld('depOff', /^RK/.test(ofp.dep || '') ? '+9' : '예: +9, -5', 6)}`}${depOff != null ? ` <span class="note">${offTxt(depOff)}</span>` : read ? ' <span class="bf-blank">[ 출발지 시차 ]</span>' : ''}</td></tr>
    <tr><th>비행시간 / STA</th><td>${ofpV(HM(ft))} / ${ofpV(Z(eta) + 'Z')}${arrLT ? ` = <b class="bf-o">${arrLT} LT</b> <span class="note">${offTxt(destOff)}${B.destOff != null && !(f.destOff) ? ' (OFP HRS UTC)' : ''}</span>` : ` <span class="note">도착지 시차</span> ${fld('destOff', '예: +9', 6)}`}${arrLT ? `, ${dateKo(eta, destOff)} 도착` : ''}</td></tr>
    <tr><th>Gate (Spot)</th><td>${depArr ? '<span class="note">출발 게이트</span> ' : ''}${gateFld()}${depArr ? ` <span class="note">인천 도착 주기장</span> ${gInp('gateArr', 'SPOT', gp.val, gp.man)}` : ''}<div id="gateInfo">${gateHtml(gate, f, gateReg, gateSt)}</div></td></tr>
    <tr><th>PAX <span class="note">예약/좌석</span></th><td>${pax ? pax.cls.map(c => `${esc(clsKo[c.c] || c.c)} <b class="bf-o${c.n > c.cap ? ' bf-over' : ''}">${c.n}/${c.cap}</b>`).join(' · ') + ` · 합계 <b class="bf-o">${pax.total}/${pax.cls.reduce((a, c) => a + c.cap, 0)}</b>` : ofpV(null)}</td></tr>
  </tbody></table></div>`;

  const over = pax ? pax.cls.filter(c => c.n > c.cap) : [];
  h += `<blockquote class="bf-q">
    <p>안녕하십니까, 오늘 ${ofpV(esc(ofp.flight || ''))}편 기장 ${fld('cap', '이름', 6, g, 'g')}입니다. 함께 비행할 운항승무원은 ${fld('crew', '이름·직책', 16)}입니다.</p>
    <p>오늘 기재는 ${ofpV(esc(B.acType || ''))} ${ofpV(esc(reg || ''))}, ${esc(ofp.dep || '')} 출발 ${depLT ? `<b class="bf-o">${depLT}</b>(${Z(etd)}Z)` : `<b class="bf-o">${Z(etd)}Z</b>`}, 비행시간은 <b class="bf-o">${ft != null ? `${Math.floor(ft / 60)}시간 ${ft % 60}분` : '—'}</b>, ${esc(ofp.dest || '')} 도착은 ${arrLT ? `현지 시각 <b class="bf-o">${arrLT}</b>` : `<b class="bf-o">${Z(eta)}Z</b>`}입니다. 게이트는 ${gateFld()}번입니다.</p>
    <p>${pax ? `승객은 ${pax.cls.map(c => `${esc(clsKo[c.c] || c.c)} <b class="bf-o">${c.n}</b>명`).join(', ')}으로 총 <b class="bf-o">${pax.total}</b>명입니다.` : '승객 수 <span class="bf-blank">[ OFP에 없음 ]</span>'}
      ${over.map(c => ` <b class="bf-over">${esc(clsKo[c.c] || c.c)}는 예약 ${c.n}명으로 좌석 ${c.cap}석보다 많습니다.</b>`).join('')}${over.length ? ' 업그레이드·재배정 상황은 사무장님과 따로 확인하겠습니다.' : ''}
      ${f.spax || !read ? `특이 승객: ${fld('spax', 'WCHR / UM / 유아 / VIP 등', 22)}` : ''}</p>
  </blockquote>`;

  // ================= 2. Weather =================
  const tafAt = (rec, t) => rec ? classifyTaf(rec, t).filter(l => l.st === 'base' || l.st === 'at').map(l => esc(l.raw)).join('<br>') : '';
  const wxRow = (lbl, icao, rec, t, k) => `<li><b>${esc(lbl)} ${esc(icao || '—')}</b> <span class="note">${Z(t)}Z 기준</span>: ${fld(k, '바람 / 시정 / 기온 / 강수·제빙', 30)}
    ${rec ? `<div class="bf-taf mono">${tafAt(rec, t)}</div>` : `<div class="note">OFP에 ${esc(icao || '')} TAF 없음</div>`}</li>`;
  const firList = B.firs.map(x => `${esc(B.firName[x.fir] || x.fir)}`).join(' – ');
  h += `<h3 class="bf-h">2. Weather</h3><blockquote class="bf-q">
    <p><b>출발·도착·항로 기상</b>입니다. <span class="note">(TAF는 WX 탭과 같은 기준의 참고 원문입니다. 읽을 내용은 칸에 적으세요)</span></p>
    <ul class="bf-ul">${wxRow('출발', ofp.dep, wx?.dep, etd, 'wxDep')}${wxRow('도착', ofp.dest, wx?.dest, eta, 'wxDest')}${wxRow('교체', ofp.altn, wx?.altn, altnMin != null ? eta + altnMin * MIN : eta, 'wxAltn')}
      <li><b>항로</b>: ${firList ? `<b class="bf-o">${firList}</b> FIR` : '<span class="bf-blank">[ FIR 정보 없음 ]</span>'} 경유, 초기 순항 ${ci ? `<b class="bf-o">FL${String(ci.first).padStart(3, '0')}</b>` : '—'} / 최고 순항고도 ${ci ? `<b class="bf-o">FL${String(ci.max).padStart(3, '0')}</b>` : '—'}. ${fld('wxRte', '항로 기상 한 줄', 26)}</li></ul>`;

  // 터뷸런스 표: 상승 · SR 기준 구간 · 강하
  const segs = sr?.ok ? sr.segs : [];
  const ti = f.ti || {};
  const tsel = k => {
    const v = ti[k] || '';
    if (read) return v ? `<b class="bf-v">${esc(v)}</b>` : '<span class="bf-blank">[ 강도 ]</span>';
    return `<select class="bf-in" data-k="ti.${k}">${INTENS.map(o => `<option value="${o}"${o === v ? ' selected' : ''}>${o || '강도'}</option>`).join('')}</select>`;
  };
  h += `<p><b>예상 터뷸런스 시간과 강도</b>입니다.</p></blockquote>
  <div class="panel"><table class="rc-t bf-t"><thead><tr><th>구간 / 위치</th><th>이륙 후 경과</th><th>강도</th><th>지속</th></tr></thead><tbody>
    <tr><td>상승 중</td><td>이륙 후 ${fld('clbMin', '분', 3)}분 이내</td><td>${tsel('clb')}</td><td>약 ${fld('clbDur', '분', 3)}분</td></tr>
    ${segs.map((s, i) => `<tr><td><b class="bf-o">${esc(s.from || '출발')} → ${esc(s.to)}</b> <span class="note">SR 최대 ${s.max} · ${s.fls.map(x => typeof x === 'number' ? 'FL' + String(x).padStart(3, '0') : esc(x)).join('→')}</span></td>
      <td><b class="bf-o">${HM(s.cumFrom)}–${HM(s.cumTo)}</b> <span class="note">${Z(ctx.eto(s.cumFrom))}–${Z(ctx.eto(s.cumTo))}Z</span></td><td>${tsel('s' + i)}</td><td>약 <b class="bf-o">${s.cumTo - s.cumFrom}</b>분</td></tr>`).join('')}
    <tr><td>강하 중</td><td>착륙 ${fld('desMin', '분', 3)}분 전부터</td><td>${tsel('des')}</td><td>약 ${fld('desDur', '분', 3)}분</td></tr>
  </tbody></table>
  <div class="note">가운데 줄은 OFP navlog SR ${SR_LIMIT} 이상 구간(SR 탭과 같음)이며 강도가 아닙니다. 강도는 SIGWX·TURB 차트를 보고 고르세요. 이륙시간 입력 시 ETO가 바뀝니다.${segs.length ? '' : ` SR ${SR_LIMIT} 이상 구간 없음.`}</div>
  ${B.turbNotes.length ? `<div class="bf-taf mono" style="margin-top:8px"><span class="note">OFP DISPATCH NOTES</span><br>${B.turbNotes.map(esc).join('<br>')}</div>` : ''}</div>
  <blockquote class="bf-q"><p><b>좌석벨트 사인과 PA</b>: 해당 구간 진입 전이나, 진입 시 터뷸런스 강도에 따라 Seatbelt Sign을 한 번 또는 두 번 드리겠습니다. LGT의 경우 사무장님과 상의 후에 뜨거운 음료나 국 서비스 여부 알려드리겠습니다. MOD 이상이면 서비스를 중단하고 객실승무원도 착석해 주십시오. 예상치 못한 흔들림이 생기면 본인의 안전을 위해서 사인 확인 전이라도 즉시 착석해 주시기 바랍니다. “Cabin crew, be seated”와 같은 PA를 할 경우에도 반드시 착석 부탁드립니다.</p></blockquote>`;

  // ================= 3. Security =================
  const al = ALERT_LEVELS.find(a => String(a.lv) === String(f.alert));
  const alOpts = ['', ...ALERT_LEVELS.map(a => `${a.lv} ${a.name}`)];
  const alVal = al ? `${al.lv} ${al.name}` : '';
  h += `<h3 class="bf-h">3. Security</h3><blockquote class="bf-q">
    <p><b>모든 승무원이 보안요원입니다.</b> 탑승부터 하기까지 의심스러운 승객·물품·행동을 보면 바로 사무장님과 칵핏에 알려 주십시오.</p>
    <p>오늘 <b>Alert Level</b>은 ${read ? (al ? `<b class="bf-v">${alVal}</b>` : '<span class="bf-blank">[ Alert Level ]</span>') : `<select class="bf-in" data-k="f.alert">${alOpts.map(o => `<option value="${o.split(' ')[0]}"${o === alVal ? ' selected' : ''}>${o || 'Alert Level 선택'}</option>`).join('')}</select>`}입니다.
      ${al && al.risk && !read ? `<label class="bf-chk"><input type="checkbox" class="bf-in" data-k="f.risk"${f.risk ? ' checked' : ''}> ${al.lv === 1 ? '위협편' : '고위험편'}</label>` : ''}
      ${al ? `<b class="bf-say">${esc(al.say)}${al.risk && f.risk ? ' ' + esc(al.risk) : ''}${al.tail ? ' ' + esc(al.tail) : ''}</b>` : ''}</p>
    <p><b>조종실 출입 절차와 관련해서는 Two-Crew Rule을 반드시 지키는데 협조해 주시기 바랍니다.</b> 1명이 칵핏을 비우면 객실승무원 1분이 들어와 주시기 바랍니다. 칵핏 출입 시에는 인터폰으로 콜 주시고, entry code 입력하시면 확인 후에 문 열어드리겠습니다. 문 열기 전 청정구역 잘 관리해 주시고, 승객 접근을 잘 통제해 주십시오.</p>
  </blockquote>
  <details class="panel"><summary class="orig-lbl" style="cursor:pointer">Alert Level별 조치 (브리핑 시트 View 표)</summary><table class="rc-t bf-t"><thead><tr><th>Level</th><th>조치</th></tr></thead><tbody>
    ${ALERT_LEVELS.map(a => `<tr${al === a ? ' class="st-chk"' : ''}><td>${a.lv} ${a.name}</td><td>${esc(a.act)}</td></tr>`).join('')}</tbody></table></details>`;

  // ================= 4. Sterile Cockpit =================
  h += `<h3 class="bf-h">4. Sterile Cockpit Procedure</h3><blockquote class="bf-q">
    <p>Sterile Cockpit 절차 잘 준수해 주시기 바랍니다. 출항 후 10,000ft 이하, 접근 시 10,000ft부터 엔진 정지까지 안전과 무관한 호출은 삼가시고, 화재·연기, 승객 응급, 보안 위협, 기체 이상 소음·진동 등에 해당하는 안전과 관련된 <b>사항은 즉시 칵핏에 알려 주십시오.</b></p>
  </blockquote>`;

  // ================= 5. Emergency =================
  h += `<h3 class="bf-h">5. Emergency Procedure</h3><blockquote class="bf-q">
    <p><b>Rejected Takeoff(이륙 중단)</b>의 경우, 이륙 활주 중 중단하면 강한 감속이 있을 수 있습니다. 정지 후 조종실에서 PA를 할 때까지 착석한 채로 대기하시고, 승객이 일어나지 않도록 통제해 주십시오.</p>
    <p>“This is the captain, remain seated, remain seated”, “Attention, crew at Station”, “This is the captain. Evacuate, evacuate.”와 같은 PA가 나올 때 절차 remind 부탁드립니다.</p>
    <p>조종실 응답이 불가한 경우 화재·구조 손상 등 명백한 위험이 보이면 객실승무원에 의해 비상탈출을 고려할 수도 있습니다.</p>
  </blockquote>`;

  // ================= 6. Crew Coordination =================
  const melItems = mel?.ok ? mel.items : [];
  h += `<h3 class="bf-h">6. Crew Coordination</h3><blockquote class="bf-q">
    <p><b>온도 조절(Temperature Control)</b>: 객실 온도 조절은 ${fld('tempBy', '조종실 / 객실', 10)}가 맡습니다. 승객 민원이 있으면 구역과 희망 온도를 알려 주십시오. ${fld('tempC', '°C', 3)}°C 정도로 유지하겠습니다.</p>
    <p><b>택시 시간과 Ready 신호(Taxi Time &amp; Ready Signal)</b>: ${esc(ofp.dep || '')} 예상 택시 시간은 약 ${fld('taxiMin', '분', 3)}분, 사용 활주로는 ${fld('rwy', 'RWY', 4)}입니다. 객실 준비가 끝나면 인터폰으로 “Cabin is ready.” 또는 “CABIN READY” 버튼으로 알려주시기 바랍니다. 택시 시간이 짧아지면 미리 알려 드리겠습니다. 이륙 준비에 시간이 더 필요할 경우에는 연락 주시기 바랍니다.</p>
    <p><b>PA 모니터링(PA Monitoring)</b>: 조종실에서도 객실 PA를 듣고 있습니다. 출발·착륙 전 안전 PA가 끝나는 시점을 참고하겠습니다.</p>
    <p><b>기내 난동 승객(Unruly Passenger)</b>: 징후가 보이면 초기에 사무장님을 통해 칵핏에 보고해 주시면, 회사와 연락해서 조치하고 필요시 경찰 인계를 요청하겠습니다.</p>
    <p><b>CABIN LOG</b>: 금일 CABIN Service와 관련된 결함사항은 ${fld('cabDef', '결함사항', 20)}이/가 있습니다.</p>
    <p><b>서비스 시점(Timing of In-flight Services)</b>: 첫 서비스는 ${fld('svc', '이륙 후 약 n분 / 터뷸런스 구간 이후', 26)}에 시작하고, 정확한 시점은 <b>사무장님과 협의</b>해 정하겠습니다. 휴식 교대는 ${fld('rest', '시각·순서', 16)}입니다.</p>
  </blockquote>
  ${melItems.length ? `<div class="panel"><div class="note">참고 — OFP MEL/CDL ${melItems.length}건 (객실 관련 여부는 직접 판단, 이월 결함은 로그북으로 확인)</div><ul class="bf-ul mono">${melItems.map(m => `<li>${esc(m.type)} ${esc(m.ref)}${m.ataName ? ` <span class="note">(${esc(m.ataName)})</span>` : ''} : ${esc(m.desc)}${m.trunc ? ' <span class="note">(끝 잘림?)</span>' : ''}</li>`).join('')}</ul></div>` : ''}`;

  // ================= 마무리 · 체크 =================
  const ck = f.ck || {};
  h += `<h3 class="bf-h">마무리와 누락 체크</h3><blockquote class="bf-q"><p>질문 있으신가요? 오늘도 안전하게 비행하겠습니다. 감사합니다.</p></blockquote>
  <div class="panel bf-cl">${CHECKLIST.map((c, i) => `<label class="bf-chk"><input type="checkbox" class="bf-in" data-k="ck.${i}"${ck[i] ? ' checked' : ''}> ${esc(c)}</label>`).join('')}</div>`;

  // ================= 설정 (모든 비행 공통) =================
  h += `<details class="panel noprint" id="bfCo"${g.coOpen ? ' open' : ''}><summary class="orig-lbl" style="cursor:pointer">설정 (모든 비행 공통, 이 기기에만 저장)</summary>
    <div class="bf-co-grid">
      <label>비즈니스 클래스 이름 <input class="bf-in" data-k="g.biz" value="${esc(g.biz || '')}" placeholder="프레스티지"></label>
    </div></details>`;
  h += `<p class="note">OFP에서 읽은 값과 직접 입력한 값으로 만든 대본입니다. 최신 기상·게이트·PAX 정보는 브리핑 전에 다시 확인하세요.</p>`;
  return h;
}

// 입력 연결: 글자 입력은 저장만(포커스 유지), 선택·체크·모드 전환은 다시 그림
export function bindBrief(root, f, g, hooks) {
  const put = (k, v) => {
    const [ns, key] = k.split('.');
    if (ns === 'g') g[key] = v;
    else if (ns === 'ph') (g.ph ||= {})[key] = v;
    else if (ns === 'ti') (f.ti ||= {})[key] = v;
    else if (ns === 'ck') (f.ck ||= {})[key] = v;
    else f[key] = v;
    (ns === 'g' || ns === 'ph' ? hooks.saveG : hooks.saveF)();
  };
  root.addEventListener('input', e => {
    const t = e.target; if (!t.matches('input.bf-in[type="text"], input.bf-in:not([type])')) return;
    put(t.dataset.k, t.value);
    if (/^f\.gate(Arr)?$/.test(t.dataset.k)) hooks.gateTyped(t.dataset.k.slice(2)); // 위치·정보줄을 바로 바꾼다
    for (const o of root.querySelectorAll(`input.bf-in[data-k="${t.dataset.k}"]`)) if (o !== t) o.value = t.value; // 같은 값(게이트 등) 칸이 두 곳이면 같이 바꿈
  });
  root.addEventListener('change', e => {
    const t = e.target; if (!t.classList.contains('bf-in')) return;
    if (t.type === 'checkbox') { put(t.dataset.k, t.checked); if (t.dataset.k === 'f.risk') hooks.rerender(); return; }
    if (t.tagName === 'SELECT') { put(t.dataset.k, t.value); hooks.rerender(); return; }
    if (/^f\.gate(Arr)?$/.test(t.dataset.k)) hooks.gateDone(); // 지우고 나가면 자료 값으로 다시 채운다
    if (/^f\.(depOff|destOff)$/.test(t.dataset.k)) hooks.rerender(); // 시차를 바꾸면 현지시각 다시 계산
  });
  root.addEventListener('click', e => { if (e.target.id === 'gateRef') hooks.gate(); });
  const m = root.querySelector('#bfMode');
  if (m) m.onclick = e => { const b = e.target.closest('button[data-m]'); if (b) hooks.setMode(b.dataset.m); };
  const c = root.querySelector('#bfClear');
  if (c) c.onclick = () => hooks.clearF();
  const d = root.querySelector('#bfCo');
  if (d) d.ontoggle = () => { g.coOpen = d.open; hooks.saveG(); };
}
