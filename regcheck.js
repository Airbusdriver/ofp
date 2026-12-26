// 항공기 등록기호 대조 (v1.24.0)
// 근거: FOM S9.2.4.2 항공기 등록기호 — ATC에 제출한 ICAO Flight Plan의 Registration Number와
//       실제 항공기 등록기호 일치 여부를 운항승무원이 반드시 확인.
// 앱이 할 수 있는 것: OFP에 적힌 항공기 등록기호(머리표 A/C REG.MK, DISPATCH RELEASE)와
//       OFP 안 ATS FPL 사본들의 18항 REG/ 값을 대조. 실제 항공기와의 확인은 조종사 몫.
import { esc } from './interp.js';

const norm = s => s ? s.replace(/-/g, '').toUpperCase() : null;
const REG_RE = /^[A-Z]{1,2}-?[A-Z0-9]{3,5}$/;

export function parseRegCheck(T, melReg) {
  const r = { ofp: [], fpl: [], ofpReg: null, status: 'none' };
  // 1) OFP 머리표: "A/C REG.MK ..." 다음 줄 "359 HL7771 TRENT-XWB ..."
  T.forEach((t, i) => {
    if (!/^A\/C REG\.MK\b/.test(t.trim())) return;
    for (let k = i + 1; k < Math.min(T.length, i + 3); k++) {
      const tok = T[k].trim().split(/\s+/);
      if (tok.length >= 2 && REG_RE.test(tok[1])) { r.ofp.push({ src: 'OFP 머리표', reg: norm(tok[1]) }); break; }
    }
  });
  if (melReg) r.ofp.push({ src: 'DISPATCH RELEASE', reg: norm(melReg) });
  // 2) ATS FPL 사본: "(FPL-" 부터 ")"로 끝나는 줄까지에서 REG/
  T.forEach((t, i) => {
    if (!t.startsWith('(FPL-')) return;
    let txt = t, end = i;
    for (let k = i + 1; k < Math.min(T.length, i + 80); k++) {
      if (T[k].startsWith('(FPL-')) break;
      txt += ' ' + T[k]; end = k;
      if (/\)\s*$/.test(T[k])) break;
    }
    const m = /\bREG\/([A-Z0-9-]{4,8})\b/.exec(txt);
    // 사본 바로 뒤(10줄 안)에 "COPY OF ATS FPL ... SUBMITTED"가 있으면 제출 사본
    let sub = false;
    for (let k = end + 1; k < Math.min(T.length, end + 10); k++) {
      if (T[k].startsWith('(FPL-')) break;
      if (/COPY OF ATS FPL.*SUBMITTED/i.test(T[k])) { sub = true; break; }
    }
    r.fpl.push({ src: sub ? '제출된 ATS FPL 사본' : 'OFP 안 ATS FPL', reg: m ? norm(m[1]) : null });
  });
  const ofpRegs = [...new Set(r.ofp.map(x => x.reg))];
  r.ofpReg = r.ofp[0] ? r.ofp[0].reg : null;
  const fplRegs = r.fpl.filter(x => x.reg).map(x => x.reg);
  if (!r.ofp.length && !r.fpl.length) r.status = 'none';
  else if (!r.ofp.length) r.status = 'noofp';
  else if (!r.fpl.length) r.status = 'nofpl';
  else if (!fplRegs.length) r.status = 'noreg';
  else if (ofpRegs.length > 1 || fplRegs.some(x => x !== r.ofpReg)) r.status = 'bad';
  else r.status = r.fpl.some(x => !x.reg) ? 'part' : 'ok';
  return r;
}

export function renderRegCheck(R) {
  if (!R) return '';
  const fom = 'FOM S9.2.4.2: 제출한 ICAO Flight Plan의 Registration Number와 실제 항공기 등록기호 일치 여부를 반드시 확인';
  const srcs = [...R.ofp.map(x => `${x.src} <b>${esc(x.reg)}</b>`), ...R.fpl.map((x, i) => { const same = R.fpl.filter(y => y.src === x.src); const n = same.length > 1 ? ` ${same.indexOf(x) + 1}` : ''; return `${x.src}${n} REG/<b>${x.reg ? esc(x.reg) : '없음'}</b>`; })];
  let cls = 'ok', head;
  switch (R.status) {
    case 'ok': head = `✓ 일치 <b>${esc(R.ofpReg)}</b> — OFP = ATS FPL REG/`; break;
    case 'part': cls = 'warn'; head = `⚠ 확인 — REG/가 없는 ATS FPL 사본이 있음 (있는 사본은 ${esc(R.ofpReg)}로 일치)`; break;
    case 'bad': cls = 'bad'; head = `✗ 불일치 — OFP 등록기호와 ATS FPL REG/가 다름`; break;
    case 'noreg': cls = 'warn'; head = `⚠ ATS FPL에 REG/가 없음 — OFP ${esc(R.ofpReg)}`; break;
    case 'nofpl': cls = 'warn'; head = `⚠ OFP에서 ATS FPL을 찾지 못함 — OFP ${esc(R.ofpReg)}`; break;
    case 'noofp': cls = 'warn'; head = `⚠ OFP 항공기 등록기호를 찾지 못함 (머리표·DISPATCH RELEASE)`; break;
    default: cls = 'warn'; head = '⚠ 등록기호·ATS FPL을 찾지 못함';
  }
  return `<div class="regchk ${cls}" title="${esc(fom)}"><span class="acl">REG</span><span class="rch">${head}</span>`
    + `<span class="rcs">${srcs.join(' · ')}</span><span class="rcf">실제 항공기 등록기호도 확인 (FOM S9.2.4.2)</span></div>`;
}
