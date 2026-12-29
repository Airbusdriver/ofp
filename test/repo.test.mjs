// 배포 실수 방지: 오프라인 저장 목록·버전·공개 금지 자료·이름
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { read } from './helpers.mjs';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' }).split('\n').filter(Boolean);
const sw = read('sw.js');

test('앱 파일이 모두 오프라인 저장 목록에 있다', () => {
  const app = files.filter(f => /\.(js|mjs|html|png|webmanifest)$/.test(f) && !/^(test|tools|\.github)\//.test(f) && f !== 'sw.js');
  const listed = new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]));
  assert.deepEqual(app.filter(f => !listed.has(f)), [], 'sw.js FILES 또는 ADDON_FILES에 추가');
  assert.deepEqual([...listed].filter(f => !f.endsWith('/') && !files.includes(f)), [], 'sw.js 목록에 있으나 없는 파일');
});

test('app.js와 sw.js의 버전이 같다', () => {
  assert.equal(/const VERSION = 'nf-v([\d.]+)'/.exec(sw)[1], /APP_VERSION = '([\d.]+)'/.exec(read('app.js'))[1]);
});

test('회사 자료를 공개 저장소에 올리지 않는다', () => {
  assert.deepEqual(files.filter(f => /\.pdf$|_(mel|cdl|ko)\.json$|Best_Practice|^(ofp-samples|samples|local)\//i.test(f)), []);
});

test('광고 차단에 걸리는 이름(ad-, ads, banner)을 쓰지 않는다', () => {
  const bad = files.filter(f => /\.(js|html)$/.test(f) && !/^(airports|mapdata|tools|test)\//.test(f))
    .flatMap(f => [...read(f).matchAll(/(?:class|id)="([^"$]+)"/g)].flatMap(m => m[1].split(/\s+/)).filter(c => /^(ads?|banner)(-|$)/i.test(c)).map(c => `${f}: ${c}`));
  assert.deepEqual(bad, []);
});

test('지도 탭은 OFP 줄의 항로 대조 바로 오른쪽에 있다 (NOTAM 줄에 없음)', () => {
  const app = read('app.js');
  const tabs = [...app.match(/const TABS = \[([\s\S]*?)\n\];/)[1].matchAll(/\['(\w+)',/g)].map(m => m[1]);
  assert.equal(tabs[tabs.indexOf('rte') + 1], 'map');
  const notamTabs = app.match(/const NOTAM_TABS = \[([^\]]*)\]/)[1];
  assert.ok(!/'map'/.test(notamTabs) && /'apmap'/.test(notamTabs), '공항 지도는 NOTAM 줄에 둔다');
});
