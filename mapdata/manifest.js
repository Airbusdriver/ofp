// mapdata/manifest.js — 지도 배경 파일 목록 (tools/build-mapdata.mjs가 만든다)
// layer: land(해안선·땅) | lakes(호수) | borders(국경선) | fir(FIR 경계)
// minK: 화면에서 경도 1°가 이 픽셀 수 이상일 때 이 파일을 쓴다. 같은 layer에 파일이 여러 개면 확대할수록 정밀한 것으로 바뀐다
// 목록이 비어 있으면 지도 탭은 격자 위에 항로와 NOTAM만 그린다
export default [
  {
    "layer": "fir",
    "file": "./mapdata/fir-vatspy.js",
    "minK": 0,
    "credit": "FIR 경계 VATSIM vatspy-data-project (CC BY-SA 4.0, FIR 단위로 가공, creativecommons.org/licenses/by-sa/4.0)"
  },
  {
    "layer": "borders",
    "file": "./mapdata/borders-50.js",
    "minK": 5,
    "credit": "Natural Earth (퍼블릭 도메인)"
  },
  {
    "layer": "lakes",
    "file": "./mapdata/lakes-50.js",
    "minK": 6,
    "credit": "Natural Earth (퍼블릭 도메인)"
  },
  {
    "layer": "land",
    "file": "./mapdata/land-110.js",
    "minK": 0,
    "credit": "Natural Earth (퍼블릭 도메인)"
  },
  {
    "layer": "land",
    "file": "./mapdata/land-50.js",
    "minK": 12,
    "credit": "Natural Earth (퍼블릭 도메인)"
  }
];
