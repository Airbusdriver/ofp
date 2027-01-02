# CLAUDE.md — OFP SUMMARY (저장소 이름: ofp)

이 파일은 Claude Code가 이 저장소에서 작업할 때마다 먼저 읽는 지침이다.
아래 내용은 claude.ai 프로젝트 "OFP 추출"에서 사용자와 정한 사항을 옮겨 적은 것이다.

## 프로젝트 목적
비행할 때 쓰는 OFP 안의 데이터를 뽑아서 비행 중에 편하게 쓰는 것이 목적이다. 예를 들면:
- NOTAM이 너무 많으므로 해당되는 것만 골라서 원문(raw)과 해석본으로 보여준다.
- OFP 요약 내용을 FMS에 입력하기 좋은 형태로 정리한다.

## 사용 환경 (중요)
- **주 사용 기기: 회사 EFB로 쓰는 iPad. 브라우저는 Safari와 Chrome을 모두 쓴다 (홈 화면 PWA 포함).**
- iPad의 Chrome도 Safari와 같은 WebKit 엔진이므로, 새 기능은 Safari와 Chrome(iPad) 양쪽에서 확인한다. Chrome 데스크톱 전용 API(File System Access API 등)는 쓰지 않는다.
- 저장 데이터(번역 파일, 설정, 이륙시간 입력값)는 브라우저·홈 화면 앱마다 따로 저장되어 서로 공유되지 않는다.
- 기내에서는 네트워크가 없을 수 있으므로 모든 기능은 **오프라인으로, 기기 안에서만** 동작해야 한다. 외부 서버나 API로 데이터를 보내지 않는다. 예외 없이 지키되, 게이트 자료(gate.js)처럼 같은 주소의 정적 파일을 **내려받기만** 하는 것은 허용한다(편명 등 OFP 값을 요청에 넣지 않음, 받지 못해도 앱은 그대로 동작). **예외: ATIS(atis.js, 사용자 결정 2026-12-29)** — 사용자가 설정에 키를 넣은 경우에만 airframes.io에 API 키와 OFP에 나오는 공항 코드만 보낸다. 편명·날짜·시각·항로·NOTAM 등은 보내지 않는다. **두 번째 예외: AIP 카드(rules.js, 사용자 결정 2026-12-29)** — 사용자가 설정에 읽기 전용 키를 넣은 경우에만 api.github.com에 키만 보내 비공개 저장소 aip-cards의 카드 묶음(공항 카드와 경유 FIR 카드)을 받는다. 공항 코드·FIR도 보내지 않는다.
- 회사가 관리하는 기기라서 설치·저장소·파일 접근에 MDM 제한이 걸려 있을 수 있다. 새 기능을 만들 때는 iPad 브라우저 기본 기능(File input, localStorage/IndexedDB, Service Worker)만 쓰고, 별도 앱 설치나 프로필이 필요한 방식은 쓰지 않는다.
- 화면은 iPad 터치 조작 기준(손가락으로 누르기 좋은 버튼 크기, 가로/세로 모두)으로 만든다. 야간(적색) 모드를 지원한다.
- 회사 OFP 원본(PDF·txt)은 **저장소에 커밋하지 않는다** (`.gitignore`로 제외, 로컬에만 보관). 공개 저장소(GitHub Pages)이기 때문이다.

## 저장소와 배포
- 저장소: https://github.com/Airbusdriver/ofp (main 브랜치 루트)
- 웹 주소: https://airbusdriver.github.io/ofp/
- 현재 버전: v1.60.0 (2027-01-02, 인천 공항 지도 — OSM에 없는 유도로 8구간 추가, 제2터미널 건물 모양 수정, M9·M10 이름 바로잡음, 주기장 307~353 추가·옛 201~207 삭제) — v1.59.0 (2027-01-02, 인천 공항 지도 차트 대조 보정 — 유도로 이름 16, 옛 유도로 선 15 삭제, 주기장 11 이동·88 추가, tools/fix-airport.mjs) — v1.58.0 (2027-01-02, AIP/JEPP 국가 규칙 항목에 카드 자료의 원본 표 그림 표시 — 순항고도 방향) — v1.57.0 (2026-12-30, AIP 카드 두 판을 함께 두고 비행일로 선택, Jeppesen 64개국 쪽 그림) — v1.56.0 (2026-12-30, 도구에 ASR 초안 — 회사 양식 순서, OFP 값 자동 채움·직접 입력, 칸별 복사, asr.js·addon/asr/) — v1.55.0 (2026-12-30, 정보줄에 출발·도착 공항 COMPANY RADIO 콜사인·주파수, cofreq.js) — v1.54.0 (2026-12-30, 정보줄에 기번별 OEB·TAB — 한글 요약과 FCOM 원본 그림, fcomtab.js·tools/build-tabdata.py) — v1.53.1 (2026-12-30, 자카르타 clearance 요청 ETD 25분 전 — 사용자 지정) — v1.53.0 (2026-12-30, ATC clearance 요청·도착 안내방송·TOD 알림 팝업 — pa.js·clr.js) — v1.52.1 (2026-12-30, 한글 번역이 있는 나라는 영어 원문 글자를 빼고 쪽 그림만) — v1.52.0 (2026-12-30, AIP/JEPP 탭 Jeppesen 원문 한글 번역 — 주제별 정리, 원문이 바뀌면 '다시 번역 필요', tools/jepp-ko.py) — v1.51.0 (2026-12-30, 탭 이름 'AIP' → 'AIP/JEPP', 경유 FIR 화면 — enroute.js·enroute-view.js) — v1.50.0 (2026-12-29, AIP 탭에 Jeppesen 국가 규칙 — 원문·AIP와 다른 점·개정일, jepp.js) — v1.49.1 (2026-12-29, 탭 이름 '위반 주의' → 'AIP') — v1.49.0 (2026-12-29, 위반 주의 탭 — 출발·도착 공항 AIP 규칙 카드, rules.js·rules-view.js) — v1.48.0 (2026-12-29, 지도에 FIR 경계·이름 — VATSIM 자료, 참고용) — v1.47.1 (2026-12-29, 지도 — 교체공항 좌표를 확장표에서도 찾음, 공항 이름을 지점 이름보다 먼저 표시) — v1.47.0 (2026-12-29, 지도 탭을 NOTAM 줄에서 OFP 줄(항로 대조 오른쪽)로 이동, 탭이 11개 이상인 줄은 글자 작게·줄바꿈) — v1.46.0 (2026-12-29, 지도 탭에 REFILE·ERA·3% ERA·EDTO 교체공항 표시 — 좌표 확장표 aptcoords.js 5,700여 곳) — v1.45.0 (2026-12-29, WX 탭 ATIS — airframes.io D-ATIS, atis.js) — v1.44.0 (2026-12-29, 지도 탭 항공기 위치 — OFP 시간 추정 + GPS, ATO 보정, live.js·live-view.js. 이륙시간 입력의 자정 전 날짜 계산 수정) — v1.43.1 (2026-12-29, FPL 도착지 칸을 출발지 칸으로 잘못 읽던 문제 수정 — 비행시간 보조값·FPL 교체공항, 자동 테스트 추가) — v1.43.0 (2026-12-29, 한 부분의 오류가 화면 전체를 막지 않게 함, 호놀룰루 좌표 코드 PHNL로 수정) — v1.42.0 (2026-12-29, 편명 검색기에 인천·국내 공항 전 항공사 포함) — v1.41.0 (2026-12-29, BLOCK 변경 시 FMS 화면의 TRIP·TOW·LW·EFOB·EXTRA 옆에 OFP 대비 증감량 표시. v1.40.0은 편명 검색기 PR #60에 배정) — v1.39.0 (2026-12-29, FUEL & LOAD에서 BLOCK 직접 변경, OFP 값과 비교) — v1.37.3 (2026-12-29, MEL/CDL 탭 맨 위에 참조한 MEL·CDL 버전을 항상 표시) — v1.37.2 (2026-12-29, 업데이트 때 새 파일과 이전 파일이 섞여 앱이 멈추던 문제 수정 — sw.js, 휴식 플래너 Quick Turn '구간에 넣기' 취소) — v1.37.1 (2026-12-29, 광고 차단 확장이 도구 화면을 숨기던 문제 수정 — 클래스 `ad-…` → `tl-…`) — v1.37.0 (2026-12-29, '도구' 메뉴 — 교대 휴식 플래너·편명 검색기, addons.js·addon/, 도구 오프라인 저장 분리) — v1.36.0 (2026-12-28, 3% CONT 탭 — 3% Contingency Fuel OFP에서 FOM 절차 요약, cont3.js) — v1.35.0 (2026-12-28, NOTICE 탭 — DISPATCH RELEASE의 FLIGHT SPECIAL NOTICE 요약, notice.js·notice-view.js) — v1.34.0 (2026-12-28, SR 탭 중첩 구간에 이륙 후 경과시간과 ETO 함께 표시) — v1.33.1 (2026-12-28, SR 탭 차트를 못 읽은 이유별 안내, 쪽 글자·그림 위치를 못 찾는 PDF 보강) — v1.33.0 (2026-12-28, 정보줄에서 게이트 입력·불러오기) — v1.32.0 (2026-12-28, SR 탭에 난류 지도(ASC)·수직 단면도(CROSS) 자동 판독과 중첩 구간 강조 — charts.js) — v1.31.0 (2026-12-28, 메인 정보줄에 게이트·주기장, 직접 입력한 게이트 위치 표시) — v1.30.1 (2026-12-28, 공항 지도에서 위치가 틀린 인천 주기장 208~215 제외) — v1.30.0 (2026-12-28, REFILE·ERA 탭 위 ERA 목록 칩 + 대한항공 `[3% ERA]` 섹션 읽기) — v1.29.0 (2026-12-28, SECURITY 탭 — 대한항공 OFP 회사 보안 공지 SECY, secy.js·secy-view.js) — v1.28.0 (2026-12-28, BRIEF 탭 인천 게이트·주기장·배치도 — gate.js·gatemap.js) — v1.27.0 (2026-12-28, BP 탭 — A350 Best Practice 정리 파일을 기기에 불러와 표시) — v1.26.2 (2026-12-28, NO GLIDESLOPE CAPTURE TAB 누르면 FCOM 상세 표시) — v1.26.1 (2026-12-28, D) 운용시간 `1410/2030`(일본식 빗금)·`30-DEC 03`·`2027 JAN` 읽기, 공항 지도 `A1 THRU A10`·`SPOT`·괄호 구간 읽기) — v1.26.0 (공항 지도 탭 — airmap.js) — v1.25.0 (2026-12-28, MEL/CDL 탭에 MEL·CDL 조건·절차·그림·개정 번호 표시 — 기기에 불러온 데이터 파일 사용) — v1.24.2 (2026-12-26, FUEL & LOAD ZFWCG 30.0% 고정) — v1.24.1 (2026-12-26, MEL 번호에 `_350` 같은 접미가 있으면 못 읽고 NIL로 표시하던 문제 수정) — v1.24.0 (2026-12-26, 등록기호 대조 — OFP 등록기호 vs ATS FPL REG/, FOM S9.2.4.2) — v1.23.4 (2026-12-26, HL8521·HL8522·HL8597·HL8598·HL8746에 'NO GLIDESLOPE CAPTURE DURING APPROACH' TAB 표시) — v1.23.3 (2026-12-23, NGO 공항명을 주부 센트레아 / CHUBU CENTRAIR로 변경) — v1.23.2 (2026-12-17, 기체 칩에 REG·MSN 함께 표시, WV 표를 lb 기준으로) — v1.23.1 (2026-12-17, 기체 차이에 FCD keys 추가) — v1.23.0 (2026-12-17, 메인 정보줄에 A350 기번별 KE/OZ 기체 차이 표시 — acft.js) — v1.22.7 (2026-12-17, 대한항공 OFP NOTAM 패키지 인식 — `KOREAN AIR NOTAM PACKAGE n` / `END OF KOREAN AIR NOTAM PACKAGE n` 머리(core.js PKG_START_RE·PKG_END_RE), `Page n` 쪽 번호 줄 무시, `EDTO:` 목록 줄, 두 줄로 나뉜 NOTAM 머리 합치기, `SECY / SECURITY INFORMATION` 보안 섹션(출발·도착·교체 탭, 그룹 '보안')) — v1.22.6 (2026-12-17, 구형 iOS Safari에서 PDF가 안 열리던 문제 수정 — ReadableStream for-await 보완 코드 rs-polyfill.js를 본 페이지와 워커(pdf.worker.entry.mjs)에 먼저 로드) — v1.22.5 맨 위 '오프라인 사용 가능' 옆에 실행 중인 앱 버전 표시) — v1.22.4 REFILE 결심점이 좌표 지점일 때 navlog 매칭·요약 표 읽기 수정, v1.22.3 OFP를 열면 항로 대조 탭부터, v1.22.2 BRIEF 대본 문구를 사용자 수정본으로 교체, v1.22.1 항로 대조 — 이름이 달라도 좌표가 같으면 일치, v1.22.0 BRIEF 탭(합동 브리핑 대본), v1.21.2 지도 iPad 터치 먹통 수정, v1.21.1 지도 공항 누르는 영역 크기 수정, v1.21.0 지도에 좌표 없는 NOTAM을 지점·항로 이름 기준으로 표시, v1.20.1 지도 배경 데이터, v1.20.0 정보줄 공항 이름 한국어/영어, v1.19.1 지도에서 NOTAM 누르면 해석·원문 전체 표시, v1.19.0 지도 탭(배경 레이어는 mapdata/ 별도 파일), v1.18.0 NOTAM 그룹 모두 접기/모두 펼치기, v1.17.1 정보줄 3줄 재배치 + 등록부호, v1.17.0 NOTAM 그룹 머리 접기/펼치기, v1.16.1 FPL EET 읽기 수정, v1.16.0 출발·도착·교체 탭 ETD/ETA/교체공항 ETA 고정 칩, v1.14.1 탭 줄 순서 OFP(위)→NOTAM(아래), v1.14.0 FIR 칩 이동·개수 뱃지·상단 고정·맨 위로 버튼, v1.13.1 INIT 순항고도 FPL 15항 기준 / 이전 v1.12.1 (2026-11-20) — 탭을 NOTAM / OFP 두 줄로 정리 (v1.12.0 SR 탭, v1.11.3 아이콘 OFP, v1.11.2 앱 이름 "OFP SUMMARY", 저장소·주소는 v1.19.1 이후 ofp로 변경)
- 오프라인 주의: 주소는 반드시 끝에 / 를 붙인 https://airbusdriver.github.io/ofp/ 로 연다. / 없는 주소는 서비스워커 범위 밖이라 오프라인에서 열리지 않는다(GitHub 리디렉트가 온라인에서만 동작).
- **반영 방식(사용자 결정):** 앱 동작에 영향이 없는 변경(CLAUDE.md·README·.gitignore 등 문서·설정)은 PR 없이 main에 바로 올린다. 앱 코드(HTML·JS·sw.js 등)를 바꾸는 변경은 브랜치에서 PR을 열어 사용자 확인을 받은 뒤 합친다.
- **버전 표시(v1.22.5):** 맨 위 상태 표시(`#offline`)에 `오프라인 사용 가능 · v1.22.5`처럼 실행 중인 app.js의 APP_VERSION을 붙인다. 온라인·오프라인 구분 없이 같은 문구(사용자 결정, '오프라인 · ' 머리 없음). 홈 화면 앱이 새 버전을 받았는지 여기서 확인한다
- **오류 격리(v1.43.0, app.js):** 읽기는 `readPart(이름, fn)`, 그리기는 `drawPart(이름, fn, 대체값)`, 조작 연결은 `bindPart`로 감싼다. 새 탭·정보줄 항목도 이것을 쓴다. 실패는 숨기지 않는다: 읽기 실패는 화면 맨 위 '읽지 못한 항목', 그리기 실패는 그 자리에 경고. NOTAM 해석이 실패하면 원문을 보여준다. 전에는 공통 부분(등록기호 대조·기체 차이·게이트 등) 오류 하나로 화면이 전혀 뜨지 않았다(고장 20종을 넣어 확인)
- **업데이트 규칙:** 파일을 수정하면 `sw.js`의 `VERSION` 값을 올려야 설치된 홈 화면 앱이 새 버전을 받는다. 새 파일은 `sw.js`의 `FILES`에도 추가한다. 도구(`addon/`) 파일만 바꿀 때는 `ADDONS_VER`를 올리고, 새 도구 파일은 `ADDON_FILES`에 추가한다.

## 사용자가 정한 원칙
- **추가 비용이 드는 API(AI) 번역은 쓰지 않는다** (v1.4.0에서 제거). 해석은 오프라인 전문 직역과, Claude 대화(구독)에서 만든 번역 파일을 함께 쓴다.
- **NOTAM 해석은 축약하지 않는다.**
- 파서에 특정 편명·노선 값을 하드코딩하지 않는다. 실제로는 사용자가 매번 새 OFP를 올린다. AAR541·AAR204는 검증용일 뿐이다.
- OFP에 없는 값은 추측해서 채우지 않는다 (빈칸 또는 "끝 잘림?" 같은 표시).
- FMS 관련 탭은 **FMS 초기 셋업 전용**이다. 로드시트 입력이나 재계산은 고려하지 않는다(예외: FUEL & LOAD의 BLOCK 변경, v1.39.0 사용자 요청).

## 하는 일
OFP PDF(아시아나 Jeppesen Dataplan + NOTAM PACKAGE 1~3 형식, 대한항공은 KOREAN AIR NOTAM PACKAGE 1~3)를 열면 FPL 항로, navlog 지점, 좌표 구역, FIR 진입시각(EET), 통과 고도, D) 운용시간으로 NOTAM을 관련 / 검토 / 제외로 나누고, 원문과 해석을 함께 보여준다. 처리는 모두 기기 안(iPad Safari·Chrome)에서 오프라인으로 한다.

### 탭 순서
경로·FIR / 출발·도착·교체 / (SECURITY) / REFILE·ERA / 제외됨 / 전체 / 공항 지도 / BRIEF / AIP/JEPP / BP / 항로 대조 / 지도 / NOTICE / MEL/CDL / WX / INIT / FUEL & LOAD / (3% CONT) / (EDTO) / (REFILE 연료) / SR
(EDTO·REFILE·3% CONT 탭은 해당 비행일 때만, SECURITY 탭은 OFP에 SECY 보안 공지가 있을 때만 보인다. SR 탭은 항상 맨 오른쪽)
- **처음 탭(v1.22.3, 사용자 결정):** OFP를 열면(새 PDF·'마지막 OFP 다시 열기' 모두) 항로 대조 탭이 먼저 보인다. 이륙시간 입력 등으로 다시 계산할 때는 보던 탭을 유지한다
- 화면 배치(v1.12.1, 줄 순서 v1.14.1): 탭을 두 줄로 나눈다 — **OFP 줄이 위**(BRIEF ~ SR, v1.22.0부터 BRIEF가 맨 왼쪽), **NOTAM 줄이 아래**(경로·FIR ~ 공항 지도). 줄마다 칸 너비 균등, 탭 이름 아래에 숫자, 버튼 높이 50px(터치). 폭 640px 이하에서는 4열로 줄바꿈. 한 줄에 탭이 11개 이상이면(`.tabbtns.many`) 글자를 12.5px로 줄이고 이름이 길면 두 줄로 나눈다(v1.49.0부터 가로에서도, v1.47.0, AAR512 가로·세로에서 잘림 없음 확인)

## 도구 메뉴 (v1.37.0, addons.js · addon/) — 상단 `OFP | 도구`
- 목적(사용자 결정, 2026-12-29): OFP SUMMARY를 기본으로 두고 비행 중 쓰는 다른 웹페이지를 계속 덧붙인다. **기존 OFP·NOTAM 탭과 기능은 바꾸지 않는다.** 공부용 페이지(OFPandWB, a350-callouts)는 넣지 않고 따로 관리한다
- 앱을 켜면 지금처럼 PDF 선택 화면(OFP)부터. 도구는 OFP 없이도 쓸 수 있다. 도구 화면에서 PDF를 열면 OFP 화면으로 돌아온다
- 구조: 도구마다 `addon/<id>/index.html`을 iframe으로 띄운다(CSS·코드가 서로 섞이지 않음). 한 번 연 iframe은 숨겨 두어 입력값을 유지. `tools/`는 데이터 제작 스크립트 폴더라서 쓰지 않는다
- **도구 추가 방법:** ① `addon/<id>/index.html`(머리에 `../addon.js`, 색은 `:root[data-theme=dark|night]`, 외부 글꼴·외부 요청 없음) ② addons.js `ADDONS`에 한 줄, 첫 화면 카드는 drawHome ③ sw.js `ADDON_FILES` 추가 + `ADDONS_VER` 올리기 ④ addons.js를 고쳤으므로 `VERSION`·`APP_VERSION`도 올리기. 회사 자료가 든 도구는 BP 탭처럼 내용은 기기에서 불러온다
- **이름 주의(v1.37.1):** class·id·파일 이름을 `ad-`·`ads`·`banner`처럼 광고로 보이게 짓지 않는다. 광고 차단 확장(EasyList `##.ad-card`·`.ad-top`·`.ad-note` 등)이 숨겨서 맥북 크롬에서 도구 화면이 비어 보였다. 이름을 새로 지으면 EasyList의 easylist_general_hide.txt와 대조한다(v1.37.1은 앱 전체에서 겹치는 이름 없음)
- 주고받는 값(postMessage, 같은 주소끼리만): 앱 → 도구 `nf-theme`, `nf-ofp` {key, flight, route, to(HHMM), tko, ft(분), off(분|null)} / 도구 → 앱 `nf-ready`, `rest-plan`(첫 화면 미리보기)
- 이륙시각은 입력한 이륙시간이 우선, 없으면 ETD(사용자 결정). 시차 off는 도착지(BRIEF 입력 → OFP `HRS UTC`), 한국 도착편은 BRIEF의 출발지 시차, 없으면 null — 플래너는 이전 비행의 시차를 남기지 않고 '시차 미입력'으로 비워 두며, BRIEF에 넣으면 채운다(Quick Turn은 기존 값 유지)
- **교대 휴식 플래너**(원본 저장소 crew-rest e8e4dc2): 새 OFP이거나 이륙시간이 바뀌면 T/O·FT·현지 시차를 자동으로 넣고, 그 뒤 직접 고친 값은 지킨다('OFP 값으로 되돌리기'). Quick Turn(2구간)은 자동으로 넣지 않고 '1구간/2구간에 넣기'로 고른다(넣은 구간은 `✓ n구간 · 취소`로 바뀌고, 누르면 넣기 전 값으로 돌아간다. 자동으로 들어간 값이면 빈칸 — v1.37.2). 저장 키 `crewrest.v1`
- **편명 검색기**(원본 저장소 flight_No 2587243): 노선 자동 갱신 자료는 `../flight_No/data/live.json`을 내려받는다(저장 키 `ke-lookup-live-v1`, 추가 항목 `ke-lookup-custom-v1`). **flight_No 저장소는 게이트·노선 자료를 만드는 곳이라 지우거나 이름을 바꾸지 않는다**
  - **다른 항공사(v1.42.0, 사용자 요청):** live.json에 KE 외 전 항공사가 들어 있다. `airlines`는 코드→항공사 이름표(이름이 없으면 코드만 표시). 인천 출발·도착은 인천공항공사(여객·화물, 공동운항 slave 제외), 김포·김해·제주 등 국내 14개 공항은 한국공항공사 스케줄(공공데이터포털 15158949, 여객만, `to` = 운항 종료일). 키는 같은 `DATAGOKR_KEY`. 해외 공항끼리 오가는 편은 자료가 없다 — 직접 추가만
  - 한국공항공사 국제선 자료는 IoType이 OUT이면 출발·도착 칸이 뒤바뀌어 있다(flight_No scripts/kac_api.py에서 바로잡음, KE 내장 자료와 대조해 확인). 한 번에 100건까지만 받을 수 있고 연결이 자주 끊긴다. 받지 못하면 이전 국내 공항 자료를 유지한다
  - 항공사 칸(nf-addons-4, 사용자 요청): 한글 이름·IATA(2자)·ICAO(3자) 모두 된다. 기본값 KE, 비우면 전체, 한 글자면 IATA 첫 글자. 이름은 같은 이름 우선, 없으면 일부 일치이고 여러 곳이면 버튼으로 고른다. 한 곳이면 그 항공사 결과 + '다른 항공사 n편'(같은 숫자). 두 글자 뒤 자동 이동은 ICAO 입력을 막아 없앴고, 대신 `KAL411`처럼 이어 치면 숫자가 편명 칸으로 넘어간다(Enter로도 이동)
  - ICAO 코드·다른 이름은 addon/flight/index.html의 `AL` 표에 있다(공공데이터에는 ICAO가 없음). 표에 없는 새 항공사도 자료의 이름·IATA로는 찾아진다
  - 화면은 이 저장소의 addon/flight/index.html이 기준이다. flight_No 저장소의 index.html은 이전 화면 그대로(자료는 같이 쓴다)
- **ASR 초안(v1.56.0, nf-addons-5, `addon/asr/` · 값은 asr.js):** 사용자 결정(2026-12-30) — 회사 ASR 양식 순서 그대로 한 장, 기본은 OFP 값으로 채우고 '직접 입력'도 고를 수 있음, 날씨·조류충돌은 접어 둠
  - 회사 시스템에 직접 넣거나 제출하지 않는다. '회사 양식에 옮기기'에서 칸마다 복사하고, 회사 화면에서 골라야 하는 칸은 '고르기'로 표시만 한다. 편명·등록부호는 KE·HL을 떼고, 공항은 IATA로 복사
  - 선택지를 아는 것은 Altitude(Unknown/FT/FL)·Speed(Unknown/KIAS/MACH)·조류충돌뿐이다. 비행단계·Met·Cloud·Altimeter 단위·Significant Weather·항공기 형식은 직접 입력(사용자 결정). 회사 양식의 Landing Light Yes/No, Pilot Warned On/Off 표기는 그대로 둔다
  - STD·STA는 OFP에 없어 ETD·ETA를 넣고 확인 문구를 띄운다. 좌석·탑승자의 V는 0
  - 발생 위치·고도는 발생 시간과 **입력한 이륙시간**이 있을 때만 OFP 계획으로 추정(calc.js spotAt). 계획 ETD로는 만들지 않는다. 상승·강하 구간은 고도를 비운다. 발생 시간을 고치면 다시 계산
  - 초안은 `nf.asr` {cur, seen, list}(이 기기에만, 이름·사번 포함이라 밖으로 보내지 않음). 빈 초안은 저장하지 않는다. 다른 OFP를 열면 그 비행의 초안(없으면 새 초안)으로 바뀌고 이전 초안은 목록에 남는다. 지우기는 두 번 눌러야 한다
- **업데이트 받기(v1.37.2):** GitHub Pages는 파일을 10분 캐시하게 한다. 10분 안에 연달아 배포하면 새 버전 캐시에 이전 파일이 들어가 화면 버전이 그대로였다(v1.37.1에서 확인). install은 브라우저 캐시를 건너뛰고 받는다(`cache: 'reload'`). 저장본을 뒤에서 하나씩 갱신하던 동작도 없앴다: index.html만 새것, addons.js는 이전 것인 상태가 되어 앱이 멈췄다(맥북 크롬에서 확인). 그래서 **VERSION을 올리지 않은 변경은 설치된 앱에 전혀 전달되지 않는다.** 시험 서버도 `max-age=600`으로 두고, 인증서 오류를 무시하지 말고 SPKI 허용으로 연다(무시하면 크롬이 캐시하지 않아 재현되지 않음)
- **오프라인 저장:** 본체(`nf-v…`)와 도구(`nf-addons-…`) 캐시를 나눴다. 도구 파일을 받지 못해도 본체 업데이트는 진행되고, 다음에 온라인으로 열 때 채운다. activate는 `nf-`로 시작하는 캐시만 지운다(같은 주소의 다른 앱도 마찬가지로 자기 이름의 캐시만 지워야 한다. flight_No·OFPandWB·a350-callouts의 sw.js는 이 앱의 저장본까지 지우고 있어 2026-12-29에 각 저장소의 keep-other-caches PR로 고쳤다)
- 검증(축약 OFP PDF 2종, 헤드리스 Chrome 1180×820·820×1180): v1.36.0과 17개 탭 글자 비교 6조합 모두 동일. v1.36.0 → v1.37.0 업데이트 후 저장 자료·다른 앱 캐시 유지, 도구 파일 404여도 본체 업데이트, 서버를 끄고 OFP·두 도구 열림, 외부 요청·콘솔 오류 없음. 원본 PDF(KAL436 WIII→RKSI 28DEC26, 55쪽, HL8598)도 18개 탭의 글자·HTML·탭 숫자·차트 그림 2장·지도 픽셀이 v1.36.0과 동일(1180×820·820×1180, 계획·이륙 1600 입력). 지도 비교 때는 임의 id(`mpb-…`)를 빼고 비교한다. iPad 실기(iframe 안 경계 끌기·숫자 키패드·인쇄)는 아직

## FIR 칩 · 출발·도착·교체 칩 (v1.14.0 ~ v1.16.1)
- **FIR 칩**(메인 정보줄 아래, 출발·도착·교체 탭 제외): FPL 18항 EET의 FIR + 패키지 `FIR:` 줄 첫 FIR(출발 FIR). 칩마다 FIR 진입시각과 NOTAM 개수 뱃지(관련+검토 = 경로·FIR 탭에 보이는 건수; 관련 있으면 초록, 검토만이면 노랑), 0건이면 흐리게
- 칩을 누르면 해당 FIR NOTAM 그룹으로 스크롤. 현재 탭에 없으면 경로·FIR 탭, 제외된 NOTAM만 있으면 제외됨 탭으로 이동, 전혀 없으면 이동하지 않는다. OFP 탭에서 눌러도 동작
- 본문 칩이 화면 위로 사라지면 한 줄짜리 고정 바(가로 스크롤)가 헤더 아래에 따라오고, 누른 칩이 가운데로 온다. 400px 이상 스크롤하면 오른쪽 아래 '맨 위로' 버튼. 인쇄 때는 고정 바·버튼 숨김
- **출발·도착·교체 탭**에서는 FIR 칩 대신 `ETD 출발공항` · `ETA 도착공항` · `ALTN ETA 교체공항` 칩을 헤더 아래에 고정(sticky)한다. 이륙시간 입력이 반영된다. ALTN ETA = ETA + OFP 연료표 `ALTN/xxxx` 비행시간(WX 탭과 같은 값, wx.js의 altnMin). 값이 없으면 `—`로 흐리게(추측하지 않음)
- **그룹 접기/펼치기(v1.17.0):** NOTAM 목록의 그룹 머리(FIR·공항)를 누르면 그 그룹 카드를 접고 펼친다(▾/▸, 높이 44px, 개수는 접어도 표시). 접은 상태는 탭마다 따로 기억하고(state.grpClosed, 키 `탭|그룹`) 새 OFP를 열면 초기화. 접힌 FIR을 FIR 칩으로 이동하면 자동으로 펼친다. 검색 중에는 전부 펼쳐 보이고 접기는 비활성, 인쇄할 때는 모두 펼친다(beforeprint/afterprint). Enter·Space로도 동작
- **모두 접기 / 모두 펼치기(v1.18.0):** NOTAM 탭 도구줄(해석/원문 버튼 오른쪽, 좁으면 아래줄 오른쪽)의 버튼. 현재 탭 목록의 그룹 전체를 state.grpClosed에 넣거나 뺀다(grpAll). 다른 탭엔 영향 없음, 누른 버튼 위치는 스크롤로 보정. 검색 중엔 두 버튼 비활성. OFP 탭에는 없음
- **EET 읽기 규칙(v1.16.1):** EET/ 항목에는 FIR 코드 외에 지점 이름(EMRON0200)·좌표(160E0252)·ADIZ0820 같은 항목이 섞인다. 다음 18항 키워드(SEL/ RMK/ …) 앞까지 전부 읽고, FIR 시간창에는 영문 4글자 코드만 쓴다(ADIZ는 제외). 지점·좌표 항목에서 읽기를 멈추면 뒤쪽 FIR이 빠진다

## REFILE·ERA 목록 (v1.30.0, app.js eraPanel·goGroup) — REFILE·ERA 탭 맨 위
- NOTAM 패키지 머리의 `REFILE:` · `n% ERA:` · `ERA:` 목록(core.js ofp.refile·era3·era3Pct·era)을 줄마다 OFP 순서 칩으로 보여준다. 목록 줄이 없는 양식이면 섹션 머리 순서로
- 칩: ICAO · IATA · 도시명(airnames.js, 없으면 섹션 이름) · 숫자 관련+검토(+제외). 0건이면 흐리게, NOTAM이 없으면 누를 수 없음
- 누르면 그 공항 그룹(data-g `alt|ERA|ICAO` 등)으로 스크롤, 접혀 있으면 펼침, 검색 중이면 검색 해제. 관련·검토 없이 제외만 있으면 제외됨 탭으로
- 섹션 메모가 'SEE THE SAME AIRPORT IN PACKAGE'이고 NOTAM이 없으면 같은 공항이 있는 다른 그룹(출발·도착·교체 → 출발·도착·교체 탭, 3% ERA·REFILE)으로 연결하고 `→출발`처럼 표시
- **`[3% ERA]` 섹션(대한항공):** core.js SECT_HDR가 `[3% ERA]WBSB/ …` 머리를 type ERA, sectPct '3%'로 읽고, 그룹 이름은 '3% ERA WBSB'. PKG_LINE은 `3% ERA:` 목록 줄도 건너뛴다. 전에는 이 섹션 NOTAM이 통째로 빠졌다
- 검증(헤드리스 Chrome): KAL435 3% ERA WBSB 7+1 · ERA 12곳, REFILE·ERA 48→55 · 전체 123→131. AAR541 REFILE LHBP·LOWW · ERA 25곳, 탭 숫자 변화 없음. 칩 이동·야간 모드·세로 820×1180·모든 탭 콘솔 오류 없음. iPad 실기 확인은 아직

## SECURITY 탭 (v1.29.0, secy.js · secy-view.js) — NOTAM 줄, 출발·도착·교체 오른쪽
- 출처: 대한항공 OFP NOTAM 패키지의 `SECY / SECURITY INFORMATION, REPUBLIC OF KOREA` (COMPANY ADVISORY, 예: SECY COAD08/26). core.js가 sect 'SECY'로 읽는다. SECY가 없는 OFP(아시아나 등)에서는 탭을 숨긴다
- SECY NOTAM은 이 탭에만 둔다(출발·도착·교체 탭에서 뺌, 유효하지 않아도 이 탭에 표시하고 '비행 시간대에 유효하지 않음' 표시)
- 원문 줄바꿈을 이어 붙여(번호·글머리·<머리>로 시작하는 줄만 새 줄) 시행기간(EFFECTIVE PERIOD, KST 원문 표기 그대로)·대상(RELATED STATIONS)·적용(APPLICATION)·단계별 지점(`ALERT n - …`, `ALERT 1, 2, 3, 5 ARE CURRENTLY NIL`)·대응 조치(`< ALERT … COUNTER-MEASURES >` 아래 `-` 항목)를 읽는다
- 공항 단계: 공항 ICAO/IATA를 직접 적은 단계가 우선, 없으면 ALL STATIONS 단계. 출발·도착·교체 공항 각각 표시하고 적용 기준은 출발 공항(APPLICATION: ALL FLIGHTS DEPARTING FROM …)
- 단계 이름: OFP 표기(5 LOW · 4 MODERATE · 3 SUBSTANTIAL · 2 SEVERE · 1 CRITICAL) + 브리핑 시트 색(brief.js ALERT_LEVELS: 5 Green · 4 Blue · 3 Yellow · 2 Orange · 1 Red)
- 대응 조치는 원문 그대로. 출발 공항 단계가 들어간 블록은 펼쳐서 강조하고 브리핑 시트 조치를 함께, 나머지는 접음
- BRIEF 탭 Alert Level(state.bfF.alert)이 출발 공항 단계와 다르면 경고, 안 골랐으면 안내(BRIEF 값을 자동으로 바꾸지는 않음)
- 탭 숫자: 출발 공항 단계 `ALERT n` (못 읽으면 SECY 건수). 아래에 기존 NOTAM 카드(요약·직역·디코딩·원문)
- 영문 디코딩(decode.js): `PER`는 풀지 않는다(`PER CART`가 PERFORMANCE로 풀리던 문제, v1.29.0)
- 검증(KAL435 RKSI→WIII 27DEC26, 원본 55쪽 PDF, HL8597): SECY COAD08/26 1건 — 01NOV26~31DEC26(KST), ALERT 4 ALL STATIONS, 1·2·3·5 NIL, RKSI·WIII·WSSS 모두 ALERT 4 (MODERATE) · Blue, ALERT 5·4 블록 강조. 탭 숫자 경로·FIR 25 · 출발·도착·교체 21 · SECURITY ALERT 4 · REFILE·ERA 48 · 제외 28 · 전체 123. AAR541은 탭 숨김. 야간 모드·세로 820×1180·모든 탭 콘솔 오류 없음. iPad 실기 확인은 아직

## 등록기호 대조 (v1.24.0, regcheck.js) — 메인 정보줄 제목 바로 아래 'REG' 줄
- 근거(사용자 지정): FOM S9.2.4.2 항공기 등록기호 — ATC에 제출한 ICAO Flight Plan의 Registration Number와 실제 항공기 등록기호 일치 여부를 반드시 확인
- OFP 쪽 등록기호: 머리표 `A/C REG.MK` 다음 줄 두 번째 칸(`359 HL7771 …`, 여러 번 나오면 모두) + DISPATCH RELEASE(mel.reg). ATS FPL 쪽: OFP 안 모든 `(FPL-` 사본의 18항 `REG/`. 사본 바로 뒤(다음 `(FPL-` 전, 10줄 안)에 `COPY OF ATS FPL … SUBMITTED`가 있으면 '제출된 ATS FPL 사본'
- 표시: ✓ 일치(초록) / ✗ 불일치(빨강, OFP 등록기호끼리 다르거나 REG/ 중 하나라도 다르면) / ⚠ 확인(REG/ 없는 사본, ATS FPL 없음, OFP 등록기호 없음). 옆에 출처별 값, 아래에 '실제 항공기 등록기호도 확인 (FOM S9.2.4.2)' — 앱은 OFP 안 문서끼리만 대조하고 실제 항공기와의 확인은 조종사 몫
- 제목 줄 등록부호 칩·기체 차이(acft.js)는 이제 DISPATCH RELEASE 없으면 머리표 등록기호를 쓴다(대한항공 OFP에서 DISPATCH 줄을 못 읽던 경우 보완)
- 검증(간이 OFP PDF): HL7771 머리표·DISPATCH·FPL 2사본(OFP 안 + 제출 사본) ✓ 일치, FPL REG/HL8359로 바꾼 PDF ✗ 불일치, 야간 모드·모든 탭 콘솔 오류 없음. 실제 OFP 확인은 아직

## 기체 차이 (v1.23.0, acft.js) — 메인 정보줄 제목 바로 아래
- 출처: 「A350 대한항공·아시아나 기체 차이 정리」(KE/OZ A/C Difference, 운항훈련팀 2026.05.11). 표는 acft.js의 ACFT(등록부호→운영사·MSN·중량 그룹), WV, RMP_V2, ETOC_CONF. 새 기체는 ACFT에 한 줄 추가
- 등록부호: DISPATCH RELEASE(mel.reg), 없으면 ATS FPL 18항 `REG/`
- 칩: 운영사(KE/OZ) · MSN · 중량 그룹 + WV(OZ 그룹 A = WV000/WV019, OZ 그룹 B = WV001/WV014 전용, KE = WV000/WV019) · ETOC(KE만 1A+F~3C) · T/O Light Glazing(KE) · RMP V2 DRAIMS(HL8746만, 나머지 V1) · **FCD keys(v1.23.1)**: Yes = HL8521·HL8522·HL8597·HL8598·HL8746, No = 그 외 OZ 13대(HL7578·HL7579·HL7771·HL8078·HL8079·HL8308·HL8359·HL8360·HL8361·HL8362·HL8381·HL8382·HL8383). 출처 GEN-IFIT-00025413(04 MAR 20), acft.js FCD_KEYS
- **TAB(v1.23.4, 사용자 지정):** HL8521·HL8522·HL8597·HL8598·HL8746이면 기체 칩 줄 아래에 `NO GLIDESLOPE CAPTURE DURING APPROACH` TAB을 흰 바탕·검은 테두리 라벨로 표시(야간 모드는 검은 바탕·적색). acft.js TAB_NO_GS. **상세(v1.26.2):** TAB 라벨(또는 '상세 보기')을 누르면 FCOM DSC-22-FG-120 TEMPORARY ABNORMAL BEHAVIORS 'NO GLIDESLOPE CAPTURE DURING APPROACH' 원문(DESCRIPTION · OPERATIONAL RECOMMENDATION — INITIAL/INTERMEDIATE/FINAL APPROACH · GLIDE INTERCEPTION FROM ABOVE, Ident DSC-22-FG-120-00027659.0004001 / 03 APR 26, 09 APR 26 판)과 한국어 요점이 펼쳐진다(TAB_NO_GS_DETAIL, 기본 접힘). 같은 PDF 2쪽의 'NOT COMMANDED TURN AT HDG/TRACK MODE ENGAGEMENT'(Applicable ALL)는 넣지 않음
- **WV 추정:** OFP MTOW·MLDW·MZFW(100LBS면 kg 환산)가 그 그룹 WV와 모두 ±0.5% 안이면 그 WV만 ✓ 표시. 어느 것과도 안 맞으면 빨간 칩 '?'와 경고(다른 그룹 WV와 맞으면 함께 적음). 현재 MTOW는 조종실 Placard가 기준
- **표시 단위(v1.23.2, 사용자 결정):** WV 표는 ×1000 lb로 보인다(문서 kg 값 ÷ 0.45359237, 예: WV000 268,000 kg = 590.8). OFP 줄은 OFP가 100LBS면 원래 값 그대로(606.2), KG면 환산. WV 판정 자체는 kg로 계산. MSN 칩은 `HL8598 · MSN 0689`처럼 등록부호와 함께
- '기체 차이 자세히'(접힘): WV 표(OFP 값 줄 포함), KE면 ETOC CONF 표·조작 요점, HL8746이면 RMP V2 요점
- 표에 없는 기번: "A350 KE/OZ 기체 차이 표에 없는 기번입니다". 등록부호를 못 찾으면 그렇게 표시(추측하지 않음)
- 검증(v1.23.0, 간이 OFP PDF·헤드리스 Chrome 1180×820): HL7771 → OZ 그룹 B · WV001 ✓(OFP 606.2/456.3/431.4 ×100LB = 275.0/207.0/195.7 t), HL8746 + 같은 무게 → KE · '?' 경고(WV001과 일치), HL8010 → 표에 없음, 야간 모드·모든 탭 순회 콘솔 오류 없음. 실제 KE A350 OFP·iPad 실기 확인은 아직

## 기번별 OEB·TAB (v1.54.0, fcomtab.js) — 기체 차이 아래
- 사용자 요청(2026-12-30): OFP에서 읽은 기번에 해당하는 OEB·TAB를 기존 TAB처럼 라벨로 보이고, 누르면 정리한 내용(상황·조치)과 원본을 함께 보인다
- **FCOM 내용(원본·요약)은 저장소·커밋 메시지·PR에 넣지 않는다.** `*_tab.json`을 기기에서 불러와 IndexedDB(`ofp-fcomtab`)에만 저장한다. `.gitignore`: `*_tab.json`, `*_tab_spec.json`
- 만들기: `python3 tools/build-tabdata.py <FCOM.pdf> <요약_tab_spec.json> <이름>_tab.json --made=YYYY-MM-DD`. PDF의 TAB 목록표·OEB와 요약이 어긋나거나 항목의 판·날짜가 바뀌면 만들지 않는다(개정 때 요약을 다시 확인)
- 원본은 글자색이 뜻을 가지므로(초록/주황) 그 항목만 잘라낸 그림으로 보인다. 요약에는 색을 글자로 적고, 원문의 should·must를 함께 적는다
- 순서: OEB → 다른 문서로 붙인 TAB(acft.js TAB_NO_GS, FCOM REV 05에 아직 없음 — 사용자 확인) → 그 기번에만 적용되는 TAB → 전 기번 공통 TAB(접힘). 적용 기번은 본문 기준(목록표와 다르면 항목에 적음)
- 적용 기번이 아니거나 등록부호를 모르면 표시하지 않는다. 원본 그림은 펼칠 때만 화면에 넣고, 다시 그려도 펼친 상태를 지킨다

## 메인 정보줄 (v1.8.1 ~ v1.17.1)
- **v1.17.1 배치(3줄):** ① 편명 구간 [비행 종류] [등록부호 HLxxxx] / ② 날짜 · ETD · 이륙 [입력칸] · ETA · 비행시간 (시간 줄) / ③ ALTN · CFP PLAN · INITIAL 상승 (운항 정보 줄). 등록부호는 DISPATCH RELEASE의 "I HEREBY RELEASE THE FLIGHT …, HL7771, ETD"에서 읽고(mel.js의 reg), 없으면 표시하지 않는다
- 비행 종류: OFP 첫 장 `ATTN CAPT.  7771  REFILE` 줄의 끝 단어(EDTO, REFILE, 또는 둘 다). 없으면 표시하지 않는다.
- **CFP PLAN 번호를 표시한다** (`CFP PLAN 7445` 줄). 노선코드(R13/NR14)는 화면에서 빼고 INIT CPNY RTE와 회사 영향노선 판정에만 쓴다.
- 이륙 입력칸(UTC HHMM): 값을 넣으면 navlog 누적시간을 그 시각부터 적용해서 지점 ETO, FIR 시간, ETA, NOTAM 판정, EDTO/REFILE 탭 시각을 다시 계산한다. 비우면 OFP 계획 ETD를 쓴다. 같은 OFP를 다시 열면 입력값을 유지하고, 새 OFP를 열면 초기화한다. '계획으로' 버튼으로 되돌린다. 잘못된 값은 빨간 칸으로 표시하고 계산에 반영하지 않는다.

## PA 알림 팝업 (v1.53.0, pa.js) — 정보줄 운항 정보 줄 + 중앙 팝업
- 사용자 결정(2026-12-30, 시안 A): ① 도착 40분 전 '도착 안내방송 할 시간입니다' ② TOD에서 'CABIN CREW, PREPARE FOR LANDING'. 제목·글자 굵기는 사용자가 시안에서 고친 모양을 따른다
- 이륙시간을 입력하지 않아도 알린다(사용자 결정). 계획 ETD로 계산하고 팝업에 그렇게 적는다. ETA를 고치면 그 문구는 뺀다. 캘린더 알림은 넣지 않는다(사용자 결정). 정보줄의 ETA·TOD 칸에 고친 값은 이 알림에만 쓰고 NOTAM 판정·다른 ETO는 바꾸지 않는다
- **TOD(findTod):** OFP에 TOD 시각이 없다. navlog의 마지막 순항 지점과 바로 다음 DSC 지점 사이로 한정하고, 그 안에서 착륙 전 거리 3×(FL÷10)+10 NM 자리를 잡는다. 구간 밖이면 가까운 끝 지점. 화면에 '약'으로 표시. ETA를 고치면 같은 만큼 옮기고, FMS TOD를 넣으면 그 값을 쓴다. 순항 → DSC 지점을 못 찾으면 '직접 입력'
- 시간 기준이며 항공기 위치(GPS)로 판정하지 않는다
- 버튼: 방송 완료 / 5분 뒤 다시. 둘이 겹치면 TOD부터 하나씩. 도착 시각이 지나면 스스로 닫힌다. 소리 없음
- 앱이 화면에 없으면 iPadOS가 멈추므로 제시간에 뜨지 않는다. 돌아왔을 때 도착 전이면 바로 띄운다
- 저장 `nf.pa` {k: 편명|날짜|이륙시간, eta, tod, a, t}: 이륙시간이 바뀌면 새로 시작

## ATC clearance 요청 알림 (v1.53.0, clr.js) — 정보줄 'CLR 요청' + 같은 팝업
- 사용자 결정(2026-12-30): 공항마다 정해진 요청 가능 시점에 'REQUEST ATC CLEARANCE'를 띄운다. **DCL이 음성보다 우선**(DCL 시점이 있으면 그것, 음성은 근거에 함께 적음). AIP가 확인되면 값을 자동으로 갱신한다
- 기준 시각(TOBT·TSAT·EOBT·시동)을 입력하면 그 값, 없으면 OFP ETD로 계산하고 팝업에 그렇게 적는다. 이륙시간을 넣으면 숨긴다. 기준 시각 30분 뒤에는 멈춘다. 저장 `nf.clr` {k, ref, c}
- **추측하지 않는다:** AIP에 시점이 없거나(ZSPD) 현행판을 확인하지 못한 공항(RCTP·LIRF·NZAA)과 목록에 없는 공항은 '자료 없음'. 자카르타(WIII)는 사용자가 정한 ETD 25분 전(BASE의 `usr`, AIP 확인 값 아님). 사용자가 'ETD n분 전'을 넣으면 그 공항에 계속 쓴다(`nf.clrMin`)
- 근거(방식·AIP 항목·판·확인 날짜)를 '근거'와 팝업에 보인다. 확인한 지 40일이 넘으면 '오래됨'
- **자동 갱신:** `.github/workflows/clr.yml`이 매주 목요일 `tools/fetch-clr.mjs`로 공개 AIP(RKSI·VHHH·VTBS·LEMD·LEBL)를 읽어 `data/clr.json`을 고친다(결과 `data/clr-report.txt`). 앱은 온라인일 때 이 정적 파일만 받는다(보내는 값 없음, 저장 `nf.clrData`). sw.js는 `data/`를 캐시하지 않는다
  - 문구를 못 찾거나 숫자가 서로 다르면 이전 값을 두고 확인 날짜를 바꾸지 않는다. 값이 바뀌면 이전 판도 남겨 비행일에 맞는 판을 쓴다
  - 일본 5곳은 로그인이 필요한 AIP라 비공개 `aip` 저장소 글로 확인한다. Secret `AIP_READ_KEY`(aip 읽기 전용)가 있을 때만 돌고, 숫자가 바뀌면 바로 쓰지 않고 '확인 필요'로 표시한다(원본 PDF 확인 뒤 clr.js를 고침)
- AIP 원문은 이 저장소에 넣지 않는다(숫자·항목·판 날짜만). 2026-12-30 일본 5곳은 원본 PDF 쪽을 눈으로 확인

## EDTO / REFILE 탭
- **EDTO 비행:** EEP · ETP · EXP 좌표와 EDTO 교체공항을 뽑아 보여준다 (OZ204 OFP로 테스트).
- **EDTO가 아닌 REFILE 비행:** REFILE 데이터(결심점 연료 요약 등)를 보여준다. VFR 값은 **'VFR + ½ FINAL RES'(NAR 요구량)로 수정했다고 표시**한다. 근거: FOM 5장 (135), FLEET NOTICE.
- **결심점이 좌표 지점일 때(v1.22.4):** REFILE 요약 머리는 ICAO식(`N46W090`), 본 navlog·RIF는 ARINC 약식(`4690N`)으로 쓴다. navlog에서 결심점은 ① 이름 → ② RIF 첫 지점 이름 → ③ 좌표(0.1′ 이내) 순으로 찾는다. 요약 표 줄 이름에는 좌표·`-`가 들어간다(`RKSI - N46W090`, `- N46W090 TO KJFK`) — 구간 TRIP은 줄 이름의 출발·도착 지점으로 찾고, TRIP·RQRD·VFR 줄을 못 찾으면 경고한다(합계 대조를 조용히 건너뛰지 않음)

## SR 탭 (v1.12.0, sr.js · sr-view.js) — 맨 오른쪽 탭
- 출처: OFP 본 navlog(첫 "DIST LATITUDE MC" ~ "ROUTE TO ALTN")의 SR(Shear Rate) 열. REFILE navlog는 제외
- navlog 각 기록 첫 줄의 값은 '이전 지점 → 해당 지점' 구간 값. 줄 끝에서부터 B/O·ZT·TAS·SR 순으로 읽는다(WIND/COMP에 "21020 000"처럼 공백이 들어갈 수 있음)
- **사용자 기준: SR 5 이상** 구간을 연속 구간으로 묶어 표시(구간 시작·끝 지점, 지점별 SR, 고도, 거리, ETO). 기준값은 sr.js의 SR_LIMIT
- 최대 SR 지점 표시(같은 값이면 모두). 상승·강하(..)는 값 없음. 전체 구간 SR 표는 접어서 제공
- ETO는 이륙시간 입력이 있으면 그 기준으로 다시 계산(ctx.eto)
- 탭 숫자: "n구간·최대값" (5 이상 구간이 없으면 "최대n"). 중첩 구간이 있으면 뒤에 "중첩n"
- **차트 판독(v1.32.0, charts.js · charts-load.js · charts-view.js):** OFP의 `a s c`(난류 지도)·`c ro s s`(수직 단면도) 쪽을 PDF에서 그림으로 그려 기기 안에서 색·선을 읽는다. 외부 전송·AI 없음
  - ASC: 메르카토르. 10° 위경도선으로 좌표를 맞추고(세로 배율은 따로 계산, 두 OFP 모두 가로의 약 0.97), 항로 표시와 85% 이상 겹치는지 확인. 2°×2° 칸을 MOD(하늘)·MOD~SEV(노랑)·SEV(빨강)로 판정
  - CROSS: x = 대권 누적거리에 비례(navlog DIST 합이 아님), y = FL에 비례. 비행 고도선이 navlog FL과 80% 이상 맞는지, 삼각형 위치 오차로 방향(출발이 왼쪽/오른쪽)을 정한다. VWS 등치선(초록 6·9, 노랑 12, 빨강 15), 트로포포즈 ★. 초록 안의 초록은 9 이상인지 6 미만인지 구분하지 못해 '불확실'로 표시
  - **중첩 = SR 5↑ · ASC 난류 · 비행고도 ±500ft VWS 6↑ 중 2개 이상**이 같은 위치. 3종이 모두 겹치는 곳은 따로 적는다. 트로포포즈는 참고 표시만(중첩 계산 제외)
  - **통과시각(v1.34.0, 사용자 요청):** 중첩 카드·3종 겹침·난류·VWS 표에 `이륙 후 h:mm–h:mm`(navlog 누적시간, 이륙시간 입력과 무관)과 `ETO hhmm–hhmmZ`(이륙시간 입력 반영)를 함께 적는다. 지점 사이는 거리 비례로 나눈다
  - **차트가 없을 때 안내(v1.33.1):** 이유를 구분한다 — `old`(차트 판독 전에 저장된 OFP를 '마지막 OFP 다시 열기'로 연 경우: PDF를 다시 열라는 안내와 버튼) / `error`(쪽은 찾았으나 그림 읽기 실패, 오류 문구 표시) / `page`(PDF에 차트 쪽 없음). 쪽 글자가 없으면 글자가 거의 없는 쪽을 그림으로 가려낸다(guessKind: ASC 검은 제목 띠, CROSS 자홍색 고도선). 그림 위치를 못 찾으면 쪽 전체를 차트로 읽는다
  - 항로와 맞지 않으면 '자동 판독 실패' 경고를 띄우고 계산에서 뺀다(추측 금지). 그림은 그대로 보여준다. 유효시각은 그림 속 글자라 읽지 않는다
  - 결과·그림은 IndexedDB(ofp-charts)에 마지막 OFP 하나만 저장, '마지막 OFP 다시 열기'에서 불러온다
  - 검증(원본 PDF, 헤드리스 Chrome 1180×820·820×1180): KAL435 ASC PONIK→MUGUS MOD~SEV · MUGUS→TITUS-12NM MOD, 순항고도 VWS 없음, ★ 4개, 중첩 1(MUNNA→FANPY 0818–0835Z, 이륙 0730 입력 시 0908–0925Z). AAR511 ★ 21개, 중첩 5(POVEK+26NM→NLT 3종 포함 등). 다시 열기·야간 모드·모든 탭 콘솔 오류 없음(게이트 자료 404 제외). iPad 실기, 동쪽행(출발이 왼쪽)·날짜변경선·극지 항로 차트는 아직 확인 못 함

## 지도 탭 (v1.19.0, map.js · map-view.js · mapdata/) — OFP 줄, 항로 대조 오른쪽 (v1.47.0 전에는 NOTAM 줄 맨 오른쪽)
- 표시: OFP 항로(지점 사이는 대권), 지점·ETO, 출발·도착·교체 공항(NOTAM 개수), 본문에서 좌표가 읽힌 FIR/ENR NOTAM 도형(원·다각형·선). 색: 관련 빨강 / 검토 노랑 / 제외 회색(칩으로 켜고 끔). 리스트의 초록 관련 칩과 색이 다르다(지도 색은 index.html의 `--mp-rel`). 이륙시간 입력이 ETO·판정에 반영된다
- 조작: 핀치·드래그·휠·＋/－/항로 전체 보기·두 번 눌러 확대. 선 두께는 CSS 변수 `--ik`(=1/k)로 화면에서 일정. 도형을 누르면 아래 패널에 목록 카드와 같은 내용(요약·전문 해석·직역/번역 파일·메타·영문 디코딩·원문)이 열린다(v1.19.1, app.js의 cardBody 공용). 패널의 해석/원문/둘 다 버튼은 목록의 보기 설정(nf.view)과 같이 바뀐다. 누르면 패널이 보이도록 스크롤하고, "전체 탭에서 보기" 버튼도 있다
- **이름 기준 표시(v1.21.0):** 본문에 좌표가 없는 FIR/ENR 관련·검토 NOTAM은 판정에서 잡힌 지점·항로 이름(hits)이 navlog와 맞으면 그 지점에 고리, 항로 구간(`SEG` 앞뒤 지점)에 점선으로 그린다(map.js 4b, type `named`, id `<key>#n`, 범례 "이름 기준(좌표 없음)"). 정확한 범위가 아니라 해당 지점·항로 구간이다. navlog에 없는 이름은 그리지 않고 누른 패널에 "지도에 못 그린 이름"으로 적는다. 본문에서 hits로 잡히지 않은 이름(예: VENOS)은 알 수 없어 표시하지 못한다. 그릴 이름이 하나도 없는 NOTAM만 "지도에 그릴 수 없는 NOTAM n건" 안내에 센다
- 검증(AAR512 LEBL→RKSI 05DEC26, 307건): 좌표 도형 38 + 이름 기준 8(ZYSH·ZSHA A5182/26, ZBPE·ZYSH·ZSHA A6188/26, ZSHA A1833/19, VARSO 검토 2건). A5182/26은 MUDOT·ORAVA·UNSEK·MAKNO·DONVO 고리 + W100·W201·A326 구간 점선, 누르면 해석·원문 패널, 관련 칩을 끄면 숨김, 콘솔 오류 없음(헤드리스 Chrome 1180×820)
- **누르는 영역(v1.21.1):** 공항·지점 누르는 원은 확대와 무관하게 화면 14px/11px(markers로 크기 보정). 예전엔 공항 원이 지도 단위 14°로 고정돼 그 안의 NOTAM 원·고리 클릭을 가로챘다(AAR512 ZYSH A4484/26이 안 눌리던 원인). 같은 NOTAM이 여러 FIR에 있으면 지도에 겹쳐 그려지고 맨 위 것(마지막 FIR)의 패널이 열리며, 패널에 "같은 NOTAM이 …FIR에 함께 있음"을 적는다. 클릭 검증은 dispatchEvent가 아니라 실제 마우스 클릭으로 한다(hit-test가 빠지기 때문)
- **터치 먹통 수정(v1.21.2, iPad 홈 화면 앱에서 확대·이동이 안 먹던 문제):** 원인은 배경(land·lakes·borders)·FIR·격자·라벨 층이 매 프레임/확대 단계마다 DOM에서 지워지고 다시 만들어지는데, 손가락이 닿은 요소가 그 층의 요소면(WebKit은 터치 대상에 계속 이벤트를 보냄) 사라진 요소로 pointerup이 가서 window에 안 닿아 `ptrs`에 손가락 기록이 남고, 다음 한 손가락 이동이 두 손가락 핀치로 처리돼 확대가 튀거나(재현: scale 400) 이동이 안 됐다. 수정: 그 층들에 `pointer-events:none`(터치 대상은 안 지워지는 바다 rect·도형·지점), 첫 손가락(isPrimary) pointerdown 때 `ptrs.clear()`, 화면 밖 ±360° 복사본은 display none(그리기 부담 약 1/3). 새 층을 만들 땐 터치를 받지 않게 하거나 지우지 않는 요소만 대상이 되게 한다. 검증은 합성 PointerEvent로 "손가락 닿음→확대로 층 교체→떼기→새 이동"을 재현(수정 전 scale 400 점프, 수정 후 정확히 +120/+40px 이동). iPad 실기 확인은 아직
- 그릴 수 없는 NOTAM은 화면에 안내한다(경로·FIR 탭에서 확인). 참고용이며 항법에는 쓰지 않는다
- **REFILE·ERA·EDTO 교체공항 표시(v1.45.0, 사용자 요청):** 출발·도착·교체(네모) 외에 REFILE·ERA·3% ERA·EDTO 교체공항을 마름모로 그린다(map.js 3b, `M.extra`). 대상 = 패키지 `REFILE:`·`ERA:`·`n% ERA:` 목록(목록 줄이 없는 양식이면 섹션 머리) + EDTO 탭이 읽은 교체공항(`ed.list`·ENROUTE ALTERNATES·RALT, app.js가 buildMap 두 번째 인자로 전달). 색 = 그 공항 REFILE·ERA 섹션 NOTAM 상태(관련 빨강·검토 노랑·없음 흰색). 출발·도착·교체와 같은 공항은 새로 그리지 않고 역할만 덧붙인다(`also`). 누르면 좌표·역할·NOTAM 개수와 'REFILE·ERA 탭 열기'. 레이어 칩 'ERA·REFILE 공항'으로 켜고 끈다(저장 `nf.map` layers.alt). '항로 전체 보기' 범위에는 넣지 않는다(멀리 있는 ERA 때문에 지도가 너무 줄지 않게)
- **좌표표(aptcoords.js):** OurAirports airports.csv(퍼블릭 도메인)에서 만든 ICAO→[위도,경도] 5,700여 곳(large·medium + 정기편 있는 small, 소수 둘째 자리 ≈1km). 만들기 `node tools/build-aptcoords.mjs <airports.csv>`(csv는 커밋하지 않음). 코드는 icao_code 우선(신설 공항은 ident가 내부 번호). core.js `AIRPORTS`(직접 확인한 88곳)가 먼저이고 이 표는 없는 곳만 채운다(88곳과 대조해 0.1° 이내). **표에 없는 코드는 추측하지 않고 그리지 않으며** 지도 위 경고에 코드를 적는다. 새 공항이 계속 빠지면 csv를 다시 받아 표를 다시 만든다
- 검증(AAR512 LEBL→RKSI 05DEC26, 원본 PDF, 헤드리스 Chrome 1180×820): REFILE·ERA 28곳 마름모(경고 없음), LEBL은 출발 네모에 'ERA' 역할 덧붙임, 실제 마우스 클릭으로 LFPG 패널(ERA 공항·관련 2) → 'REFILE·ERA 탭 열기'로 탭 이동, 레이어 칩 끄기→마름모 0·켜기→복귀, 콘솔 오류 없음(게이트 자료 404 제외). iPad 실기 확인은 아직. 자동 테스트: parse.test.mjs
- **공항 이름·좌표(v1.47.1):** 출발·도착·교체 좌표도 AIRPORTS → aptcoords.js 순(전에는 KONT 같은 교체공항이 빠졌다). 공항 이름은 지점 이름보다 먼저 자리를 잡고, 겹치면 네 방향으로 옮긴다
- **배경 지도 데이터(mapdata/):** 해안선(land)·호수(lakes)·국경선(borders)·FIR 경계(fir)를 레이어마다 따로 파일로 둔다(0.01° 정수 델타 인코딩). `mapdata/manifest.js`가 {layer, file, minK, credit} 목록이고, 같은 layer에 파일이 여러 개면 확대할수록 정밀한 파일로 바뀐다(LOD). 목록이 비면 격자 위에 항로·NOTAM만 그린다
- **들어 있는 배경 데이터(v1.20.1, Natural Earth 퍼블릭 도메인):** land-110(minK 0, 36KB) · land-50(minK 12, 324KB) · lakes-50(minK 6) · borders-50(minK 5). 원본은 ne_110m_land · ne_50m_land · ne_50m_lakes · ne_50m_admin_0_boundary_lines_land GeoJSON(커밋하지 않음). FIR 경계는 아래 항목. 날짜변경선 통과 항로는 아직 실제 데이터로 확인하지 않음
- **FIR 경계(v1.48.0, 사용자 결정):** `mapdata/fir-vatspy.js`(82KB, 260곳). 출처 VATSIM vatspy-data-project, **CC BY-SA 4.0** — 화면 출처 표시와 파일 머리의 라이선스 문구를 지우지 않는다. 범례에 '참고용, 실제 경계와 다를 수 있음'을 항상 띄운다. **FIR 진입시각·NOTAM 판정에는 쓰지 않는다**(OFP 값만)
  - 만들기: `python3 tools/build-fir.py <vatspy-data-project 폴더>`(shapely). 원본은 관제소 단위(ZSSS·ZBAA·RJDG 등)라 실제 FIR 코드(ZSHA·ZBPE·RJJJ, 호주 YBBB·YMMM)로 합치고, 덮어 그린 표시용 구역은 버린다. 이웃과 겹치는 경계는 한 번만 그린다. 이름 자리는 그 FIR 안쪽 후보(최대 5곳)에서만 고른다(밖으로 밀리면 다른 FIR로 읽힘)
  - 정확도: OFP navlog의 FIR 경계 지점 22곳(AAR541·KAL436)과 비교해 19곳이 5.1NM 이내(15곳은 2NM 이내). 어긋난 곳은 AGAVO(RKRR/ZSHA, 33NM — 자료는 그 자리를 ZYSH로 둠)와 흑해 LTAA/LTBB(19~31NM). 독일은 상층 UIR(EDUU)이 아니라 하층 FIR(EDGG·EDMM·EDWW)로 나온다
- 파일 만들기: `node tools/build-mapdata.mjs <land|lakes|borders|fir> <입력.geojson> <이름> [--minK=N] [--credit="출처"] [--tol=0.02]` → mapdata/<이름>.js와 manifest 갱신. **새 파일은 sw.js FILES에 추가하고 VERSION을 올린다.** 레이어 하나만 다시 만들어 교체할 수 있다
- 기기 밖으로 데이터를 보내지 않는다(온라인 배경 지도는 만들지 않기로 함). FIR 경계 데이터는 출처·라이선스를 확인하고 참고용으로 표시한다
- 검증(v1.19.0, 간이 OFP PDF·헤드리스 Chrome 1180×820): 탭이 NOTAM 줄에 보임, 항로·도형·공항 표시, ＋/－/전체 보기·이동·휠 확대, 탭 왕복 후 시야 유지, 이륙 0610 입력 시 ETO 라벨 변경·관련 4→3, 합성 GeoJSON으로 만든 land·borders 파일 로드, 콘솔 오류·외부 요청 없음. iPad Safari/Chrome 실기 확인은 아직
- v1.19.1 확인(간이 OFP PDF): 도형 탭 → 해석·메타·디코딩·원문 표시, 원문 버튼 → 해석 숨김·원문만, 목록 탭 카드 정상, 콘솔 오류 없음

### 항공기 위치 (v1.44.0, live.js 계산 · live-view.js 화면) — 지도 탭 위 막대
- 사용자 결정(2026-12-29): EFB iPad는 Wi-Fi+Cellular 모델, 위치 표시를 막는 규정 없음. **지도에 'OFP 추정, 항법 사용 금지'를 항상 띄운다**(GPS일 때는 'GPS 참고, 항법 사용 금지'). **ATO 보정은 지도 탭에만** 적용하고 NOTAM 판정·다른 탭 ETO는 바꾸지 않는다
- OFP 추정: 이륙 시각은 메인 정보줄 '이륙' 칸과 같은 값(state.tko). '지금 이륙'은 초까지 기억(nf.live tkoAt). 이륙 시각도 통과 기록도 없으면 항공기를 그리지 않는다(계획 ETD로 추측하지 않음). 누적시간은 navlog 값, 빠진 지점은 앞뒤 거리 비율로 채운다
- ATO: 기준점 하나(지점 + 시각)만 유지. 그 지점부터 뒤의 지도 ETO 라벨·잔여시간을 다시 계산. 미래 시각·이륙 이전은 거절, 예상과 30분 넘게 다르면 한 번 더 눌러야 적용
- GPS: 지도 탭이 화면에 보일 때만 watchPosition. 탭 이동·도구 화면·백그라운드에서 clearWatch, 60초 무응답이면 다시 건다. 20초 넘게 좌표가 없으면 추정으로, 다시 들어오면 GPS로. 정확도 2km 초과(Wi-Fi·기지국 추정)와 20초 넘은 저장 좌표는 버린다. 권한 거부면 끈다. 좌표는 저장·전송하지 않는다
- 2초마다 항공기 요소의 transform과 막대 글자만 바꾼다(지도는 다시 그리지 않음). 경도는 map.js unwrapTo로 펼쳐 날짜변경선에서 튀지 않는다
- 저장 `nf.live` {k, ato, gps, tkoAt}: 같은 OFP(편명·날짜·항로·비행시간)만 유지
- 검증: 이륙 전·순항·지점 위·도착 후·날짜변경선 양방향·극지·GPS 유실/복귀/거부/부정확 좌표 등(헤드리스 Chrome, 가짜 시계·가짜 GPS, 1180×820·820×1180). **iPad 실기와 실제 GPS 수신은 아직**

## 공항 지도 탭 (v1.26.0, airmap.js · airmap-view.js · airports/) — NOTAM 줄 맨 오른쪽
- 출발·도착·교체·REFILE 공항 배치 위에 활주로·유도로·주기장 폐쇄(빨강)·제한(노랑)을 칠한다. 판정은 목록과 같은 a.status(이륙시간 입력 반영), 시간대 밖 NOTAM은 기본 숨김
- 지도 소스(사용자 결정): 무료 소스만 쓴다. OpenStreetMap(ODbL, 화면에 출처·데이터 날짜 표시). 미국 공항은 FAA Open Data(Airport Diagram GIS)를 우선 쓰는 안이 있으나 아직 구현하지 않음. Jeppesen AMM 데이터(그림·도형)는 넣지 않는다. 다만 OSM이 틀리거나 빠진 항목은 사용자가 준 차트 스크린샷을 참고해 고치고, 빠진 유도로 중심선은 간단한 꺾은선으로 넣어도 된다(사용자 결정 2027-01-02 — 좌표·이름만 `tools/airport-fix-<ICAO>.json`에 담고 스크린샷은 커밋하지 않는다)
- **들어 있는 공항(사용자 결정: 대한항공 A350 취항지만):** RKSI RJAA RJTT RJBB RJGG RJFF ZSPD RCTP VHHH VTBS WIII NZAA LEBL LEMD LIRF LIMC CYYZ (17곳, 1.1MB, OSM 2026-12-28). 근거: aerolopa.com OAG 스케줄 2026-12-26~2027-01-24. 취항지가 바뀌면 `airports/list.txt`를 고친다
- **자동 받기:** `airports/list.txt`를 고쳐 `airport-map` 브랜치에 올리면 GitHub Actions(`.github/workflows/airports.yml` → `tools/fetch-airports.mjs`)가 없는 공항만 받아 커밋한다. 결과는 `airports/report.txt`. Overpass는 User-Agent로 앱을 밝히지 않으면 406으로 거절한다. 받은 뒤 sw.js FILES 추가·VERSION 올리기는 손으로 한다
- 데이터 만들기: `node tools/build-airport.mjs <ICAO> [overpass.json]` → airports/<ICAO>.js, manifest.js 갱신. **새 파일은 sw.js FILES에 추가하고 VERSION을 올린다.** 데이터가 없는 공항은 읽은 NOTAM 목록만 보여준다
- **추측해서 칠하지 않는다:** 구간(BTN A AND B, FM E TO THR 23R, SOUTH OF S)은 지도에서 잘라 칠하고, 자르지 못하거나 남는 문구가 있으면(`TWY B3 M F`) 전체를 점선으로. 단계별 공사 NOTAM(PHASE), 지도에 없는 이름, 읽지 못한 문장은 '표시하지 못한 NOTAM'에 남기고 경고한다
- **운용시간(D항, v1.26.1, core.js parseSchedule — 목록·지도 공통):** `HHMM-HHMM`과 일본 NOTAM의 `HHMM/HHMM`을 모두 읽는다. 시간 없이 이어지는 날짜 묶음(`08 14-17 21-24 2027 JAN 04-07 1530/2020`)은 뒤의 시간을 함께 쓴다(앞 묶음을 버리면 유효한 폐쇄가 숨는다). 해석하지 못하면 검토로 두고 지도 목록에 '운용 시간을 해석하지 못함'을 적는다
- **일본식 폐쇄 문구(v1.26.1):** `A1 THRU A10`, `SPOT 86`(=STAND), `K(BTN B AND B6),C(INT OF E1)`. 괄호 안을 정확한 구간으로 못 읽으면 원문을 적고 점선
- 검증(v1.26.1, KAL702 RJAA→RKSI 22DEC26 원본 PDF): 계획 0420Z·이륙 0500Z(ETA 0717Z)에서 RJAA 활주로·유도로 폐쇄 숨김, 이륙 1530Z에서 16R/34L·16L/34R 폐쇄 표시. 상태가 바뀐 25건은 모두 빗금 시간 NOTAM, 기존 형식 17종은 해석 동일
- 야간 모드에서는 일반 활주로·유도로를 어두운 갈색으로 두어 폐쇄(빨강)와 구분한다
- **차트 대조 보정(v1.59.0, RKSI):** `tools/airport-fix-RKSI.json`(이름과 점의 위치만)을 `tools/fix-airport.mjs`가 적용한다. build-airport.mjs로 다시 만들면 자동 적용, 점이 선에서 3m 넘게 벗어나면 적용하지 않고 알린다
  - 유도로 이름 16: P · P3~P11 · RW · R24 · RG · M16(동쪽) · R4(RW 남쪽) · A16(서쪽). 확장 전 옛 선 15개 삭제(북동쪽 R17~A16 사이). 주기장 11곳 이동(245·246·506·507·511~517 — OSM 점이 유도로 위나 다른 주기장에 있었음), 88곳 추가(208~225, 266~291, 501L/R, 511L/R, 520~553, 814~817)
  - **이름은 선을 하나씩 눈으로 확인하고 붙인다.** 글자에서 가장 가까운 선에 자동으로 붙이면 글자 밑 교차로 곡선에 붙는다(처음 33곳 중 25곳이 틀려 버림)
  - 위치: 차트 중심선과 OSM 중심선을 맞춰 1~2m, 주기장은 정지선 끝. 일부(L/R 번호·522~524·551~553·814~817)는 글자 위치라 수십 m 다를 수 있다
  - **선 추가(v1.60.0, 사용자 결정):** OSM에 없던 RE · R22 · R23 · R25 · R1 북쪽 · R4(R17~RW) · M15 동쪽 · A15 서쪽을 꺾은선으로 넣고, M16이 R4까지 이어지게 이름을 붙였다
  - **건물·계류장 외곽(v1.60.0):** OSM 관계는 외곽선을 조각으로 나눠 준다. 조각마다 닫아 그려 제2터미널이 삼각형으로 깨졌다. build-airport.mjs joinRings가 잇는다(RKSI 건물·계류장, LEBL 건물에 해당). LEMD 계류장 2곳은 OSM 원본이 열려 있어 그대로
  - **제1·2터미널 사이(v1.60.0):** OSM의 M9를 M10으로 고치고, 이름 없던 선을 M9·R9로(경계는 9W 지점), N2·N3는 N까지 이름을 이음. 지금 307~312 주기장 줄인 옛 유도로(옛 M10 포함 51선)와 옛 주기장 201~207 삭제. 주기장 307~312 · 326~332 · 349~353 추가(글자 위치라 수십 m 다를 수 있음)
  - **남은 것:** 이 줄의 동쪽(301~306 · 320~325 · 340~348)은 화면이 없어 넣지 않음. 제2터미널 북쪽 탑승동의 안뜰 구멍 2곳과 북쪽 계류장(208~215·283~291) 바탕색은 없음
- 검증(v1.26.0): AAR541 공항 NOTAM 문장 + 가상 배치로 헤드리스 Chrome 820×1180·1180×820 확인. 실제 인천 데이터: 활주로 길이가 OFP 값과 일치(16L/34R 3,999m = 13,123ft), AAR541 인천 NOTAM의 STAND 505·711 표시, 17개 공항 오프라인 저장 후 서버를 끄고 열림, 모든 탭 콘솔 오류 없음. 인천 서쪽 P 계열 유도로는 OSM에 이름이 없다(P·P3~P11은 v1.59.0에서 보정). 원본 PDF·iPad 실기 확인은 아직

## 인천 게이트·주기장 (v1.28.0, gate.js) — BRIEF 탭 Gate (Spot) 칸
- 자료: `../flight_No/data/gates.json` (저장소 flight_No의 `update-gates` 워크플로가 매시 17분에 저장). 출처는 인천국제공항공사 「항공기 운항 현황 상세 조회」(공공데이터포털 15140153, 이용허락 제한 없음), 키는 flight_No Secret `DATAGOKR_KEY`
- **AeroDataBox 게이트는 넣지 않는다**: 약관상 받은 자료를 제3자에게 배포할 수 없어 공개 저장소에 둘 수 없음. 해외 공항 게이트는 직접 입력
- 편 찾기: 편명(KAL084=KE084=KE84, AAR=OZ) + 인천 출발/도착 + OFP 시각과 10시간 이내에서 가장 가까운 편. 모두 기기 안에서 처리
- **값 우선순위(v1.31.0, 사용자 규칙, pickGate):** 인천공항 자료가 우선. 직접 입력하면 입력한 값을 쓰고 배치도도 그 위치를 표시한다. 입력한 뒤 자료에 새 값이 들어오거나 바뀌면 다시 자료를 쓰고 입력값을 함께 알린다. 입력 당시의 자료값을 `nf.brief`의 gateApi·gateArrApi에 적어 비교한다. 지우면 자료 값
- 인천 출발편: 입력칸(gate)과 대본 문장에 게이트를 넣는다. 인천 도착편: '인천 도착 주기장' 칸(gateArr)을 따로 두고, 출발 게이트 칸(gate, 해외)은 직접 입력만
- **메인 정보줄(v1.31.0, 입력 v1.33.0):** 비행시간 옆 `GATE [246] · SPOT 246`. 입력칸(#gateIn)은 BRIEF 탭 칸과 같은 값(인천 도착편은 `인천 SPOT`=gateArr, 그 밖은 gate). '위치'는 BRIEF 배치도로 이동(배치도에 있는 번호만). **'불러오기'**(인천 구간만): 자료를 새로 받아 값이 있으면 입력값을 지우고 자료 값을 쓴다. 자료에 값이 없으면 입력값을 지키고 이유를 적는다. 인천 구간이 아니면 입력만
- OFP 등록기호와 자료의 기번이 다르면 경고. 3시간 넘은 자료도 표시. 값이 없으면 [ 미정 ]
- **약식 배치도(gatemap.js):** 제2터미널 208~291번 71곳. 사용자가 준 이미지로 상대 위치만 참고해 직접 그린 그림이며, 차트 이미지는 저장소에 넣지 않는다. 배정된 주기장(없으면 게이트)을 채운 원으로 표시. L/R 스탠드는 같은 번호 자리에 이름표만 L/R로. 71곳에 없는 번호(원격 주기장 등)는 "배치도에 없는 위치"라고만 적는다
- 참고(v1.30.1): OSM 인천 지도에는 216~225·275~291이 없고, 208~215는 1.7km가량 떨어진 곳에 찍혀 있어 뺐다(tools/build-airport.mjs DROP_STAND — 다시 만들어도 빠짐). v1.59.0부터 차트 대조 보정으로 위치를 넣었다. 옛 번호 201~207도 v1.60.0에서 지웠다
- 저장: `nf.gate` {k: 편명|날짜, v} — 오프라인에서 같은 OFP를 다시 열면 마지막 값을 보여준다
- sw.js는 앱 폴더 밖 요청에 관여하지 않는다(게이트 자료가 캐시에 묶이지 않게)

## COMPANY RADIO (v1.55.0, cofreq.js) — 공항 이름 줄 아래
- 사용자 요청(2026-12-30): NOTAM 패키지의 출발지·목적지 company frequency 콜사인과 주파수를 보인다
- 출처: `[DEP]`·`[DEST]` 머리와 첫 분류 머리(◼) 사이의 `2. COMPANY RADIO : 129.35 …` 줄. 주파수와 콜사인으로만 나누고 글자는 OFP 그대로. `null`은 뺀다. 나눌 수 없으면 원문 한 줄, 줄이 없으면 'OFP에 COMPANY RADIO 없음'(다른 공항 값을 쓰지 않음)
- 같은 공항의 회사 공지(COAD) 중 교신을 다룬 것(CO.RADIO·CALL SIGN·DO NOT CONTACT 등)은 원문을 접어서 함께 둔다. 교체공항은 넣지 않는다
- 대한항공 OFP 원본에서 이 줄의 모양은 아직 확인하지 못함

## 공항 이름 (v1.20.0, airnames.js · tools/airnames-list.mjs)
- 메인 정보줄 제목 아래에 `출발 / 도착 / 교체` 3줄로 `ICAO 한국어 도시명+공항명 / ENGLISH CITY+AIRPORT`(한국어 먼저)를 표시한다. 교체 공항은 `ofp.altn`
- 출처: PA 책자(기장 방송 가이드 Rev.33) 5.1 국제·5.2 국내 공항 공식명칭. 책자 코드는 IATA 3글자라서 ICAO↔IATA 연결표를 airnames.js에 직접 만들었다(행: `ICAO|IATA|한국어 도시|한국어 공항|EN 도시|EN 공항|b/x`). 책자 규칙대로 공항명에 도시명이 들어 있으면 공항명만 쓴다
- **src=x(책자 외)** 공항은 사용자 지시로 일반 지식으로 채웠다(예: EDFH, KONT). 화면에 `책자 외` 칩을 붙여 구분한다. 이름표에 없는 공항은 ICAO만 두고 "이름표에 없는 공항"으로 표시한다(추측하지 않음)
- 국내 공항은 책자 표기(예: `서울 인천 국제공항 / INCHEON INTERNATIONAL AIRPORT`)를 그대로 쓴다
- NGO(RJGG)는 사용자가 준 5.1 변경 표기 `주부 센트레아 / CHUBU CENTRAIR`를 쓴다 (v1.23.3, 이전 `주부 / CENTRAL JAPAN`)
- 새 공항을 넣으려면 airnames.js ROWS에 한 줄 추가. 검증 목록은 `node tools/airnames-list.mjs > airnames-check.md` (ICAO·IATA·한영 이름·좌표표 일치 표)

## BRIEF 탭 (v1.22.0, brief.js · brief-view.js) — OFP 줄 맨 왼쪽
- 용도: 객실 합동 브리핑 대본. 원본은 Claude Doc "KE084 JFK-ICN 합동 브리핑 대본"(브리핑 시트 6블록 순서: Flight Information · Weather · Security · Sterile Cockpit · Emergency · Crew Coordination + 마무리·누락 체크). 대한항공 OFP도 아시아나와 같은 양식(사용자 확인, 2026-12-16)
- OFP에서 자동으로 채우는 값(파란 굵은 글씨): 편명·날짜(출발지 현지 날짜, 요일)·구간·ALTN, 기종(FPL 9항 `-A359/H`, 없으면 머리표 첫 칸), 등록부호(mel.js reg), ETD/ETA(이륙시간 입력 반영), 비행시간, 도착지 현지시각(연료표 옆 `HRS UTC+0100`), PAX 클래스별 예약/좌석(fuel.js pax — 예약이 좌석보다 많으면 빨간 문장), 출발·도착·교체 TAF 중 그 시각 기본+유효 줄(wx.js classifyTaf, 원문 그대로), 항로 FIR 이름(navlog `/ ZSHA FIR 236 SHANGHAI`의 이름, 없으면 코드), 초기·최고 순항 FL(navlog), SR 5 이상 구간(sr.js)을 이륙 후 경과·ETO·지속시간으로, 디스패치 노트의 TURB/CB/SIG WX 줄, MEL/CDL 항목(참고)
- 출발지 시차는 OFP에 없으므로 입력칸(RK 공항이면 +9 기본). 도착지 시차는 OFP 값, 없으면 입력칸(RK면 +9)
- **SR은 강도가 아니다**: 터뷸런스 표 강도는 사용자가 고른다(LGT ~ MOD-SEV). 상승·강하 줄은 직접 입력
- Alert Level(5 Green ~ 1 Red)을 고르면 브리핑 시트 View 표 문구가 대본에 들어간다. 2 Orange·1 Red는 '고위험편/위협편' 체크 시 봉인·수색 문장 추가
- **대본 문구(v1.22.2):** 사용자가 Claude Doc에서 직접 고친 문구로 교체. 기준 원본 = Claude Doc "KE084 JFK-ICN 합동 브리핑 대본"(https://claude.ai/artifact/9ecmxmQodjC1KAqpC6N1na), 프로젝트 사본 `claude/합동 브리핑 대본 KE084 JFK-ICN.md`. ⟨회사 규정 확인⟩ 자리와 '회사 표준 문구' 칸은 없앴다(문구를 대본에 직접 씀). 입력칸: 게이트·이름·온도·택시·활주로·CABIN 결함사항(cabDef)·서비스·휴식 등. 설정에는 비즈니스 클래스 이름만 남음. 원문 오타만 고침(captaion→captain, 10000f→10,000ft, ’→”)
- 저장: 기장 이름·클래스 이름 = `nf.briefG`(모든 비행 공통), 그 비행 입력값(승무원·게이트·Alert·강도·체크 등) = `nf.brief` {k: 편명|날짜, v}(같은 OFP를 다시 열면 유지, 새 OFP면 빈칸), 입력/읽기 모드 = `nf.briefMode`
- 입력 모드: 빈칸이 입력칸(글자 입력은 저장만 해서 포커스 유지, 선택·체크는 다시 그림, 같은 키 칸 두 곳은 같이 바뀜). 읽기 모드: 입력값 굵게, 빈칸은 주황 [ ]. 인쇄 시 입력칸 테두리 없이 값만
- 탭 숫자: 누락 체크 n/8
- 검증(v1.22.0, AAR541 축약 PDF·헤드리스 Chrome 1180×820·600×900): A359/HL7771, ETD 0225Z = 11:25 LT, 13:04, ETA 1529Z = 16:29 LT(UTC+1), PAX 0/0·27/28·283/283 = 310/311, FL320/FL400, SR 구간 AGAVO→IKEKA 0:24–0:30(0249–0255Z, 6분)·SEBLI→HCH 0:38–0:52(14분), 디스패치 TURB 6줄, 이륙 0610 입력 시 15:10 LT·ETA 1914Z = 20:14 LT·입력값 유지, Alert 2 + 고위험편 문장, 체크 → 탭 1/8, 같은 OFP 다시 열면 게이트·Alert·이름 유지, 야간 모드·인쇄·모든 탭 순회 콘솔 오류 없음. 전체 OFP 원본 PDF·iPad 실기 확인은 아직

## AIP/JEPP 탭 (v1.49.0, 이름 v1.51.0, rules.js · rules-view.js · enroute.js · enroute-view.js) — BRIEF 오른쪽
- 탭 이름은 **AIP/JEPP**(사용자 결정 2026-12-29, 이전 이름 '위반 주의' → 'AIP'). 탭 안은 비행 순서대로 **출발 / 경유 FIR / 도착**. 공항 카드는 화면 문구도 'AIP 카드'로 쓴다
- 목적(사용자 요청): 출발·도착 공항 AIP를 참고해 비행 중 위반을 막는다. 어떤 OFP든 출발지·목적지에 맞는 카드를 자동으로 띄운다
- 사용자 결정: 비행 순서대로, 카드를 누르면 AIP 원문, 그 나라 국지절차와 ICAO 차이(접힘), **유효일 경고, 소음 절차는 반드시 포함**. NOTAM은 넣지 않는다(OFP에서 봄). 교체공항·통과국·회사 FOM도 넣지 않고 '회사 기준이 더 엄격하면 회사 기준'만 적는다
- **카드와 AIP 원문은 이 저장소에 넣지 않는다.** 비공개 저장소 `Airbusdriver/aip-cards`에 두고(만드는 방법은 그 README), 앱은 `index.json`을 먼저 받아 바뀐 것이 있을 때만 `aip-cards-bundle.json`을 받아 IndexedDB(`ofp-rules`)에 저장한다. 커밋 메시지·PR에도 원문을 옮기지 않는다
- 받는 때: 앱을 열 때·OFP를 열 때·다시 온라인이 됐을 때(10분에 한 번), '새로 받기'. 키는 `nf.rulesKey`(Safari·Chrome·홈 화면 앱마다 따로). 못 받으면 저장된 카드를 쓴다. 키 없이 카드 파일을 불러와도 된다
- 의무/권고는 AIP 문구로 나눈다(shall·must·required·prohibited = 의무, should·recommended·requested = 권고)
- 유효일: 출발은 ETD, 도착은 ETA로 판정(이륙시간 입력 반영). 기간 밖이면 빨간 경고, 판이 바뀌는 날 앞뒤 하루는 노란 확인. **다음 판(v1.57.0, 사용자 결정 2026-12-30):** 판이 바뀌며 내용이 달라지는 공항은 두 판을 함께 두고(`a.next`, 만드는 곳은 aip-cards의 `src`의 `next`) 비행 시각으로 고른다(rules.js pickEdition). 고른 판과 시행 시각을 화면에 적는다. 탭 숫자 = 두 공항 카드 수, `판 확인`, `원문`, `없음`
- **Jeppesen 자료(v1.50.0, jepp.js, 사용자 결정 2026-12-29):** 국가 규칙은 AIP와 Jeppesen 원문을 나란히 보여주고 다른 점·개정일을 적는다. 어느 쪽이 맞는지는 정하지 않는다. **공항 카드는 AIP만 쓴다**(Jeppesen 공항 차트는 받지 않기로 함)
  - 회사 매뉴얼 원문이라 **이 저장소에도 aip-cards에도 넣지 않는다.** `*_jepp.json`을 기기에서 불러와 IndexedDB(`ofp-rules`의 `jepp`, 쪽 그림은 `jeppimg`)에만 저장. 커밋 메시지·PR에도 원문을 옮기지 않는다
  - 만들기: `python3 tools/build-jepp.py <PDF> <대조표_jepp_spec.json> <이름>_jepp.json --made=YYYY-MM-DD`. 대조표의 인용문이 그 쪽에 글자 그대로 없으면 쓰지 않는다. 512쪽·64개 나라, 모든 쪽의 원본 그림(webp)을 넣는다(약 41MB, 사용자 결정 2026-12-30). 그림은 기기에 쪽마다 따로 저장하고 펼친 쪽만 읽는다. **그림이 있으면 영어 추출 글자는 번역이 없는 나라에서도 보여주지 않는다**(v1.57.0)
  - 표시: 다름 / JEPP만 / 같음 / AIP만 / 대조 전. **대조한 뒤 AIP 글이 바뀌면 'AIP가 바뀜 · 다시 대조 필요'로 바뀐다**(대조표에 그때의 AIP 원문을 함께 둠). 비행일이 자료를 받은 날에서 28일을 넘으면 개정 확인 안내
  - **한글 번역(v1.52.0, 사용자 결정 2026-12-30):** 주제별 소제목과 항목 목록으로 다시 정리하되 내용은 줄이지 않는다. 숫자·FL·주파수·코드·관제용어는 영어로 둔다. shall·must·no person may = 의무, should·recommended = 권고이고 원문 낱말을 함께 적는다. 번역이 먼저 보이고 쪽 그림은 접어 둔다. **번역이 있으면 영어 원문 글자는 보여주지 않는다**(v1.52.1, 사용자 결정. 그림이 없는 쪽만 글자로. 원문은 '다시 번역 필요' 판정용으로 파일에 남긴다). 64개 나라로 넓히는 중(있는 나라는 `_jepp.json`의 `states.*.ko`로 확인)
    - **번역도 저장소에 넣지 않는다**(커밋 메시지·PR·테스트 포함). `_jepp.json`의 `states.KR.ko` {at, pages: 번역할 때의 쪽 원문, secs: [{h, i: [{t, v, s, lv, w, src}]}]}에만 담는다
    - 넣기: `python3 tools/jepp-ko.py <자료_jepp.json> <번역_jepp_spec.json> <결과_jepp.json>`. 빠진 원문·없는 숫자나 코드·의무/권고 표시가 하나라도 맞지 않으면 쓰지 않는다. **매뉴얼이 개정되면** 새 자료를 만든 뒤 두 번째 자리에 이전 `_jepp.json`을 넣어 번역을 옮긴다(옮기지 않으면 새 파일에는 번역이 없다)
    - **여러 나라(2026-12-30부터):** 나라마다 `CC.txt`를 쓰고 `python3 tools/jepp-mkko.py <자료_jepp.json> <번역 폴더> --out=<결과_jepp.json> --made=YYYY-MM-DD`로 넣는다. 원문 토막 번호는 `--show CC`로 본다. 표는 글자 추출이 흐트러지므로 쪽 그림과 대조한다. 번역 글도 저장소에 올리지 않는다
    - '다시 번역 필요': 앱이 번역할 때의 원문과 지금 원문을 쪽 이름으로 비교한다(줄바꿈 차이는 무시). 항목의 원문이 없어졌으면 그 항목에, 쪽 글이 조금이라도 다르면(개정일 포함) 그 쪽과 맨 위에 표시한다
  - 지금은 한국만 대조했다. 일본은 AIP GEN·ENR을 받은 뒤 대조한다
- 카드가 없는 공항: AIP 글이 있으면 AD 2.20~2.22 원문과 '카드 정리 전', 없으면 '자료 없음'(추측하지 않음)
- 검증: 자동 테스트(가상 카드), 실제 카드로 RKSI·RKSS·RJAA·RJTT·RKPC 화면(1180×820·820×1180, 라이트·다크·야간). 실제 GitHub 받기와 iPad 실기는 아직

### 경유 FIR (v1.51.0, enroute.js 계산 · enroute-view.js 화면)
- 사용자 규칙(2026-12-29): ① 매뉴얼 전체 PDF를 못 읽으면 나눈 파일을 읽는다 ② 공항 차트는 Jeppesen을 올리지 않는다. 출발지·목적지는 AIP 카드가 맡는다 ③ 찾지 못한 내용은 '자료 없음'(코타키나발루 CPDLC 주소, 필리핀 비상 절차 등) ④ md로 바꾼 글은 표가 깨질 수 있으므로 복잡한 내용은 카드로 옮길 때 원본 쪽과 대조한다
- 카드 원본은 비공개 저장소 aip-cards의 `fir/data.mjs`(우리말 요점 + 쪽 이름·개정일·PDF 쪽). **매뉴얼 PDF·md·원문·차트 그림은 어느 저장소에도 넣지 않는다**(드라이브 `Jeppesen` 폴더에만). 이 저장소에는 카드 내용도 넣지 않고, 커밋 메시지·PR에도 옮기지 않는다. 묶음의 `fir`로 공항 카드와 함께 받는다
- FIR 순서·시각은 ctx.firWin(이륙시간 입력 반영). 카드 조건: `f` 이 FIR에서만 · `seq` 두 지점을 이 순서로 지날 때만 · `into` 그 지점에서 그 나라로 들어갈 때만. `lev`가 있으면 navlog 계획 FL과 비교한다(미터 환산 때문에 ±1은 일치)
- CPDLC 로그온: 진입 몇 분 전 범위를 UTC로, 운용시간 밖·대상 항로 아님·자료 없음을 구분한다. 기체 장비로 가능한지는 판정하지 않는다
- 카드가 없는 나라는 '정리 전'과 매뉴얼 쪽 번호. 매뉴얼을 뽑은 지 28일이 넘으면 경고. '아직 확인받지 않았습니다'는 사용자가 카드를 확인하면 뺀다
- 카드가 있는 나라(18): 한국·인도네시아·말레이시아·필리핀·일본·중국·몽골·카자흐스탄·우즈베키스탄·투르크메니스탄·아제르바이잔·아르메니아·조지아·튀르키예·루마니아·헝가리·오스트리아·독일(불가리아는 매뉴얼에 쪽이 없음)
- 검증: KAL436(원본 PDF) FIR 5곳, AAR541 FIR 21구간(축약 OFP에 실제 경계 지점·시각을 넣은 파일) 순서·시각·배정 고도 비교, 1180×820·820×1180·야간·다크. iPad 실기와 실제 GitHub 받기는 아직

## BP 탭 (v1.27.0, bp.js · bp-view.js) — BRIEF 오른쪽
- 용도: A350 Best Practice 정리(필수·허용·역할·KE 관행, 심사 전 셀프 체크). OFP 내용과 무관하게 항상 같은 내용을 보여준다
- **내용은 저장소에 넣지 않는다(공개 저장소).** 회사 절차·보안 관련 내용이 들어 있다. 사용자가 정리 HTML 파일을 기기에서 고르면 IndexedDB(`ofp-bp`)에만 저장한다. `.gitignore`: `*Best_Practice*.html`. 커밋 메시지·PR·이 문서에도 내용을 옮겨 적지 않는다
- 불러오기: BP 탭 버튼, 설정, 'PDF 열기'(.html). 새 파일을 불러오면 통째로 바뀐다
- 읽는 구조: `section > h2(.n 번호) + ul.items > li[data-t=must|opt|role|ke]`, `#checks li(.q/.a)`, `.legend`, `footer`. 허용한 태그·클래스만 남기고 스크립트·이벤트·링크·스타일은 버린다. 파일 원문은 요약하지 않는다
- 보기·답 가리기·체크는 `nf.bp`(모든 비행 공통). 체크는 질문 문구로 기억해 파일을 바꿔도 같은 질문이면 유지. 답을 가린 상태에서 체크하면 그 답이 보인다
- 탭 숫자: 체크 n/전체, 불러오기 전에는 '없음'
- 검증(간이 OFP, 헤드리스 Chrome 820·1180·390폭): 83개 항목 글자가 원본과 동일, 체크 18개, 필터, 새로고침 유지, 잘못된 파일 거절, 스크립트 제거, 지우기, 야간 모드, 모든 탭 콘솔 오류·외부 요청 없음. iPad 실기 확인은 아직

## 항로 대조 탭 (v1.5.x, route.js · route-view.js)
- 비교 대상: OFP 상단 company route 문자열(`RKSI..NOPIK Y697 … DEBH2B EDDF` 형식) ↔ ATS FPL 15항
- 지점 이름과 각 지점으로 들어오는 항로(또는 DCT)를 LCS로 정렬해서 비교한다. 출발·SID·STAR·목적지는 따로 비교한다.
- 좌표 표기 통일: 39N160E = N39E160 = navlog ARINC 약식(39E60, 40N70은 navlog 위경도로 변환)
- 절차명 ARINC 6자 약식(DEBH2B ↔ DEBHI2B)은 "일치(약식 표기)"로 처리한다.
- **사용자 규칙(v1.22.1):** 이름만 비교하지 않고 좌표도 비교한다. 이름이 달라도 좌표가 같으면(0.05분 이내) 같은 지점으로 짝짓고 "일치(좌표)" + "waypoint 이름은 다르지만 좌표 일치: 5N310 = 5330N11000W (N53°30.0′ W110°00.0′)"로 표시한다. 좌표는 좌표 표기면 그대로, 이름이면 navlog(같은 이름·전체 이름)에서 읽는다. 불일치 행에도 좌표를 함께 적는다. 검증: AAR222 RKSI→KJFK(company 5N310 ↔ FPL 5330N11000W) 21지점 일치, 5300N11000W로 바꾸면 불일치 2행 검출
- **사용자 규칙:** step climb/descent 때문에 FPL에 지점이 추가돼도 같은 항로 안(W28 KEVOB W28)이면 일치로 표시한다. navlog에서 앞뒤 지점 사이에 있는지 확인하고, 없으면 "확인"으로 표시한다.
- 미터 고도(S/M)는 회사 China/Mongolia METER/FEET CONVERSION TABLE 기준으로 미터와 FL·ft를 함께 쓴다.
- 속도·고도 변경점 표: navlog에서 그 지점 뒤 처음 도달하는 순항 FL과 비교한다(±1은 ≈).
- OFP 안에 있는 ATS FPL 사본끼리 15항이 다르면 경고한다.
- 항로 DB가 없어서 항로 안쪽 경유 지점은 검증하지 않는다.

## MEL/CDL 탭 (v1.8.0, mel.js · mel-view.js) — INIT 탭 왼쪽
- 출처: DISPATCH RELEASE INFORMATION 페이지의 "n. MEL / CDL ITEMS"부터 다음 번호 머리("4. FUEL BURN ADJUSTMENT") 앞까지
- 항목 형식 `- MEL 21-59-01A : 설명` / `- CDL 27-21 : 설명` → 구분, 번호, OFP 원문, ATA 장 이름(참고용 표)
- 등록부호: "I HEREBY RELEASE THE FLIGHT …, HL7771, ETD …" 줄
- 디스패치 노트 중 MEL/CDL 문장(예: CHECKED ABOVE MEL (NO RESTRICTION ON FLIGHT PLANNING))도 함께 보여준다.
- **번호 형식(v1.24.1):** 번호는 숫자를 포함한 콜론 앞 문자열이면 모두 읽는다(대한항공 OFP `MEL 24-22-02A_350`). 형식을 못 읽은 줄은 NIL로 처리하지 않고 원문 그대로 항목으로 보이며 경고한다. **NIL은 OFP에 NIL로 적혀 있거나 칸이 비었을 때만** 표시한다
- 아시아나 OFP는 설명을 약 40자에서 잘라 출력하므로, 한 줄 설명이 36~42자이거나(여러 줄로 이어지거나 더 길면 자르지 않는 양식) 따옴표·괄호 짝이 맞지 않으면 "끝 잘림?"으로 표시한다. 잘린 문구는 추측해서 채우지 않는다.
- 항목이 없거나 NIL이면 "MEL / CDL 항목 없음 (NIL)", 머리 자체가 없으면 경고한다. 탭 숫자 = 항목 수

### MEL·CDL 조건·절차 표시 (v1.25.0, meldb.js · mel-view.js)
- **회사 MEL·CDL 원문은 저장소에 넣지 않는다(공개 저장소).** 번역 파일처럼 JSON 파일을 기기에서 불러와 IndexedDB(`ofp-mel`, 키 `mel`·`cdl`)에만 저장한다. `.gitignore`: `*_mel.json`, `*_cdl.json`. 테스트용 원문 조각도 커밋하지 않는다
- 만들기: `node tools/build-meldata.mjs <MEL.pdf> <이름>_mel.json --approved=YYYY-MM-DD`, `node tools/build-cdldata.mjs <CDL.pdf> <이름>_cdl.json --approved=YYYY-MM-DD` (poppler, CDL은 ImageMagick도 필요). 인가일은 PDF에 도장 그림으로만 있어 눈으로 읽어 넣는다. TR 번호는 파일 이름에서 읽는다. 개정되면 다시 만들어 불러온다
- 형식: `ofp-mel-v1`(items: 디스패치 조건, ops: (o) 절차), `ofp-cdl-v1`(items, gen: 공통 제한·성능, ill: 위치 그림 webp). `ac`가 있으면 그 기번에만 적용. 본문의 `\f숫자` 줄은 PDF 쪽 바뀜
- **개정 표시(사용자 요청):** 탭 위쪽과 설정에 MEL·CDL 각각의 REV 번호, 인가일, TR 번호, 발행일을 보여준다. 탭에서는 데이터가 없거나 NIL이어도 맨 위에 항상 보이고, 없으면 '불러온 데이터 없음'과 불러오기 버튼(v1.37.3). 버전 번호를 앱에 박아 넣지 않는다(불러온 데이터와 어긋날 수 있음)
- 번호 연결: MEL은 `_350` 같은 접미를 떼고 찾는다. 조건 글자가 없으면 그 항목의 모든 조건. CDL은 앞 두 쌍으로 찾는다. 없는 번호·적용되지 않는 기번은 경고하고 추측하지 않는다
- **적용 기번이 아니거나(예: 777) 등록부호를 모르면 내용을 표시하지 않는다**
- MEL: Repair Interval, After Door Closed(Crew Defer / Return To Gate), 조건 원문, FLIGHT PLANNING RESTRICTIONS, (o) 절차, 'Refer to Item' 참조 항목(접힘). CDL: 원문(성능·제한 포함), 위치 그림(접힘), 공통 규칙(접힘), 함께 적용할 수 없는 조합·같은 ATA 장 2개 이상 경고
- 원문은 요약·번역하지 않고 그대로 보여준다
- 검증(간이 OFP PDF, 헤드리스 Chrome 820×1180): HL7771 MEL 3건, HL8746 `24-22-02A_350`·글자 없는 번호·SB별 중복·적용 안 되는 기번·없는 번호, HL8360 CDL 4건(조합 금지 1쌍·같은 장 1쌍 경고), HL8010 표시 안 함, NIL, 저장 후 새로고침 유지, 지우기, 잘못된 파일 거절, 야간 모드, 모든 탭 콘솔 오류·외부 요청 없음. 실제 OFP PDF·iPad 실기 확인은 아직

## NOTICE 탭 (v1.35.0, notice.js · notice-view.js) — MEL/CDL 탭 왼쪽
- 출처: DISPATCH RELEASE INFORMATION 페이지의 "n. FLIGHT SPECIAL NOTICE"부터 "MEL / CDL ITEMS" 머리(없으면 다음 번호 머리) 앞까지. `- …` 줄과 한 줄 전체가 `// … //`인 줄에서 새 항목을 시작한다
- 이 비행 공지를 위에, 모든 OFP에 있는 공통 문구(RVSM 고도계 기록, 제출된 ATS FPL 우선)를 아래에 둔다. 항목마다 OFP 원문을 항상 함께 보여준다. 탭 숫자 = 공통 문구를 뺀 공지 수
- 요약 규칙: 직항 요청(현재 계획·요청 경로·시작 지점 ETO와 이륙 후 경과, FPL 15항과 대조) · 센터 탱크 연료 확인(적용 범위와 FUEL & LOAD의 BLOCK 비교, 바꾸지 않았으면 계획 BLOCK) · 보안 상태 보고(보고 지점 ETO, 내용, NOTAM 번호) · 노선 연료 통계
- **규칙에 맞지 않는 공지, 부정문(DO NOT, NOT AVBL 등), 직항이 둘 이상인 공지는 요약하지 않고** '원문 확인'으로 원문과 본문에 나온 navlog 지점 ETO만 보여준다(추측 금지, 직역은 이 문장들에서 뜻이 틀려 쓰지 않음)
- 검증: KAL436 WIII→RKSI 28DEC26(원본 55쪽 PDF, 헤드리스 Chrome 820×1180·1180×820) 공지 2건 — RUGMA DCT OLMEN(ETO 2119Z, 이륙 후 5:49, 이륙 1600 입력 시 2149Z), 센터 탱크 98,000–102,600 LB와 BLOCK 106,400 LB 범위 밖. AAR541은 해당 문장만 넣어 확인(DOVIV 보안 보고, 연료 통계). 야간 모드·모든 탭 콘솔 오류 없음(게이트 자료 404 제외). iPad 실기 확인은 아직

## 3% CONT 탭 (v1.36.0, cont3.js) — FUEL & LOAD 오른쪽
- 표시 조건: 연료표가 `3 PCT CONT`이거나 NOTAM 패키지에 `3% ERA`(목록 줄 또는 `[3% ERA]` 머리)가 있을 때만. 탭 숫자 = 3% ERA 공항, 경고가 있으면 '확인'
- 내용: FOM 5.6.4.3 a) 요약(통보·위치 연료 보고·CONT 소진 예상 시 협의·적용 조건·3% ERA 선정 기준). 개정 정보는 FOM_REV. FOM이 개정되면 문구와 함께 고친다
- 이 비행 값: 3% ERA, CONT와 TRIP 대비 %, ETA + 15분(이륙시간 입력 반영), 목적지 최소 잔량 = ALTN + FINAL(ALTN이 없으면 숫자를 만들지 않음), 3% ERA 원의 중심 = max(25%, 20% + 50 NM)·반경 20%(OFP TRIP DIST)
- 경고: REFILE 비행인데 3%, 3% CONT인데 3% ERA 없음, 3% ERA가 있는데 CONT가 3%가 아님. 기상·착륙거리·ERA가 원 안에 있는지는 판정하지 않는다
- 검증(간이 OFP PDF 6종, 헤드리스 Chrome 820×1180·1180×820): 정상·5%(탭 숨김)·ERA 없음·5%+3% ERA·REFILE·ALTN 없음, 이륙 0310 입력, 야간 모드, 모든 탭 콘솔 오류 없음(게이트 자료 404 제외). 실제 3% OFP 원본·iPad 실기 확인은 아직

## WX 탭 (v1.15.0, wx.js · wx-view.js) — MEL/CDL과 INIT 사이
- 출처: OFP "WEATHER BRIEFING"의 DEPARTURE / ARRIVAL / ALTERNATE WEATHER 아래 TAF (ENROUTE는 제외). OFP에는 METAR가 없어 TAF만 보여준다(METAR/SPECI가 있으면 파서가 읽도록 해 둠)
- 공항: 머리의 출발·도착·ALTN/xxxx ICAO로 찾는다. 그 외 공항(REFILE 공항 등)은 접힌 "그 외 공항 TAF"에 둔다
- 맨 위에 ETD·ETA(이륙시간 입력 반영, ctx.etd/ctx.eta). 출발은 ETD, 도착은 ETA, 교체공항은 ETA + ALTN 비행시간(머리 연료표 "ALTN/xxxx 연료 HH.MM", 없으면 ETA 기준+경고) 시각 기준으로 TAF 변화 그룹(BECMG/TEMPO/PROB/FM)에서 그 시각에 유효한 줄을 강조하고 ±60분 이내 줄은 표시한다. 예보 내용은 해석하지 않고 원문 그대로 둔다
- 기준 시각이 TAF 유효기간 밖이면 경고. 완료된 BECMG·FM은 상태가 이어지므로 흐리게 하지 않는다
- 탭 숫자: ✓ / 확인(경고 있음) / ?
- **ATIS(v1.45.0, atis.js, 사용자 요청):** airframes.io `GET /v1/atis/latest`를 앱이 직접 받는다(CORS 허용 확인). 요청 공항은 OFP의 출발·도착·교체·REFILE·ERA·TAF 공항만(최대 50곳, 요청 1회). 무료 키 한도 1분 10회·하루 500회
  - 키는 설정에서 넣어 localStorage `nf.atisKey`에만 둔다(저장소·커밋 금지). 받은 ATIS는 `nf.atis`(24시간). Safari·Chrome·홈 화면 앱마다 따로 넣는다
  - WX 탭을 열 때와 보고 있는 동안 5분마다 받는다. 오프라인이면 마지막 자료를 경과 시간과 함께 표시
  - 항공기가 요청한 것만 모인 자료라 출발 ATIS는 오래된 것이 많다. **마지막 수신 뒤 60분이 지나면 '지난 ATIS'**, CRC 오류는 '수신 오류'로 표시. 원문 그대로, 해석·추측 없음. 출발공항은 출발+도착용, 그 밖은 도착용(없으면 출발용), 자료 없는 REFILE·ERA 공항은 표시하지 않음
  - atis.guru는 외부에서 읽는 것을 막아 두어 쓰지 않는다. ATIS 본문은 공개 저장소에 올리지 않는다(대량 재배포는 airframes.io 사전 협의 필요)

## INIT 탭 (v1.7.x, init.js · init-view.js) — FUEL & LOAD 탭 왼쪽
- A350 FMS ACTIVE/INIT 페이지 배치대로 표시한다.
- 값 출처:
  - FLT NBR = FLIGHT RELEASE 편명
  - FROM/TO = FLIGHT RELEASE
  - ALTN = ALTN/xxxx
  - **CPNY RTE = OFP 머리표 ROUTE 칸 노선코드 그대로** (사용자 확인: AAR204 = NR14, AAR541 = R13), 도시쌍도 함께 표시
  - CRZ FL = ATS FPL 15항 첫 순항 FL, 변경 지점 목록도 FPL 15항 기준(미터 고도 S/M은 환산표로 FL 변환). 15항이 없을 때만 navlog 사용
  - MODE = ECON
  - CI = SPEED SKD "CRZ- nn"
  - TRIP WIND · CRZ TEMP = 머리표 AVG WIND/TEMP (M039/M56 → HD039, −56°C; P는 TL)
- TROPO: OFP에 값이 없으므로 ISA 기본값 36090 FT(점선 칸). OFP에 TROPO 값이 생기면 그 값을 쓴다.
- ALTN RTE: 빈칸, 옆에 OFP "ROUTE TO ALTN" 경로를 표시한다.

## FUEL & LOAD 탭 (v1.6.x, fuel.js · fuel-view.js)
- 용도(사용자 결정): FMS 초기 셋업 전용. 로드시트 입력·재계산 없음(v1.6.1에서 제거). 기본은 OFP 계획값을 표시한다.
- **BLOCK 변경(v1.39.0, 사용자 요청):** FMS 화면의 BLOCK 칸에 직접 입력(`195.5` 또는 OFP 표기 `1955`). OFP 값과 차이를 옆에 두고, 따라 바뀌는 TRIP·TOW·LW·EFOB·EXTRA 옆에도 증감량을 붙인다(v1.41.0). 아래 '변경 전후' 표에 BLOCK·TRIP·TOW·LW·EXTRA·EFOB의 OFP/변경/차이를 보인다. TRIP은 OFP 노트 `TRIP FUEL INCREASE FOR n ADDITIONAL TAKE OFF WEIGHT`로 추정(없으면 그대로 두고 안내). EFOB DEST = FOD + 변경분. 필요 연료(RQD TAKEOFF + TAXI)보다 적으면 경고, 무게 제한은 바꾼 값으로, OFP 합계 검증은 계획값으로. 저장 `nf.block` {k, v} — 같은 OFP에서만 유지, 계획 연료·무게가 다른 새 OFP면 버린다. 탭 숫자 '변경'. TRIP 추정은 줄일 때도 같은 비율(사용자 결정). NOTICE 탭의 BLOCK 표시·센터 탱크 범위 판정도 바꾼 BLOCK을 쓰고 OFP 값을 함께 적는다(사용자 결정). 그 밖의 탭은 OFP 계획값 그대로
- 파싱 대상: OFP CFP 머리(FLIGHT RELEASE ~ DIST LATITUDE)의 연료표(TRIP · RESERVE · ALTN/xxxx · FINAL RES · n PCT CONT · REFILE RES · RQD TAKEOFF · DISC · TANKERING · PLN TAKEOFF · TAXI · RAMP OUT · FOD)와 무게 열(ZFW · MZFW · TOW · MTOW · LDW · MLDW · TOF · TIF · PLD · SOW · PLAN AGTOW)
- 단위: 헤더 UNIT 값(100LBS/100KGS) 그대로 쓰고, 화면에는 ÷10 (예: 1935 → 193.5 = ×1000 LB)
- 값 출처(사용자 확정):
  - ZFW = OFP ZFW · BLOCK = RAMP OUT · TAXI · TRIP(연료/시간)
  - RTE RSV = n PCT CONT 값 (%는 TRIP 대비 자동 계산)
  - ALTN = ALTN/xxxx · FINAL = FINAL RES · CI = SPEED SKD "CRZ- nn"
  - TOW = ZFW + BLOCK − TAXI · LW = TOW − TRIP
  - MIN FUEL AT DEST = ALTN + FINAL
  - EXTRA = BLOCK − TAXI − TRIP − RSV − ALTN − FINAL (= DISC + TANKERING)
- **EFOB 규칙:** EFOB DEST = OFP FOD, EFOB ALTN = FOD − ALTN FUEL. 계산값 BLOCK − TAXI − TRIP과 다르면 검증표에 ✗
- **PAX NBR 규칙:** DISPATCH RELEASE INFORMATION > PAX/CARGO RESERVATION의 "PASSENGERS: FIRST a/x BUSINESS b/y ECONOMY c/z"에서 a+b+c (예: 0+27+283)
- **ZFWCG = 30.0% 고정** (사용자 결정, v1.24.2, fuel.js ZFWCG_FIXED). OFP에 CG 값이 없어서 FMS 초기 셋업에는 항상 30.0을 넣는다
- OFP 합계 검증(RESERVE · RQD · PLN TAKEOFF · RAMP · FOD · EFOB DEST · TOF · TOW · LDW · ZFW · EXTRA)과 무게 제한 여유(MZFW · MTOW · PLAN AGTOW · MLDW)를 보여준다.
- 참고 정보: REFILE 결심점 필요/계획 연료, CCF(DISC 포함), DISC 사유, PERF FACTOR, PAX NBR 계산식, PAYLOAD, 노선 TRIP 통계
- n PCT CONT 값이 REFILE 기준일 때(예: AAR541의 5 PCT CONT 0.9 = REFILE TEGRI→EDDF 기준, TRIP의 0.5%) 화면에 설명을 표시한다.

## NOTAM 해석 구성
1. 요약 (한국어 한 줄, 규칙 기반) — interp.js
2. 전문 해석 — 설정에서 방식 선택: 번역 파일 우선(없으면 직역, 기본) / 번역 파일 + 직역 함께 / 직역만
   - 전문 직역: literal.js, 오프라인, 축약 없음 (어순은 영어식)
   - 번역 파일: Claude 대화(구독)에서 만든 자연스러운 전문 번역 JSON을 불러와 기기에 저장 — trfile.js
3. 영문 디코딩 (ICAO Doc 8400·FAA 약어 풀어쓰기) — decode.js. 조종사가 흔히 쓰는 약어(DME, ILS, SID 등)는 그대로 둔다.

## 번역 파일 만드는 절차
1. 사용자가 OFP PDF를 주면 `node tools/export.mjs <OFP.pdf> to-translate.json` 실행 (앱과 같은 판정, 제외·ERA 항목 제외)
2. 각 항목을 축약 없이 자연스러운 한국어로 전문 번역해 `ko`에 채운다. 식별부호·주파수·좌표·FL·시각은 원문 그대로 둔다.
3. 형식: `{"format":"notam-ko-v1","flight","dep","dest","date","items":[{"loc","id","h","ko"}]}`
   파일명은 영문 (예: `AAR541_RKSI-EDDF_20261102_ko.json`). **번역 파일도 OFP 내용을 담으므로 커밋하지 않는다.**
4. 사용자는 iPad 앱에서 PDF와 함께 선택하거나 설정 → 번역 파일 불러오기. 해시(h)가 같으면 정확히 연결된다.

## 기본 설정
판정 폭 25NM · 시간 여유 통과 전 30분 / 후 120분 · 고도 여유 2000ft · 화면 모드 자동/라이트/다크/야간(적색). 이륙시간은 메인 정보줄에서 입력한다.

## 파일 구성
- `index.html` · `app.js` · `core.js`(파싱·경로 매칭)
- `route.js` / `route-view.js` (항로 대조)
- `mel.js` / `mel-view.js` (MEL/CDL) · `meldb.js`(MEL·CDL 데이터) · `tools/build-meldata.mjs` · `tools/build-cdldata.mjs`
- `notice.js` / `notice-view.js` (NOTICE — FLIGHT SPECIAL NOTICE)
- `init.js` / `init-view.js` (INIT)
- `fuel.js` / `fuel-view.js` (FUEL & LOAD)
- `cont3.js` (3% CONT — FOM 3% Contingency Fuel 절차 요약)
- `edto.js` / `edto-view.js` · `refile.js` / `refile-view.js`
- `wx.js` / `wx-view.js` (WX) · `atis.js`(ATIS 받기)
- `sr.js` / `sr-view.js` (SR) · `charts.js`(차트 판독) / `charts-load.js`(PDF 그림·저장) / `charts-view.js`(화면)
- `brief.js` / `brief-view.js` (BRIEF 합동 브리핑 대본)
- `secy.js` / `secy-view.js` (SECURITY — 회사 보안 공지)
- `bp.js` / `bp-view.js` (BP — Best Practice)
- `rules.js` / `rules-view.js` (AIP/JEPP — 공항 카드) · `enroute.js` / `enroute-view.js` (경유 FIR) · `jepp.js`(Jeppesen 자료) · `tools/build-jepp.py` · `tools/jepp-ko.py` · `tools/jepp-mkko.py`(한글 번역 넣기)
- `live.js` / `live-view.js` (지도 탭 항공기 위치)
- `pa.js` (알림 팝업 — clearance 요청·도착 안내방송·TOD) · `clr.js`(공항별 요청 시점) · `tools/fetch-clr.mjs`(AIP 대조) · `data/clr.json`(자동 갱신)
- `map.js` / `map-view.js` (지도) · `mapdata/` (배경 레이어 파일) · `tools/build-mapdata.mjs` · `aptcoords.js`(공항 좌표 확장표) · `tools/build-aptcoords.mjs`
- `fcomtab.js`(기번별 OEB·TAB) · `tools/build-tabdata.py`
- `acft.js`(A350 기번별 KE/OZ 기체 차이) · `regcheck.js`(등록기호 대조) · `cofreq.js`(COMPANY RADIO)
- `airnames.js`(공항 이름표) · `tools/airnames-list.mjs`(검증 목록)
- `addons.js`(도구 메뉴) · `addon/addon.js`(도구 공통) · `addon/rest/` · `addon/flight/` · `addon/asr/`(ASR 초안, calc.js 계산) · `asr.js`(ASR에 넘길 OFP 값)
- `interp.js`(요약) · `literal.js`(전문 직역) · `decode.js`(영문 디코딩) · `trfile.js`(번역 파일)
- `tools/export.mjs`
- `pdf.min.mjs` / `pdf.worker.min.mjs` (pdf.js)
- `sw.js` · manifest · 아이콘

## 검증 방법
- **자동 테스트(v1.43.1, test/):** PR을 열거나 main에 올리면 GitHub Actions(`.github/workflows/test.yml`)가 돌린다. 로컬: `node --test "test/*.test.mjs"`, `npm i --no-save playwright` 뒤 `node test/browser.mjs chromium|webkit`(크롬 경로는 `CHROME=`)
  - `parse.test.mjs` 읽은 값·계산·NOTAM 판정 / `live.test.mjs` 항공기 위치 계산 / `repo.test.mjs` 오프라인 목록·버전·공개 금지 자료·이름 / `browser.mjs` PDF 열기·모든 탭·고장 격리·도구·오프라인(chromium만)
  - `fixtures/demo-refile.txt`는 **실제 운항과 무관한 가상 OFP**다. 실제 OFP의 문장·값을 옮겨 넣지 않는다. 대한항공 양식·EDTO는 helpers.mjs에서 이 파일을 바꿔 만든다
  - 실패하면 의도한 변경인지 먼저 확인하고, 의도한 것일 때만 기대값을 고친다. 새 탭·새 규칙을 만들면 테스트도 넣는다
  - 다루지 않는 것: 차트 판독(ASC·CROSS), 실제 OFP 원본, iPad 실기 — 아래 방법으로 따로 확인한다
- 검증용 OFP는 로컬 폴더에만 둔다 (커밋하지 않음). pdftotext 추출본과 앱(pdf.js)의 줄 구성이 다를 수 있으므로 앱 검증은 원본 PDF로 한다.
- 수정 후에는 헤드리스 Chrome으로 PDF를 열고 모든 탭을 오가며 오류가 없는지 확인한다.

### 검증 기록 (기대값)
- AAR541 RKSI→EDDF 02NOV26 (96쪽, NOTAM 243건): FIR NOTAM 85건 중 관련 8 / 검토 26 / 제외 51. v1.1.0 최적화 후 결과 동일, 판정 계산 약 310ms → 55ms.
- v1.4.0 번역 파일 불러오기: 샘플 번역 파일(경로·FIR 34건) 34건 모두 해시 일치.
- v1.5.0 항로 대조: AAR541(30지점, step 지점 KEVOB·FKG·NEBIT·ASPAT, STAR DEBH2B/DEBHI2B 약식) 일치. AAR204 RKSI→KLAX(17지점, OTR7·좌표 지점, LESBU step) 일치. 인위적으로 만든 불일치는 모두 검출.
- v1.6.x FUEL & LOAD (AAR541): ZFW 395.8 · BLOCK 193.5 · TAXI 1.2 · TRIP 176.1/13:04 · RSV 0.9 · ALTN EDFH 5.0/00:19 · FINAL 5.1/00:30 · PAX 310 · CI 40 · TOW 588.1 · LW 412.0 · EFOB DEST 16.2(FOD) / ALTN 11.2 · MIN DEST 10.1 · EXTRA 5.2. OFP 합계 11항목 모두 일치.
- v1.7.x INIT:
  - AAR541: AAR541 · RKSI/EDDF/EDFH · R13 · FL320(→321→361→381→380→400) · CI 40 · HD039 · −56°C · 36090
  - AAR204 RKSI→KLAX 14NOV26: AAR204 · RKSI/KLAX/KONT · NR14 · FL330(→350→370→390, FPL N0500F330 일치) · CI 40 · TL104(P104) · −55°C · 36090 · ALTN 경로 KLAX..LAX J96 PDZ..KONT
- v1.8.0 MEL/CDL:
  - AAR541: MEL 3건 21-59-01A · 30-81-01A · 50-20-01A (3건 모두 끝 잘림), 노트 CHECKED ABOVE MEL, HL7771
  - AAR204: CDL 2건 27-21(잘림) · 27-23, 노트 CHECKED ABOVE CDL, HL8360
- v1.24.1 MEL/CDL (KAL0436 WIII→RKSI 26DEC26, 원본 54쪽 PDF, HL8746): MEL 1건 24-22-02A_350(두 줄 설명 전체, 끝 잘림 아님), 노트 CHECKED ABOVE MEL, 모든 탭 콘솔 오류 없음. AAR541 3건·AAR204 2건은 해당 줄만 넣어 결과 동일 확인
- v1.12.0 SR (원본 PDF로 검증, pdftotext 독립 추출과 SR 5 이상 값 일치):
  - AAR541: 154구간, 최대 SR 7 AGAVO→IKEKA. 5 이상 3구간 — AGAVO→IKEKA(7) · SEBLI→HCH(WEH 6 · FZ 6 · TEKAM 5 · HCH 5) · PIGAL→TIRBA(5). 이륙 0610 입력 시 IKEKA ETO 0640Z
  - AAR204: 58구간, 최대 SR 7 (TATAM · BEKEN · ADNAP · 40E80 · ETP2 · 39N60). 5 이상 6구간 — LESBU→BUSKO · IGOBI→TATAM · SDE→BEKEN · OATIS→EMRON · 40E70→40E80 · 40N70→39N60
  - 이륙시간 입력칸이 NOTAM 이외 탭(항로 대조~SR)에서 동작하지 않던 문제 수정 (v1.12.0)
- v1.15.0 WX (AAR511 RKSI→LEBL 04DEC, ALTN LEMD): ETD 0300Z · ETA 1709Z. 출발 RKSI BECMG 0402/0404 강조, 도착 LEBL·교체 LEMD는 기본 문구 외 모두 완료(TEMPO·PROB 흐림). 그 외 LIRF·LIPZ
- v1.18.0 모두 접기/펼치기 (AAR204 가로 1180·세로 820): 경로·FIR 5그룹 모두 접기→카드 0장, 펼치기→6·9·13·3·13건, 탭별 독립, 검색(GPS) 중 비활성→해제 시 복귀, 공항 탭 동작, INIT 탭엔 버튼 없음, 콘솔 오류 없음
- v1.17.0 그룹 접기 (AAR204 경로·FIR 5그룹 6·9·13·3·13건): 접은 그룹 카드 0장, 머리 위치 변화 0px, 탭 왕복 후 유지, 접힌 RJJJ를 FIR 칩으로 이동하면 펼침, 검색(GPS) 중 전체 펼침 후 복귀, 공항 탭(RKSI 6 · KLAX 43 · KONT 22) 동작
- v1.16.1 FIR 칩 (AAR204 RKSI→KLAX 14NOV26, 원본 64쪽 PDF): 칩 5개 RKRR 1230Z · RJJJ 1309Z · KZAK 1549Z · KZOA 2109Z · KZLA 2148Z (패키지 `FIR:` 줄과 일치, EET RJJJ0039·KZAK0319·KZOA0839·KZLA0918과 일치). 경로·FIR 탭 44 = 6+9+13+3+13. 수정 전에는 RKRR·RJJJ 두 개뿐이었음
- v1.16.0 출발·도착·교체 칩 (AAR204): ETD RKSI 1230Z · ETA KLAX 2220Z · ALTN ETA KONT 2242Z(ALTN/KONT 00.22). AAR541 기본 ETA 1529Z → ALTN ETA EDFH 1548Z, 이륙 0610 입력 시 ETD 0610 · ETA 1914Z · ALTN ETA 1933Z
- v1.22.4 REFILE 좌표 결심점 (AAR222 RKSI→KORD/KJFK 14DEC26, 원본 PDF): 결심점 N46W090 = navlog 4690N, 통과 1056Z(ETD 2355Z + 11:01), 경고 없음. 대조 4건 일치 — N46W090→KJFK RQRD 0350 = 182+107+52+9, VFR 0243 = 182+52+9, RKSI→KORD RQRD 1886 = 1562+43+148+53+80, navlog R/F 0473 = PLANNED R/F. NAR 26.9(0243 + 26). RIF 이름 없이 좌표만으로도 4690N 매칭. AAR541 결과 변화 없음, AAR204(비REFILE) REFILE 탭 없음
- v1.22.7 대한항공 KE084 JFK→ICN 17DEC26 (101쪽, 77W HL8010, REFILE·EDTO): NOTAM 405건 전부 읽음(pdftotext 머리 목록과 일치), 패키지 FIR KZNY·KZBW·CZYZ·CZWG·CZEG·PAZA·RJJJ·RKRR, ERA 13, REFILE RJAA·RJBB. 탭 숫자 경로·FIR 85 · 출발·도착·교체 110(보안 SECY 1 포함 — v1.29.0부터 SECY는 SECURITY 탭으로 옮겨 109) · REFILE·ERA 191 · 제외 19. 원문에 쪽 번호·패키지 줄 섞임 0건. 헤드리스 Chrome 모든 탭 콘솔 오류 없음
- v1.11.0 이륙시간 입력 (AAR541): 기본 ETA 1529Z. 이륙 0610 입력 시 ETA 1914Z · RKRR 0610Z · ZSHA 0634Z…, FIR NOTAM 관련 8→6. 잘못된 값(2575)은 빨간 칸, 계산 미반영.

## 앞으로 할 것
- PERF(T.O PERF) 입력용 요약 화면

## 하지 않기로 한 것
- 부기장이 만든 FMS 셋업용 HTML 페이지는 가져오지 않는다. FMS 입력은 이 앱의 INIT 탭과 FUEL & LOAD 탭을 보고 한다 (사용자 결정, 2026-11-20).
- 지도에 실제 지형(음영기복·위성 등 온라인 타일이나 내장 지형 이미지)을 넣는 기능은 만들지 않는다. 지도는 지금의 벡터 배경(해안선·국경·호수)만 쓴다 (사용자 결정, 2026-12-29).
