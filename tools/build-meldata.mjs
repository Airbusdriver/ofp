// build-meldata.mjs — A350 MEL PDF → 앱에서 불러오는 MEL 데이터 파일(ofp-mel-v1)
// 사용: node tools/build-meldata.mjs <MEL.pdf> <출력.json> [--approved=YYYY-MM-DD]   (poppler의 pdftotext·pdfimages 필요)
//   --approved: 이 REV의 인가일. PDF에는 도장 그림으로만 있어서 눈으로 보고 넣는다. TR 번호는 파일 이름에서 읽는다.
// 결과 파일은 회사 MEL 원문을 담으므로 커밋하지 않는다 (.gitignore: *_mel.json)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [, , pdf, out, ...opt] = process.argv;
if (!pdf || !out) { console.error('사용: node tools/build-meldata.mjs <MEL.pdf> <출력.json>'); process.exit(1); }
const pages = execFileSync('pdftotext', ['-layout', pdf, '-'], { maxBuffer: 1 << 28 }).toString().split('\f');

const NO = '\\d\\d-\\d\\d-\\d\\d(?:-\\d\\d)?';
const COND = new RegExp(`^\\s*(${NO}[A-Z])(?:\\s+(\\S.*))?$`);
const fleetAll = new Set(); let maxDate = 0, dateTxt = '';
const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };

// 쪽 머리(… MINIMUM EQUIPMENT LIST)와 꼬리(KAL A350 FLEET …)를 떼고 본문만 [쪽, 줄]
function body(section) {
  const L = [];
  pages.forEach((pg, i) => {
    const ls = pg.split('\n');
    const h = ls.findIndex(l => /MINIMUM\s+EQUIPMENT LIST/.test(l));
    const f = ls.findIndex(l => /^\s*KAL A350 FLEET/.test(l));
    if (h < 0 || f < 0) return;
    const top = ls.slice(0, h).join(' ');
    const foot = ls.slice(f).join(' ');
    const dm = /(\d\d) ([A-Z]{3}) (\d\d)\s*$/.exec(foot.trim());
    if (dm) { const v = +dm[3] * 10000 + MON[dm[2]] * 100 + +dm[1]; if (v > maxDate) { maxDate = v; dateTxt = `20${dm[3]}-${String(MON[dm[2]]).padStart(2, '0')}-${dm[1]}`; } }
    if (!section.test(top) || !(section.source.includes('ITEMS') ? /MI-\d\d/ : /MO-\d\d/).test(foot) || /MI-00-/.test(foot)) return;
    const seg = ls.slice(h + 1, f).map(l => /Continued (on|from) the (following|previous) page|^\s*Intentionally left blank|^\s*\d{1,2}\s*$|^\s*Impacted DU:/.test(l) ? '' : l.replace(/^\s*\d{1,2} (?=Ident\.:|Applicable to:)/, ''));
    for (const l of seg) L.push([i + 1, l.replace(/\s+$/, '')]);
    L.push([i + 1, '']);
  });
  return L;
}
// Ident. 줄을 기준으로 문서 단위(DU)로 나눈다. 제목은 Ident. 바로 위에 붙어 있는 줄들.
function units(L) {
  const ids = L.flatMap(([, l], k) => /^\s*Ident\.:/.test(l) ? [k] : []);
  const st = ids.map(k => { let s = k; while (s > 0 && L[s - 1][1].trim() && !/^\s*(Ident\.:|Applicable to:)/.test(L[s - 1][1])) s--; return s; });
  return ids.map((k, n) => {
    const head = L.slice(st[n], k), end = n + 1 < ids.length ? st[n + 1] : L.length;
    let j = k + 1; let app = '';
    while (j < end && (/^\s*Applicable to:/.test(L[j][1]) || (/^\s*\*?HL\d{4}/.test(L[j][1]) && app))) app += ' ' + L[j++][1];
    const regs = [...app.matchAll(/HL\d{4}/g)].map(m => m[0]); regs.forEach(r => fleetAll.add(r));
    if (!regs.length && !/\bALL\b/.test(app)) throw new Error(`적용 기번을 못 읽음: ${L[k][0]}쪽 ${L[k][1]}`);
    return { pg: head.length ? head[0][0] : L[k][0], head: head.map(x => x[1]), regs, lines: L.slice(j, end) };
  });
}
// 왼쪽 맞춤은 단위 전체의 최소 들여쓰기로 한다(쪽마다 따로 맞추면 이어지는 쪽에서 상하 관계가 깨진다).
// 쪽이 바뀌는 자리는 "\f쪽번호" 줄로 표시한다. 점선(........)은 줄인다.
function text(lines) {
  const ls = lines.filter(x => x[1].trim()); if (!ls.length) return '';
  const min = Math.min(...ls.map(x => x[1].search(/\S/))), o = []; let p = ls[0][0];
  for (const [q, l] of ls) { if (q !== p) { o.push(`\f${q}`); p = q; } o.push(l.slice(min).replace(/ ?\.{4,} ?/g, ' ····· ').replace(/[\uE000-\uF8FF]/g, '▸')); }
  return o.join('\n');
}
// 로고(551×157) 말고 그림이 있는 쪽 — 글자로 옮길 수 없으므로 화면에서 원문 확인을 안내한다
const figs = new Set(execFileSync('pdfimages', ['-list', pdf], { maxBuffer: 1 << 28 }).toString().split('\n').slice(2).map(l => l.trim().split(/\s+/)).filter(c => c.length > 5 && c[2] === 'image' && !(c[3] === '551' && c[4] === '157')).map(c => +c[0]));
const figOf = lines => { const f = [...new Set(lines.map(x => x[0]))].filter(p => figs.has(p)); return f.length ? { fig: f } : {}; };
const title = head => head.map(l => l.replace(new RegExp(`^\\s*${NO}[A-Z]?(?=\\s|$)`), '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');

/* MEL Items */
const items = [];
for (const u of units(body(/MEL ITEMS/))) {
  const no = u.head.map(l => new RegExp(`^\\s*(${NO})(?=\\s|$)`).exec(l)).find(Boolean)?.[1];
  if (!no) throw new Error(`항목 번호를 못 읽음: ${u.pg}쪽 ${u.head.join(' / ')}`);
  const at = u.lines.flatMap(([, l], k) => { const m = COND.exec(l); return m && m[1].slice(0, -1) === no && u.lines.slice(k + 1, k + 6).some(x => /Repair interval/.test(x[1])) ? [k] : []; });
  if (!at.length) throw new Error(`조건을 못 읽음: ${no} ${u.pg}쪽`);
  const pre = text(u.lines.slice(0, at[0])); // 항목 전체에 적용되는 Note
  at.forEach((a, n) => {
    const seg = u.lines.slice(a, at[n + 1] ?? u.lines.length), m = COND.exec(seg[0][1]);
    const r = seg.findIndex(x => /Repair interval/.test(x[1]));
    const op = [m[2] || '', ...seg.slice(1, r).map(x => x[1].trim())].filter(Boolean).join(' ').replace(/\s+/g, ' ');
    let v = r + 1; while (!seg[v][1].trim()) v++;
    const c = seg[v][1].trim().split(/\s{2,}/);
    if (c.length !== 4) throw new Error(`표를 못 읽음: ${m[1]} ${seg[v][1]}`);
    const raw = seg.slice(v + 1), full = raw.map(x => x[1]).join('\n');
    const d = new Set([...full.matchAll(/<After Door Closed>\s*(Crew Defer|Return To Gate)/g)].map(x => x[1]));
    if (d.size > 1) throw new Error(`Door Close 표시가 둘: ${m[1]}`);
    const it = { id: m[1], t: title(u.head), op, ri: c[0], ni: c[1], nr: c[2], pl: c[3], ad: d.has('Crew Defer') ? 'CD' : d.size ? 'RTG' : '', o: /\(o\)/.test(full), m: /\(m\)/.test(full), pg: seg[0][0], x: text(raw), ...figOf(seg.filter(x => x[1].trim())) };
    if (pre) it.pre = pre;
    if (u.regs.length) it.ac = u.regs;
    items.push(it);
  });
}
/* Operational Procedures */
const ops = []; const known = new Set(items.map(i => i.id));
for (const u of units(body(/MEL OPERATIONAL PROCEDURES/))) {
  const ids = u.head.flatMap(l => { const m = new RegExp(`^\\s*(${NO}[A-Z])(?=\\s|$)`).exec(l); return m ? [m[1]] : []; });
  if (!ids.length) { if (!ops.length) throw new Error('첫 절차 번호 없음'); console.warn(`번호 없는 절차: ${u.pg}쪽 → ${u.head.join(' ').trim() || u.lines.find(x => x[1].trim())?.[1].trim()}`); ops.push({ ids: [], pg: u.pg, x: text(u.lines) }); continue; }
  const p = { ids, pg: u.pg, x: text(u.lines), ...figOf(u.lines.filter(x => x[1].trim())) }; if (u.regs.length) p.ac = u.regs;
  for (const i of ids) if (!known.has(i)) console.warn('항목에 없는 절차', i, u.pg);
  ops.push(p);
}
/* 검사 */
const all = pages.join('\n'), nRI = pages.reduce((n, p) => n + (/MI-\d\d/.test(p.slice(-400)) ? (p.match(/Repair interval/g) || []).length : 0), 0);
const opIds = new Set(ops.flatMap(o => o.ids));
const missing = items.filter(i => i.o && !opIds.has(i.id)).map(i => i.id);
const appr = opt.map(o => /^--approved=(\d{4}-\d\d-\d\d)$/.exec(o)?.[1]).find(Boolean), tr = /TR(\d{4}-\d{3})/.exec(pdf)?.[1];
const rev = /REV (\d\d)\b/.exec(all)?.[1] || '';
console.log({ rev, date: dateTxt, appr, tr, fleet: fleetAll.size, items: items.length, repairTables: nRI, ops: ops.length, opsMissing: missing });
if (nRI !== items.length) throw new Error(`Repair interval 표 ${nRI}개와 조건 ${items.length}개가 다름`);
writeFileSync(out, JSON.stringify({ format: 'ofp-mel-v1', type: 'A350', rev, date: dateTxt, ...(tr ? { tr } : {}), ...(appr ? { appr } : {}), fleet: [...fleetAll].sort(), items, ops: ops.filter(o => o.ids.length) }));
