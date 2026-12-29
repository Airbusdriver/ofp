// 지도 탭 항공기 위치 계산 (live.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../live.js';

const near = (a, b, e = .01) => Math.abs(a - b) < e, M = 60000, t0 = Date.UTC(2030, 0, 1, 15, 30);
const ok = (c, m, x) => assert.ok(c, `${m} ${x === undefined ? '' : JSON.stringify(x)}`);
test('항공기 위치: 이륙 전·순항·지점 위·도착 후, 날짜변경선, 시간 보간, ATO, GPS 좌표', () => {
const P=(name,lat,lon,cum)=>({name,lat,lon,cum});
const T=L.buildTrack([P('A',0,0,0),P('B',0,10,60),P('C',0,20,120)]), b=L.baseOf(T,t0,null);
let e=L.estimate(T,b,t0-5*M); ok(e.st==='pre'&&e.lon===0&&near(e.hdg,90),'이륙 전',e);
e=L.estimate(T,b,t0); ok(e.st==='enr'&&near(e.lon,0),'이륙 순간',e);
e=L.estimate(T,b,t0+30*M); ok(near(e.lon,5)&&near(e.hdg,90),'순항',e);
e=L.estimate(T,b,t0+60*M); ok(near(e.lon,10)&&near(e.hdg,90)&&e.from===1,'지점 위 방위',e);
e=L.estimate(T,b,t0+120*M); ok(e.st==='arr'&&near(e.lon,20)&&near(e.hdg,90),'도착',e);
e=L.estimate(T,b,t0+9e9); ok(e.st==='arr'&&near(e.lon,20),'도착 후',e); ok(L.estimate(T,null,t0)===null,'기준 없음');
e=L.estimate(T,L.baseOf(T,t0,{i:1,t:t0+70*M}),t0+100*M); ok(near(e.lon,15),'ATO 10분 늦음',e);
e=L.estimate(T,L.baseOf(T,null,{i:1,t:t0+70*M}),t0+70*M); ok(near(e.lon,10),'이륙 없이 ATO');
// 날짜변경선(펼친 경도), 양방향
let D=L.buildTrack([P('A',45,170,0),P('B',45,190,60),P('C',50,235,240)]); let pv=null;for(let c=0;c<=240;c+=.5){const q=L.atCum(D,c);ok(q.lon>=169.9&&q.lon<=235.1&&(pv==null||q.lon-pv<2&&q.lon>=pv),'동쪽 변경선',[c,q.lon]);pv=q.lon}
D=L.buildTrack([P('A',50,-125,0),P('B',45,-170,60),P('C',45,-190,120),P('E',37,-233,240)]);pv=null;for(let c=0;c<=240;c+=.5){const q=L.atCum(D,c);ok(pv==null||q.lon<=pv+1e-9&&pv-q.lon<2,'서쪽 변경선',[c,q.lon]);pv=q.lon}
let g=L.project(D,45,175,90); ok(g.on&&g.lon<-180,'GPS 경도 펼치기',g);
// 극지 근처
D=L.buildTrack([P('A',85,20,0),P('B',85,200,60)]); e=L.atCum(D,30); ok(e.lat>89&&Number.isFinite(e.lon)&&Number.isFinite(e.hdg??0),'극지',e);
// 누락 보간·중복·잘못된 값
let F=L.buildTrack([P('A',0,0,0),P('X',0,5),P('Y',0,15,NaN),P('C',0,20,120)]); ok(near(F[1].cum,30,.1)&&near(F[2].cum,90,.1)&&F[1].filled,'시간 보간',F);
F=L.buildTrack([P('A',0,0,0),P('B',0,10,60),P('B2',0,10,60),P('B3',0,10,60),P('C',10,10,120)]);for(const c of[0,59.99,60,60.01,119,120]){e=L.atCum(F,c);ok(e.hdg!=null&&Number.isFinite(e.lat),'중복 지점',[c,e])} ok(near(L.atCum(F,60).hdg,0),'중복 지점 방위',L.atCum(F,60));
ok(L.buildTrack([P('A',0,0,0),P('B',0,1,50),P('C',0,2,40)])===null,'시간 역행'); ok(L.buildTrack([P('A',0,0,0)])===null&&L.buildTrack(null)===null&&L.buildTrack([P('A',0,0),P('B',0,1,3)])===null,'항로 없음');
F=L.buildTrack([P('A',1,1,0),P('X',1,1),P('B',1,1,10)]);ok(near(F[1].cum,5)&&L.atCum(F,5).hdg===null,'모두 같은 점',F);
// HHMM 날짜
const z=s=>Date.parse(s+':00Z'); ok(L.nearHHMM('2350',z('2026-12-29T00:10'))===z('2026-12-28T23:50'),'자정 전'); ok(L.nearHHMM('0010',z('2026-12-28T23:50'))===z('2026-12-29T00:10'),'자정 후'); ok(L.nearHHMM('2400',0)===null&&L.nearHHMM('1260',0)===null&&L.nearHHMM('12',0)===null,'형식');
// ATO 검사
ok(L.checkAto(null,t0,t0,t0).err&&L.checkAto(t0+5*M,t0,null,t0).err&&L.checkAto(t0-M,t0,t0,t0).err&&L.checkAto(t0+90*M,t0+20*M,t0,t0+90*M).ask&&!L.checkAto(t0+25*M,t0+20*M,t0,t0+25*M).ask,'ATO 검사');
// GPS 수신
const c=(o,ts)=>({coords:{latitude:10,longitude:20,accuracy:10,heading:null,...o},timestamp:ts??t0});
let f=L.takeFix(c({}),null,t0); ok(f&&f.hdg===null,'첫 좌표'); let f2=L.takeFix(c({longitude:20.0001}),f,t0+2000); ok(f2.hdg===null,'제자리'); f2=L.takeFix(c({longitude:20.1}),f2,t0+4000); ok(near(f2.hdg,90,.1),'계산 방위',f2); let f3=L.takeFix(c({longitude:20.1}),f2,t0+6000); ok(near(f3.hdg,90,.1),'같은 좌표면 방위 유지',f3);
ok(L.takeFix(c({heading:NaN}),null,t0).hdg===null&&L.takeFix(c({heading:-1}),null,t0).hdg===null&&L.takeFix(c({heading:360}),null,t0).hdg===0,'heading'); ok(!L.takeFix(c({accuracy:9000}),null,t0)&&!L.takeFix(c({latitude:NaN}),null,t0)&&!L.takeFix(null,null,t0)&&!L.takeFix(c({},t0-60000),null,t0)&&L.takeFix(c({},0),null,t0),'버릴 좌표');
g=L.project(T,3,10,null);ok(near(g.off,180,1)&&!g.on,'항로 이탈',g);
});
