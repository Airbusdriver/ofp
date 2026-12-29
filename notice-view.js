// notice-view.js — "NOTICE" 탭: FLIGHT SPECIAL NOTICE 요약 + 항목별 OFP 원문
import { esc } from './interp.js';
import { fmtZ } from './core.js';
import { blockVsRange } from './notice.js';

const HM = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const N = v => v.toLocaleString('en-US');
const mono = s => `<b class="nt-m">${esc(s)}</b>`;
const CONTENT_KO = { 'FLIGHT NUMBER': '편명', 'SSR TRANSPONDER CODE': 'SSR 코드', 'CURRENT POSITION': '현재 위치', 'NORMALITY OF SECURITY STATUS': '보안 상태 정상 여부' };

/** 항목 → {tag, cls, title, ko:[html], rows:[[이름, html]], warn:[html]} */
function describe(it, { ofp, ctx, fu, fpl, blk = null }) {
  // BLOCK: FUEL & LOAD 탭에 표시 중인 값. 바꿨으면 OFP 값도 함께
  const chg = blk != null, blkName = chg ? 'BLOCK (변경)' : '계획 BLOCK';
  const blkHtml = () => !fu || !fu.ramp ? '—' : `<b>${N((blk ?? fu.ramp.f) * fu.unitBase)} ${fu.unit}</b>${chg ? ` <span class="note">FUEL &amp; LOAD에서 바꾼 값 · OFP ${N(fu.ramp.f * fu.unitBase)}</span>` : ''}`;
  const pt = name => ctx.pts.find(p => p.name === name);
  const pass = name => { const p = pt(name); return p ? `<b>${fmtZ(ctx.eto(p.cum), false)}</b> <span class="note">이륙 후 ${HM(p.cum)}</span>` : '<span class="note">navlog에 없는 지점</span>'; };
  switch (it.kind) {
    case 'route': {
      const rows = [];
      if (it.old) rows.push(['현재 계획', mono(it.old.join(' '))]);
      rows.push(['요청 경로', mono(`${it.from} DCT ${it.to}`)], [`${it.from} 통과`, pass(it.from)]);
      if (it.coord || it.traffic) rows.push(['조건', [it.coord && `${esc(it.coord)}와 협의됨`, it.traffic && '교통 상황에 따라 사용'].filter(Boolean).join(', ')]);
      const warn = [];
      if (it.inPlan === false) warn.push('공지에 적힌 현재 경로가 ATS FPL 15항에 그대로 있지 않습니다. 항로를 확인하세요.');
      if (!pt(it.to)) warn.push(`${esc(it.to)}은(는) 이 OFP navlog에 없는 지점입니다.`);
      return { tag: 'ATC 요청', cls: 'act', title: `${it.from} DIRECT ${it.to} 요청`, ko: [`ATC에 ${mono(`${it.from} → ${it.to}`)} 직항을 요청합니다.`], rows, warn };
    }
    case 'ctank': {
      const b = blockVsRange(it, fu, blk), rg = `${N(it.lo)}–${N(it.hi)} ${it.unit}`;
      const st = !b ? '<span class="note">OFP BLOCK과 비교하지 못함</span>' : b.st === 'in' ? '<b class="nt-in">범위 안, 확인 필요</b>' : `<b>범위 밖</b> <span class="note">${b.st === 'above' ? '상한보다' : '하한보다'} ${N(b.d)} ${it.unit} ${b.st === 'above' ? '많음' : '적음'}</span>`;
      return { tag: !b ? '확인' : b.st === 'in' ? '확인 필요' : `${chg ? '변경 BLOCK' : '계획 연료'} 기준 해당 없음`, cls: b && b.st !== 'in' ? 'info' : 'act', title: `센터 탱크 연료 ${N(it.ctr)} ${it.unit} 확인`,
        ko: [`총연료가 ${rg}이면 센터 탱크에 ${N(it.ctr)} ${it.unit}가 있는지 확인합니다.`, ...(it.lcc ? ['그만큼 없으면 양쪽 날개와 센터 탱크의 연료량을 각각 LCC에 알립니다.'] : [])],
        rows: [['적용 범위', `<b>${rg}</b>`], [blkName, blkHtml()], ['판정', st]],
        note: `${chg ? 'FUEL &amp; LOAD에서 바꾼 BLOCK' : '계획 BLOCK(RAMP OUT)'} 기준입니다. ${b && b.st !== 'in' ? '실제 급유량이 범위에 들어오면 확인하세요.' : '실제 급유량으로 다시 확인하세요.'}` };
    }
    case 'sec': {
      const c = it.content && it.content.split(',').map(x => x.trim().replace(/^AND\s+/, '')).filter(Boolean);
      const rows = [['보고 지점', mono(it.fix)], [`${it.fix} 통과`, pass(it.fix)]];
      if (c) rows.push(['보고 내용', c.map(x => esc(CONTENT_KO[x] || x)).join(', ')]);
      if (it.notams.length) rows.push(['관련 NOTAM', it.notams.map(esc).join(', ')]);
      return { tag: 'ATC 보고', cls: 'act', title: `${it.fix}에서 보안 상태 보고`, ko: [`${it.area ? `${mono(it.area)} 구역` : '해당 구역'}에 들어가기 전 ${mono(it.fix)}에서 ATC에 보안 상태를 보고합니다.`], rows };
    }
    case 'stat': return { tag: '참고', cls: 'info', title: '노선 연료 소모 통계', ko: ['실제 TRIP 연료에서 계획을 뺀 값입니다.'], rows: [['평균', `<b>${esc(it.mean)} ${esc(it.unit)}</b>`], ['90% / 99%', `${esc(it.p90)} / ${esc(it.p99)} ${esc(it.unit)}`]] };
    case 'rvsm': return { tag: '기록', cls: 'info', title: 'RVSM 고도계 기록', ko: ['CAPT, STBY, FO 고도계 값을 OFP에 기록합니다.'] };
    case 'fpl': {
      const sub = fpl && fpl.some(x => /제출/.test(x.src));
      return { tag: '확인', cls: 'info', title: '제출된 ATS FPL 우선', ko: ["OFP 안의 ATS FPL과 실제 제출한 FPL은 비행 종류, 장비, SID/STAR 등이 다를 수 있습니다. 다르면 'COPY OF ATS FPL SUBMITTED'를 따릅니다."],
        rows: fpl ? [['제출 사본', sub ? '이 OFP에 있음' : '이 OFP에서 찾지 못함']] : [] };
    }
    default: {
      // 요약 규칙이 없는 공지: 원문만 두고, 본문에 나온 navlog 지점(5글자)의 통과시각과, BLOCK 연료 이야기면 현재 BLOCK 값만 붙인다(판정은 하지 않음)
      const fx = [...new Set(it.text.match(/\b[A-Z]{5}\b/g) || [])].filter(pt);
      return { tag: '원문 확인', cls: 'act', title: it.text.length > 70 ? it.text.slice(0, 70).replace(/\s+\S*$/, '') + ' …' : it.text, ko: ['요약 규칙이 없는 공지입니다. 아래 원문을 읽으세요.'], rows: [...(/\bBLOCK\b(?!\s*(?:TIME|HOUR))|\bRAMP (?:OUT|FUEL)\b|\bTOTAL FUEL\b|\bFUEL ON BOARD\b/.test(it.text) ? [[blkName, blkHtml()]] : []), ...fx.map(f => [`${f} 통과`, pass(f)])] };
    }
  }
}

function card(it, env) {
  const d = describe(it, env);
  return `<div class="panel nt ${d.cls}"><div class="nt-h"><span class="nt-tag">${esc(d.tag)}</span><b>${esc(d.title)}</b></div>
    ${d.ko.map(x => `<p class="nt-ko">${x}</p>`).join('')}
    ${d.rows && d.rows.length ? `<dl class="nt-k">${d.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${(d.warn || []).map(w => `<div class="warn">${w}</div>`).join('')}${d.note ? `<p class="note">${d.note}</p>` : ''}
    <div class="orig-lbl">OFP 원문</div><div class="rc-src nt-raw">${it.lines.map(esc).join('\n')}</div></div>`;
}

/** 탭 숫자: 매 비행 공통 문구를 뺀 공지 수 */
export const noticeCount = r => !r || !r.ok ? '?' : r.special.length;

export function renderNotice(r, env) {
  if (!r || !r.ok) return (r?.warnings || ['FLIGHT SPECIAL NOTICE를 읽지 못했습니다.']).map(w => `<div class="warn">${esc(w)}</div>`).join('');
  const k = r.special.length;
  let h = `<div class="rc-sum ${k ? 'chk' : 'ok'}">${k ? `이 비행 공지 ${k}건` : '이 비행에만 해당하는 공지 없음'}<span class="note">DISPATCH RELEASE INFORMATION · FLIGHT SPECIAL NOTICE</span></div>`;
  h += r.special.map(i => card(i, env)).join('');
  if (r.common.length) h += `<div class="grp">공통 문구 <span class="ln"></span></div>${r.common.map(i => card(i, env)).join('')}`;
  return h + `<p class="note">통과시각은 OFP navlog 기준이며 이륙시간을 입력하면 다시 계산합니다. 요약은 참고용이고 원문이 우선입니다.</p>`;
}
