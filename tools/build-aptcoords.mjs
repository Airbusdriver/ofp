// tools/build-aptcoords.mjs — OurAirports airports.csv → aptcoords.js (공항 좌표 확장표)
// 사용법: node tools/build-aptcoords.mjs <airports.csv>
//   csv 받기: https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv (퍼블릭 도메인, 커밋하지 않음)
// 포함 기준: 4글자 ICAO 코드(icao_code, 없으면 ident) 중 large·medium 공항, small은 정기편(scheduled_service=yes)이 있는 곳만. 좌표는 소수 둘째 자리.
import fs from 'node:fs';
const src = process.argv[2];
if (!src) { console.error('사용법: node tools/build-aptcoords.mjs <airports.csv>'); process.exit(1); }
const s = fs.readFileSync(src, 'utf8');
const rows = []; let r = [], f = '', q = false;
for (let i = 0; i < s.length; i++) {
  const c = s[i];
  if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
  else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; } else if (c !== '\r') f += c;
}
const h = rows[0], ix = n => h.indexOf(n), r2 = v => Math.round(v * 100) / 100;
const out = {};
for (const x of rows.slice(1)) {
  // 코드: icao_code가 있으면 그것(신설 공항은 ident가 'CN-0418' 같은 내부 번호이고 icao_code에 실제 코드가 있다), 없으면 ident
  const ic = x[ix('icao_code')], id = /^[A-Z]{4}$/.test(ic) ? ic : x[ix('ident')], ty = x[ix('type')];
  if (!/^[A-Z]{4}$/.test(id) || !/^(large|medium|small)_airport$/.test(ty)) continue;
  if (ty === 'small_airport' && x[ix('scheduled_service')] !== 'yes') continue;
  const la = +x[ix('latitude_deg')], lo = +x[ix('longitude_deg')];
  if (!isFinite(la) || !isFinite(lo)) continue;
  out[id] = [r2(la), r2(lo)];
}
const ents = Object.keys(out).sort().map(k => `${k}:[${out[k][0]},${out[k][1]}]`);
const lines = []; let cur = '  ';
for (const e of ents) { if ((cur + e + ', ').length > 150) { lines.push(cur.trimEnd()); cur = '  '; } cur += e + ', '; }
lines.push(cur.trimEnd());
const date = new Date().toISOString().slice(0, 10);
fs.writeFileSync('aptcoords.js', `// aptcoords.js — 공항 좌표 확장표 (ICAO → [위도, 경도], 소수 둘째 자리 ≈ 1km). 지도 탭의 REFILE·ERA·EDTO 교체공항 표시용
// 출처: OurAirports airports.csv (퍼블릭 도메인, https://ourairports.com/data/), ${date} 받음.
// 포함: 4글자 ICAO 코드 중 large·medium 공항 + 정기편이 있는 small 공항 (${ents.length}곳). 헬기장·폐쇄·정기편 없는 소형 비행장은 제외.
// 직접 확인해 둔 core.js AIRPORTS가 우선이고, 여기 값은 그 위에서 없는 공항을 채운다. 만드는 법: node tools/build-aptcoords.mjs <airports.csv>
export const APT_COORDS = {\n${lines.join('\n')}\n};\n`);
console.log(`aptcoords.js ${ents.length}곳`);
