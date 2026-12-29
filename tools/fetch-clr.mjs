// AIP에서 clearance 요청 시점을 읽어 data/clr.json을 갱신한다 (.github/workflows/clr.yml이 매주 실행)
// 사용: node tools/fetch-clr.mjs [--aip=<aip 저장소 폴더>]
// - 공개 웹 AIP(한국·홍콩·태국·스페인·뉴질랜드)는 원본 페이지이므로 숫자가 바뀌면 바로 반영한다. 이전 값은 판(ed)으로 남는다
// - 일본은 로그인이 필요해 비공개 aip 저장소의 추출 글을 쓴다(폴더를 준 경우만). PDF에서 뽑은 글이라 숫자가 바뀌면 반영하지 않고 hold로 표시한다(원본 확인 뒤 clr.js를 고친다)
// - 문구를 못 찾거나 숫자가 서로 다르면 이전 값을 그대로 두고 확인 날짜도 바꾸지 않는다. AIP 원문은 저장하지 않는다
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BASE } from '../clr.js';

const DAY = 86400000, iso = t => new Date(t).toISOString().slice(0, 10);
const UA = { 'User-Agent': 'ofp-clr/1.0 (personal use; github.com/Airbusdriver/ofp)' };
async function get(url, bin) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return bin ? Buffer.from(await r.arrayBuffer()) : await r.text(); }
    catch (e) { if (i >= 3) throw new Error(`${url}: ${e.cause?.code || e.message}`); await new Promise(r => setTimeout(r, [5, 15, 40][i] * 1000)); }
  }
}
/** HTML → 한 줄 글. 삭제 표시된 글은 뺀다 */
export const plain = h => h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<(\w+)\b[^>]*class="[^"]*Deleted[^"]*"[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<del\b[\s\S]*?<\/del>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&(?:minus|ndash|#8722|#8211|#x2212);/gi, '-').replace(/[−–—]/g, '-').replace(/\s+/g, ' ');
export const RE = {
  RKSI: /TOBT - ?(\d+) ?minutes ?(?:\([^)]*\) ?)?to \+ ?(\d+) ?minutes/g,
  VHHH: /Request for Departure Clearance Downlink.{0,60}?not more than (\d+) minutes prior to EOBT/g,
  VTBS: /\(RCD\) no earlier than (\d+) minutes prior to Target Start-?up Approval Time/gi,
  LEMD: /DCL.{0,120}?maximum of (\d+) minutes before the TOBT/g,
  LEBL: /ATC authorization from (\d+) minutes prior to their TOBT/g,
  NZAA: /DELIVERY up to a maximum (?:of )?(\d+) minutes prior to start/gi,
  RJAA: /Send RCD message at (\d+) minutes/g, RJGG: /Send RCD message at (\d+) minutes/g, RJFF: /Send RCD message at (\d+) minutes/g,
  RJTT: /Send RCD (\d+) minutes before/g, RJBB: /KANSAI DELIVERY (\d+) minutes prior/g,
};
/** 문구가 있고 숫자가 모두 같을 때만 값을 돌려준다 */
export function pick(icao, text) {
  const all = [...text.matchAll(RE[icao])].map(m => [+m[1], m[2] == null ? null : +m[2]]);
  if (!all.length) throw new Error('문구를 찾지 못함');
  if (new Set(all.map(String)).size > 1) throw new Error(`숫자가 서로 다름 ${JSON.stringify(all)}`);
  if (!(all[0][0] >= 1 && all[0][0] <= 120)) throw new Error('범위 밖');
  return { m: all[0][0], e: all[0][1] };
}
/** 이전 기록에 이번에 읽은 판을 합친다. 값이 같으면 판을 늘리지 않는다 */
export function merge(old, eds, today, meta = {}) {
  const ed = (old?.ed || []).map(x => ({ ...x }));
  for (const n of eds.sort((a, b) => a.from.localeCompare(b.from))) {
    for (let i = ed.length - 1; i >= 0; i--) if (ed[i].from >= n.from) ed.splice(i, 1); // 같은 판을 다시 읽었거나 앞으로 나올 판이 바뀜
    const p = ed[ed.length - 1]; if (!p || p.m !== n.m || p.e !== n.e) ed.push(n);
  }
  return { ...meta, ed: ed.slice(-3), chk: today };
}
const airac = n => iso(Date.UTC(2026, 11, 24) + n * 28 * DAY);
const NOW = Date.now(), TODAY = iso(NOW), cyc = Math.floor((NOW - Date.UTC(2026, 11, 24)) / (28 * DAY));

const SRC = {
  async RKSI() {
    const B = 'https://aim.koca.go.kr/eaipPub/Package/', h = await get(`${B}history-en-GB.html`), pk = [...new Set([...h.matchAll(/href="((\d{4}-\d{2}-\d{2})(?:-AIRAC)?)\/html\/index-en-GB\.html"/g)].map(m => m[1]))].sort();
    const use = [...pk.filter(p => p.slice(0, 10) <= TODAY).slice(-1), ...pk.filter(p => p.slice(0, 10) > TODAY)];
    if (!use.length) throw new Error('묶음 없음');
    return Promise.all(use.map(async p => ({ from: p.slice(0, 10), t: await get(`${B}${p}/html/eAIP/KR-AD-2.RKSI-en-GB.html`) })));
  },
  async VHHH() {
    const B = 'https://www.ais.gov.hk/', j = JSON.parse((await get(`${B}ais.json`)).replace(/^\uFEFF/, '')), am = j.amdt.filter(a => /^\d{4}-\d{2}-\d{2}$/.test(a.effDate)).sort((a, b) => a.effDate.localeCompare(b.effDate));
    const loc = `eaip_${j.amdt[0].pubDate.replaceAll('-', '')}`, use = [...am.filter(a => a.effDate <= TODAY).slice(-1), ...am.filter(a => a.effDate > TODAY)];
    return Promise.all(use.map(async a => ({ from: a.effDate, t: await get(`${B}${loc}/${a.effDate}-000000/html/eAIP/VH-AD-2-VHHH-en-US.html`) })));
  },
  async VTBS() { // 주소에 판 날짜가 있다. 현재 주기부터 거슬러 올라가 있는 판을 쓰고, 다음 판이 있으면 함께 읽는다
    const at = async n => { const from = airac(n), t = await get(`https://aip.caat.or.th/${from}-AIRAC/html/eAIP/VT-AD-2.VTBS-en-GB.html`); return t && { from, t }; };
    const out = []; for (let n = cyc; n > cyc - 8 && !out.length; n--) { const x = await at(n); if (x) out.push(x); }
    const nx = await at(cyc + 1); if (nx) out.push(nx);
    if (!out.length) throw new Error('판을 찾지 못함'); return out;
  },
  LEMD: () => spain('LEMD'), LEBL: () => spain('LEBL'),
  async NZAA() {
    const b = await get('https://www.aip.net.nz/assets/AIP/Aerodrome-Charts/Auckland-NZAA/NZAA_53.04_53.05.pdf', true); if (!b) throw new Error('파일 없음');
    const f = join(mkdtempSync(join(tmpdir(), 'clr-')), 'a.pdf'); writeFileSync(f, b);
    const t = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' '), d = /Effective:? (\d{1,2}) ([A-Z]{3}) (\d{2})\b/i.exec(t); if (!d) throw new Error('판 날짜 없음');
    return [{ from: iso(Date.parse(`${d[1]} ${d[2]} 20${d[3]} UTC`)), t }];
  },
};
async function spain(a) {
  const t = await get(`https://aip.enaire.es/AIP/contenido_AIP/AD/AD2/${a}/LE_AD_2_${a}_en.html`); if (!t) throw new Error('쪽 없음');
  const d = [...plain(t).matchAll(/WEF (\d{2})-([A-Z]{3})-(\d{2})/g)].map(m => iso(Date.parse(`${m[1]} ${m[2]} 20${m[3]} UTC`))).filter(x => x <= TODAY).sort(); if (!d.length) throw new Error('판 날짜 없음');
  return [{ from: d[d.length - 1], t }];
}
const META = { NZAA: { ref: '시동', how: '음성', sec: 'NZAA AD 2 - 53.4' } }; // clr.js에 없는 공항

async function main() {
  const F = new URL('../data/clr.json', import.meta.url), old = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : { air: {} }, air = { ...old.air }, log = [];
  const prev = a => old.air[a] || (BASE[a]?.ed ? { ed: BASE[a].ed, chk: BASE[a].chk } : null);
  for (const [a, src] of Object.entries(SRC)) {
    try {
      const eds = (await src()).map(x => { if (!x.t) throw new Error(`${x.from} 쪽 없음`); const v = pick(a, plain(x.t)); return { from: x.from, m: v.m, e: v.e ?? BASE[a]?.ed?.[0].e ?? null }; }), p = prev(a);
      air[a] = merge(p, eds, TODAY, META[a]);
      log.push(`${JSON.stringify(p?.ed) === JSON.stringify(air[a].ed) ? '같음' : '갱신'} ${a} ${JSON.stringify(eds)}`);
    } catch (e) { log.push(`실패 ${a} ${e.message}`); }
  }
  const dir = process.argv.find(x => x.startsWith('--aip='))?.slice(6);
  if (dir) {
    const pk = readdirSync(join(dir, 'data/JP')).filter(x => /^\d{4}-\d{2}-\d{2}_/.test(x)).sort(), cur = pk.filter(x => x.slice(0, 10) <= TODAY).slice(-1);
    for (const a of ['RJAA', 'RJTT', 'RJBB', 'RJGG', 'RJFF']) try {
      const p = prev(a), now = p.ed[p.ed.length - 1], vals = [...cur, ...pk.filter(x => x.slice(0, 10) > TODAY)].map(x => pick(a, readFileSync(join(dir, 'data/JP', x, `${a}.txt`), 'utf8').replace(/\s+/g, ' ')).m);
      if (!vals.length) throw new Error('판 없음');
      air[a] = vals.every(v => v === now.m) ? { ed: p.ed, chk: TODAY } : { ed: p.ed, chk: p.chk, hold: true };
      log.push(`${air[a].hold ? '확인 필요' : '같음'} ${a} ${vals}`);
    } catch (e) { log.push(`실패 ${a} ${e.message}`); }
  }
  mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
  writeFileSync(F, JSON.stringify({ format: 'clr-v1', air: Object.fromEntries(Object.entries(air).sort()) }, null, 1) + '\n');
  writeFileSync(new URL('../data/clr-report.txt', import.meta.url), `${TODAY}\n${log.join('\n')}\n`); console.log(log.join('\n'));
  if (log.every(l => l.startsWith('실패'))) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
