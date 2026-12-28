// airports/list.txt의 공항 중 아직 지도가 없는 것만 받는다 (GitHub Actions용, 서버 부담을 줄이려고 하나씩 천천히).
//   node tools/fetch-airports.mjs [--all]   → --all이면 이미 있는 공항도 다시 받는다
// 결과는 airports/report.txt에 남긴다.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), ap = path.join(root, 'airports');
const ids = fs.readFileSync(path.join(ap, 'list.txt'), 'utf8').split('\n').map(l => l.replace(/#.*/, '').trim()).filter(l => /^[A-Z]{4}$/.test(l));
const todo = ids.filter(i => process.argv.includes('--all') || !fs.existsSync(path.join(ap, `${i}.js`)));
const sleep = s => new Promise(r => setTimeout(r, s * 1000)), log = [];
for (const [n, id] of todo.entries()) {
  if (n) await sleep(15);
  for (let t = 1; t <= 3; t++) {
    try { log.push(execFileSync('node', [path.join(root, 'tools/build-airport.mjs'), id], { encoding: 'utf8', stdio: 'pipe' }).split('\n')[0]); break; }
    catch (e) {
      const m = (String(e.stderr).match(/Error: (.*)/) || [, String(e.message)])[1];
      log.push(`${id}: 실패 ${t}회 — ${m}`);
      if (/Overpass 40[36]|요소가 없습니다/.test(m)) break; // 거절·빈 결과는 다시 시도하지 않는다
      if (t < 3) await sleep(60 * t);
    }
  }
}
fs.writeFileSync(path.join(ap, 'report.txt'), log.join('\n') + '\n');
console.log(log.join('\n'));
