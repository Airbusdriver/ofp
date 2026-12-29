// mel-view.js — "MEL/CDL" 탭 화면
import { esc } from './interp.js';
import { findMel, findCdl, cdlCombos, melScope, label, riText, splitProc } from './meldb.js';

// 원문: 쪽이 바뀌는 줄("\\f1710")은 구분선으로. 줄마다 들여쓰기를 유지해 좁은 화면에서 접혀도 단계가 보이게 한다
const txt = x => `<div class="md-x">${x.split('\n').map(l => { if (l[0] === '\f') return `<span class="md-pg">PDF ${esc(l.slice(1))}쪽</span>`; const n = l.search(/\S/); return n < 0 ? '' : `<div style="--in:${Math.min(n, 40)}">${esc(l.slice(n))}</div>`; }).join('')}</div>`;
const fig = a => a.fig ? `<div class="warn">원문 PDF ${a.fig.join('·')}쪽에 그림이 있습니다. 여기에는 글자만 있으니 원문을 확인하세요.</div>` : '';

function melCard(i) {
  const ad = i.ad === 'CD' ? '<b class="md-cd">Crew Defer</b>' : i.ad === 'RTG' ? '<b class="md-rtg">Return To Gate</b>' : '<b>표시 없음</b>';
  let h = `<div class="panel md"><div class="md-h"><span class="mel-ref">${esc(i.id)}</span> <b>${esc(i.t)}</b>${i.op ? `<div class="md-op">${esc(i.op)}</div>` : ''}</div>
    <div class="md-k"><div><span>Repair interval</span><b>${esc(riText(i.ri))}</b></div><div><span>After Door Closed</span>${ad}</div><div><span>장착 / 필요</span><b>${esc(i.ni)} / ${esc(i.nr)}</b></div><div><span>Placard</span><b>${esc(i.pl)}</b></div></div>`;
  if (i.pre) h += `<div class="orig-lbl">항목 공통</div>${txt(i.pre)}`;
  h += `<div class="orig-lbl">디스패치 조건</div>${fig(i)}${txt(i.x)}`;
  for (const r of i.refs) h += r.list.length ? `<details class="md-o"><summary>참조 항목 ${esc(r.id)} ${esc(r.t)}</summary>${r.list.map(melCard).join('')}</details>` : `<div class="warn">참조 항목 ${esc(r.id)}을(를) 데이터에서 찾지 못했습니다. MEL 원문을 확인하세요.</div>`;
  if (!i.o) h += `<p class="note">(o) 운항 절차가 없는 항목입니다.${i.m ? ' (m) 정비 절차는 AMM에 있습니다.' : ''}</p>`;
  else if (!i.proc.length) h += '<div class="warn">(o) 운항 절차가 있는 항목이지만 데이터에서 절차를 찾지 못했습니다. MEL 원문을 확인하세요.</div>';
  if (i.proc.length > 1) h += `<div class="warn">이 번호의 운항 절차가 ${i.proc.length}개입니다. 각 절차의 적용 대상(SB 등)을 확인하세요.</div>`;
  for (const p of i.proc) {
    const { fpr, rest } = splitProc(p.x);
    h += `<div class="orig-lbl">FLIGHT PLANNING RESTRICTIONS</div>${fpr == null ? '<p class="note">절차에 이 구분이 없습니다. 아래 절차 전체를 확인하세요.</p>' : txt(fpr)}
      <details class="md-o" open><summary>(o) 운항 절차</summary>${fig(p)}${rest.trim() ? txt(rest) : '<p class="note">추가 절차 없음</p>'}</details>`;
  }
  return h + `<p class="note">MEL PDF ${i.pg}쪽${i.proc.length ? ` · 운항 절차 ${i.proc.map(p => p.pg).join('·')}쪽` : ''}${i.ac ? ` · 적용 기번 ${i.ac.map(esc).join(' ')}` : ''}</p></div>`;
}

function cdlCard(i) {
  let h = `<div class="panel md"><div class="md-h"><span class="mel-ref">${esc(i.id)}</span> <b>${esc(i.t)}</b></div>${txt(i.x)}`;
  if (i.m) h += '<p class="note">(m) 정비 절차가 필요한 항목입니다. 절차는 정비 문서에 있습니다.</p>';
  for (const g of i.ill) h += `<details class="md-o"><summary>위치 그림</summary>${/^[A-Za-z0-9+/=]+$/.test(g.img || '') ? `<img class="md-img" loading="lazy" alt="${esc(i.id)} ${esc(i.t)} 위치 그림" src="data:image/webp;base64,${g.img}">` : ''}<p class="note">CDL PDF ${g.pg}쪽. 그림은 위치 참고용입니다.</p></details>`;
  return h + `<p class="note">CDL PDF ${i.pg}쪽${i.ac ? ` · 적용 기번 ${i.ac.map(esc).join(' ')}` : ''}</p></div>`;
}

// 매뉴얼 하나(MEL 또는 CDL)의 상세. body: 표시할 수 있을 때 내용을 만드는 함수
function section(N, d, reg, what, body) {
  const h = `<div class="grp">${N} ${what} <span class="ln"></span></div>`, sc = melScope(d, reg);
  if (sc === 'none') return h + `<div class="panel noprint"><p style="margin-top:0">${N} 데이터 파일을 불러오면 이 비행의 항목별 ${what}이 여기에 나옵니다. 파일은 이 기기에만 저장됩니다.</p><button type="button" class="primary mel-import">${N} 데이터 불러오기</button></div>`;
  if (sc === 'noreg') return h + `<div class="warn">OFP에서 등록부호를 찾지 못해 ${N} 내용을 표시하지 않습니다. 기번에 따라 내용이 다릅니다.</div>`;
  if (sc === 'other') return h + `<div class="warn">${esc(reg)}은(는) 불러온 ${esc(d.type)} ${N}의 적용 기번이 아니어서 내용을 표시하지 않습니다.</div>`;
  return h + body();
}
const each = (list, fn) => { const seen = new Set(); return list.filter(i => !i.unparsed && !seen.has(i.ref) && seen.add(i.ref)).map(fn).join(''); };
const missing = (N, it, r, reg) => `<div class="warn">${esc(it.ref)}: ${r.bad ? `${N} 번호 형식이 아니어서 찾지 못했습니다` : r.otherReg ? `${N}에 있지만 ${esc(reg)}에는 적용되지 않는 항목입니다` : `불러온 ${N}에 없는 번호입니다`}. ${N} 원문을 확인하세요.</div>`;

function melDetail(m, d, reg) {
  const mel = m.items.filter(i => i.type === 'MEL'); if (!mel.length) return '';
  return section('MEL', d, reg, '조건·절차', () => each(mel, it => {
    const r = findMel(d, it.ref, reg); if (!r.list.length) return missing('MEL', it, r, reg);
    const w = r.list.length < 2 ? '' : `<div class="warn">${esc(it.ref)}: ${r.all ? 'OFP에 조건 글자(A·B…)가 없어 모든 조건을 표시합니다.' : `같은 번호의 조건이 ${r.list.length}개입니다. SB 적용 상태 등을 보고 해당하는 것을 고르세요.`}</div>`;
    return w + r.list.map(melCard).join('');
  }) + (mel.length > 1 ? '<p class="note">MEL은 여러 결함의 조합을 모두 다루지 않습니다. 항목 사이의 상호 영향은 따로 판단하세요.</p>' : ''));
}

function cdlDetail(m, d, reg) {
  const cdl = m.items.filter(i => i.type === 'CDL'); if (!cdl.length) return '';
  return section('CDL', d, reg, '조건·성능 제한', () => {
    const rs = cdl.filter(i => !i.unparsed).map(i => findCdl(d, i.ref, reg)), c = cdlCombos(d, rs.filter(r => r.list.length).map(r => r.no), reg);
    let h = c.ban.map(([a, b]) => `<div class="warn"><b>${esc(a)} + ${esc(b)}</b>: CDL에 함께 적용할 수 없다고 적힌 조합입니다. 아래 원문 Note를 확인하세요.</div>`).join('');
    h += c.same.map(l => `<div class="warn">${l.map(esc).join(' · ')}: 같은 ATA 장의 항목이 ${l.length}개입니다. CDL은 따로 정한 경우가 아니면 장마다 1개까지만 허용하므로 각 항목의 Note에서 조합 조건을 확인하세요.</div>`).join('');
    h += each(cdl, it => { const r = findCdl(d, it.ref, reg); return r.list.length ? (r.list.length > 1 ? `<div class="warn">${esc(it.ref)}: 같은 번호의 항목이 ${r.list.length}개입니다. 해당하는 것을 고르세요.</div>` : '') + r.list.map(cdlCard).join('') : missing('CDL', it, r, reg); });
    const g = d.gen.filter(x => /^GEN-(LIM|PERF)/.test(x.sec));
    return h + (g.length ? `<details class="panel"><summary class="orig-lbl" style="cursor:pointer">CDL 공통 제한·성능 규칙 (CDL PDF ${[...new Set(g.map(x => x.pg))].join('·')}쪽)</summary>${g.map(x => `<div class="orig-lbl" style="margin-top:12px">${esc(x.t)}</div>${txt(x.x)}`).join('')}</details>` : '');
  });
}

// 참조한 매뉴얼 버전: MEL·CDL 각각의 REV 번호와 날짜. 데이터가 없거나 NIL이어도 항상 탭 맨 위에 보인다
const revs = b => {
  const no = ['mel', 'cdl'].filter(k => !b[k]).map(k => k.toUpperCase()).join('·');
  return `<div class="panel md-rev"><div class="orig-lbl">참조한 MEL · CDL 버전</div>${['mel', 'cdl'].map(k => `<div><span>A350 ${k.toUpperCase()}</span><b>${b[k] ? esc(label(b[k])) : '이 기기에 불러온 데이터 없음'}</b></div>`).join('')}
    <p class="note">${no === 'MEL·CDL' ? '' : '이 기기에 저장된 데이터의 버전입니다. 현재 유효한 개정판과 같은지 확인하세요.'}${no ? ` ${no} 버전은 데이터 파일을 불러오면 표시됩니다.` : ''}</p>${no ? `<button type="button" class="mel-import noprint">${no} 데이터 불러오기</button>` : ''}</div>`;
};

/** b: 불러온 MEL·CDL 데이터 {mel, cdl}(없으면 null), reg: OFP 등록부호 */
export function renderMel(m, b = { mel: null, cdl: null }, reg = m && m.reg) {
  if (!m || !m.ok) return revs(b) + (m?.warnings || ['MEL / CDL ITEMS를 찾지 못했습니다.']).map(w => `<div class="warn">${esc(w)}</div>`).join('');
  const n = m.items.length, tr = m.items.filter(i => i.trunc).length;
  let h = revs(b) + m.warnings.map(w => `<div class="warn">${esc(w)}</div>`).join('');
  const sum = n ? [m.counts.MEL && `MEL ${m.counts.MEL}`, m.counts.CDL && `CDL ${m.counts.CDL}`, m.items.length - m.counts.MEL - m.counts.CDL && `기타 ${m.items.length - m.counts.MEL - m.counts.CDL}`].filter(Boolean).join(' · ') : 'MEL / CDL 항목 없음 (NIL)';
  h += `<div class="rc-sum ${n ? 'chk' : 'ok'}">${sum}
    <span class="note">${esc(m.reg || '')}${m.reg ? ' · ' : ''}DISPATCH RELEASE INFORMATION 기준</span></div>`;

  if (n) {
    h += `<div class="panel"><table class="rc-t mel-t"><thead><tr><th>구분</th><th>항목 번호</th><th>내용 (OFP 원문)</th><th>ATA</th></tr></thead><tbody>`;
    for (const it of m.items) {
      h += `<tr${it.trunc ? ' class="st-chk"' : ''}>
        <td><span class="mel-ty mel-${esc(it.type.toLowerCase())}">${esc(it.type)}</span></td>
        <td class="mel-ref">${esc(it.ref)}</td>
        <td class="mel-d">${esc(it.desc)}${it.trunc ? ' <span class="chip mel-cut">끝 잘림?</span>' : ''}</td>
        <td class="note">${it.ata ? `${esc(it.ata)}${it.ataName ? ' ' + esc(it.ataName) : ''}` : ''}</td></tr>`;
    }
    h += `</tbody></table></div>`;
    if (tr) h += `<p class="note">“끝 잘림?” — OFP는 설명을 일정 길이(약 40자)에서 잘라 출력합니다. 전체 문구·조건(O)(M) 절차는 테크로그·MEL(DDPG) 원문으로 확인하세요.</p>`;
  }
  h += melDetail(m, b.mel, reg) + cdlDetail(m, b.cdl, reg);
  if (m.notes.length) h += `<div class="grp">디스패치 노트 <span class="ln"></span></div><div class="panel">${m.notes.map(t => `<div class="mel-note">${esc(t)}</div>`).join('')}</div>`;
  h += `<details class="panel"><summary class="orig-lbl" style="cursor:pointer">OFP 원문</summary><pre class="rc-src" style="white-space:pre-wrap">${esc([m.release, m.releaseLine, '', ...m.raw].filter(x => x != null).join('\n'))}</pre></details>`;
  h += `<p class="note">OFP에 적힌 디스패치 시점의 MEL/CDL 목록입니다. 항공기 탑승 후 테크로그·ECAM 상태와 대조하세요. ATA 장 이름은 참고용입니다.</p>`;
  return h;
}
