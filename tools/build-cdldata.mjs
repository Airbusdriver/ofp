// build-cdldata.mjs — A350 CDL PDF → 앱에서 불러오는 CDL 데이터 파일(ofp-cdl-v1)
// 사용: node tools/build-cdldata.mjs <CDL.pdf> <출력.json> [--approved=YYYY-MM-DD]   (poppler·ImageMagick 필요)
//   --approved: 인가일. PDF에는 도장 그림으로만 있어서 눈으로 보고 넣는다.
// 결과 파일은 회사 CDL 원문·그림을 담으므로 커밋하지 않는다 (.gitignore: *_cdl.json)
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [, , pdf, out, ...opt] = process.argv;
if (!pdf || !out) { console.error('사용: node tools/build-cdldata.mjs <CDL.pdf> <출력.json> [--approved=YYYY-MM-DD]'); process.exit(1); }
const run = (c, a) => execFileSync(c, a, { maxBuffer: 1 << 28 }).toString();
const pages = run('pdftotext', ['-layout', pdf, '-']).split('\f');
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const iso = s => { const m = /(\d\d) ([A-Z]{3}) (\d\d)/.exec(s); return `20${m[3]}-${String(MON.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1]}`; };

function text(lines) {
  const ls = lines.filter(x => x[1].trim()); if (!ls.length) return '';
  const min = Math.min(...ls.map(x => x[1].search(/\S/))), o = []; let p = ls[0][0];
  for (const [q, l] of ls) {
    if (q !== p) { o.push(`\f${q}`); p = q; }
    let s = l.slice(min).replace(/[\uE000-\uF8FF]/g, '▸');
    s = s.replace(/(\S) {12,}(?=\S)/g, '$1   ·   '); // 표의 넓은 칸 사이(항목 번호 · Quantity installed / 이름 · 수량)
    o.push(s);
  }
  return o.join('\n');
}
// 본문 줄 [쪽, 줄, 구역] — 구역: "27-21" 또는 GEN-LIM 등
const L = [];
pages.forEach((pg, i) => {
  const ls = pg.split('\n'), h = ls.findIndex(l => /CONFIGURATION DEVIATION LIST/.test(l)), f = ls.findIndex(l => /^\s*KAL A350 FLEET/.test(l));
  if (h < 0 || f < 0) return;
  const sec = /(\d\d-\d\d|GEN-(?:INTR|LIM|PERF)) P \d+\/\d+/.exec(ls[f])?.[1]; if (!sec) return;
  for (const l of ls.slice(h + 1, f)) L.push([i + 1, /Continued (on|from) the (following|previous) page|^\s*Intentionally left blank|^\s*\d{1,2}\s*$|^\s*Criteria:/.test(l) ? '' : l.replace(/^(\s*)\d{1,2}(?= Applicable to:)/, '$1  ').trimEnd(), sec]);
  L.push([i + 1, '', sec]);
});
const fleet = [...new Set(pages.find(p => /AIRCRAFT ALLOCATION TABLE/.test(p) && /MSN/.test(p)).match(/HL\d{4}/g))].sort();
const at = L.flatMap(([, l], k) => /^\s*Applicable to:/.test(l) ? [k] : []);
const start = at.map(k => { let s = k; while (s > 0 && !L[s - 1][1].trim()) s--; while (s > 0 && L[s - 1][1].trim() && L[s - 1][2] === L[k][2]) s--; return s; });
const items = [], gen = [], ill = [];
at.forEach((k, n) => {
  const [pg, , sec] = L[k], end = n + 1 < at.length ? start[n + 1] : L.length;
  let j = k, app = ''; do app += ' ' + L[j++][1]; while (/^\s*HL\d{4}/.test(L[j]?.[1] || ''));
  const regs = app.match(/HL\d{4}/g) || []; if (!regs.length && !/\bALL\b/.test(app)) throw new Error(`적용 기번을 못 읽음 ${pg}쪽`);
  const head = L.slice(start[n], k).map(x => x[1].trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  const lines = L.slice(j, end), u = { pg, ...(regs.length ? { ac: regs } : {}) };
  if (sec.startsWith('GEN')) gen.push({ sec, t: head, pg, x: text(lines) });
  else if (/^ILLUSTRATION/.test(head)) ill.push({ id: sec, ...u });
  else {
    if (!head.startsWith(sec + ' ')) throw new Error(`제목을 못 읽음 ${pg}쪽: ${head}`);
    const x = text(lines), flat = x.replace(/\s+/g, ' ');
    const not = [...flat.matchAll(/(?:Must not be combined with|chapter, except)(.*?)(?= \d\. |•|– or –| Refer to \d\d-\d\d Illustration|$)/g)].flatMap(m => m[1].match(/\b\d\d-\d\d\b/g) || []);
    items.push({ id: sec, t: head.slice(sec.length + 1), ...u, m: /\(m\)/.test(x), x, ...(not.length ? { not: [...new Set(not)] } : {}) });
  }
});
/* 그림 */
const dir = mkdtempSync(join(tmpdir(), 'cdl-'));
try {
  run('pdfimages', ['-p', '-j', pdf, join(dir, 'i')]);
  const list = run('pdfimages', ['-list', pdf]).split('\n').slice(2).map(l => l.trim().split(/\s+/)).filter(c => +c[3] > 1000);
  const files = readdirSync(dir);
  for (const g of ill) {
    const c = list.filter(c => +c[0] === g.pg); if (c.length !== 1) throw new Error(`그림 ${c.length}개: ${g.id} ${g.pg}쪽`);
    const f = files.find(f => f.endsWith(`-${c[0][1].padStart(3, '0')}.jpg`)); if (!f) throw new Error(`그림 파일 없음 ${g.pg}쪽`);
    const w = join(dir, 'o.webp'); run('convert', [join(dir, f), '-resize', '900', '-strip', '-quality', '55', w]);
    g.img = readFileSync(w).toString('base64');
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
/* 검사 */
const secs = new Set(L.map(x => x[2]).filter(s => /^\d/.test(s))), miss = [...secs].filter(s => !items.some(i => i.id === s)), noIll = [...secs].filter(s => !ill.some(i => i.id === s));
const rev = /REV (\d\d)\b/.exec(pages[1])?.[1], date = iso(/ISSUE DATE: (.*)/.exec(pages[0])[1]), appr = opt.map(o => /^--approved=(\d{4}-\d\d-\d\d)$/.exec(o)?.[1]).find(Boolean);
const tr = /TR(\d{4}-\d{3})/.exec(pdf)?.[1];
console.log({ rev, date, appr, tr, fleet: fleet.length, sections: secs.size, items: items.length, gen: gen.map(g => g.t), ill: ill.length, miss, noIll });
if (miss.length || !rev) throw new Error('빠진 항목이 있음');
writeFileSync(out, JSON.stringify({ format: 'ofp-cdl-v1', type: 'A350', rev, date, ...(tr ? { tr } : {}), ...(appr ? { appr } : {}), fleet, items, gen, ill }));
