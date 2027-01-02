import { initPa, findTod } from './pa.js';
import { syncClr } from './clr.js';
import './rs-polyfill.js';
import * as pdfjs from './pdf.min.mjs';
import { extractLines, prepare, evaluate, fmtZ, DEFAULTS, CORE_VERSION, cleanLines, PKG_START_RE } from './core.js';
import { compareRoutes } from './route.js';
import { renderRouteCheck } from './route-view.js';
import { parseFuel } from './fuel.js';
import { renderFuel, bindFuel } from './fuel-view.js';
import { parseInit } from './init.js';
import { findInitClimb, SEOUL_INIT_CLIMB_SRC } from './depclimb.js';
import { renderInit } from './init-view.js';
import { parseMel } from './mel.js';
import { renderMel } from './mel-view.js';
import { parseNotice } from './notice.js';
import { renderNotice, noticeCount } from './notice-view.js';
import { melStore, isManualFile, label as melLabel } from './meldb.js';
import { bpStore, isBpFile, bpCount } from './bp.js';
import { renderBp, bindBp } from './bp-view.js';
import { rulesStore, isRulesFile, syncRules, rulesErr, rulesPair, rulesCount } from './rules.js';
import { jeppStore, isJeppFile } from './jepp.js';
import { rulesUi, rulesBar, renderRules, bindRules } from './rules-view.js';
import { enrouteList } from './enroute.js';
import { parseWx } from './wx.js';
import { renderWx } from './wx-view.js';
import { atisAirports, fetchAtis, atisErr, mergeRows, atisBar, atisHtml, atisExtra } from './atis.js';
import { parseEdto } from './edto.js';
import { renderEdto } from './edto-view.js';
import { parseCont3, cont3Count, renderCont3 } from './cont3.js';
import { parseRefile } from './refile.js';
import { renderRefile } from './refile-view.js';
import { parseSr } from './sr.js';
import { renderSr } from './sr-view.js';
import { chartKind, maybeChart, analyzeCharts, posName, ASC_KO } from './charts.js';
import { grabChart, saveCharts, loadCharts } from './charts-load.js';
import { chartOver } from './charts-view.js';
import { parseBrief, CHECKLIST } from './brief.js';
import { renderBrief, bindBrief, parseOff } from './brief-view.js';
import { renderSecy, secyNotams, secyDepLevel } from './secy-view.js';
import { buildMap } from './map.js';
import { AIRNAMES, airName } from './airnames.js';
import { acftInfo, renderAcft } from './acft.js';
import { tabStore, isTabFile, renderTabs, bindTabs, tabLabel } from './fcomtab.js';
import { findGate, fetchGates, gateHtml, gateBarHtml, gateBarInfo, autoMsg, pickGate, gateField, apiGate } from './gate.js';
import { parseRegCheck, renderRegCheck } from './regcheck.js';
import { asrOfp } from './asr.js';
import { parseCoFreq, renderCoFreq } from './cofreq.js';
import { renderMap, bindMap } from './map-view.js';
import { airportList, surfaceOf, AP_SECTS } from './airmap.js';
import { renderAirMap, bindAirMap } from './airmap-view.js';
import { interpret, CAT_KO, esc, sectKo } from './interp.js';
import { decodeEN } from './decode.js';
import { literalKO } from './literal.js';
import { trStore } from './trfile.js';
import { initAddons } from './addons.js';
import { buildTodo, sortTodo } from './todo.js';
import { renderTodo } from './todo-view.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.entry.mjs', import.meta.url).href;
const APP_VERSION = '1.59.0';
const $ = s => document.querySelector(s);

/* ---------- 저장소 (실패해도 동작) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
let settings = { ...DEFAULTS, ...store.get('nf.settings', {}) };
let state = { decOpen: store.get('nf.decOpen', true), lines: null, prep: null, name: '', R: null, tab: 'rte', view: store.get('nf.view', 'both'), q: '', open: new Set(), grpClosed: new Set(), printAll: false };

/* ---------- 오프라인 / 서비스워커 ---------- */
// 상태 표시: '오프라인 사용 가능'은 이 페이지가 실제로 서비스워커 제어 아래에 있고 캐시에 index.html이 있을 때만 표시
// (브라우저·홈 화면 앱마다 캐시가 따로이므로, Safari·Chrome 각각 온라인에서 한 번 열어 이 표시를 확인해야 함)
let swState = '';
// 상태 옆에 지금 실행 중인 앱 버전도 표시 (홈 화면 앱이 새 버전을 받았는지 확인용)
// 온라인·오프라인 구분 없이 같은 문구 (사용자 결정): 오프라인 사용 가능 · v1.22.5
const swMsg = () => { $('#offline').textContent = [swState, `v${APP_VERSION}`].filter(Boolean).join(' · '); };
async function checkOffline() {
  if (!('serviceWorker' in navigator)) { swState = '이 브라우저는 오프라인 저장 미지원'; return swMsg(); }
  if (location.protocol !== 'https:') return;
  navigator.serviceWorker.register('./sw.js').catch(() => {}); // 오프라인에서는 업데이트 확인이 실패해도 무시
  try {
    const ok = !!navigator.serviceWorker.controller && !!(await caches.match('./index.html'));
    swState = ok ? '오프라인 사용 가능' : '오프라인 준비 중 — 온라인에서 한 번 새로고침';
  } catch { swState = '오프라인 저장 실패'; }
  swMsg();
  if (navigator.onLine) navigator.serviceWorker.controller?.postMessage('nf-addons'); // 빠진 도구 파일 채우기
}
checkOffline();
navigator.serviceWorker?.addEventListener('controllerchange', checkOffline);
// 저장 공간이 부족할 때 브라우저가 캐시를 지우지 않도록 요청 (지원하는 브라우저만)
try { navigator.storage?.persist?.(); } catch {}
const updOnline = () => swMsg();
addEventListener('online', updOnline); addEventListener('offline', updOnline); updOnline();
// 화면 모드: 자동(기기 설정) / 라이트 / 다크 / 야간(적색)
const THEME_BG = { light: '#f4f5f7', dark: '#0f1720', night: '#000000' };
function applyTheme(t) {
  const h = document.documentElement;
  h.classList.remove('light', 'dark', 'night');
  if (t !== 'auto') h.classList.add(t);
  const dark = t === 'dark' || t === 'night' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').content = t === 'auto' ? (dark ? THEME_BG.dark : THEME_BG.light) : THEME_BG[t];
}
let theme = store.get('nf.theme', store.get('nf.night', false) ? 'night' : 'auto');
applyTheme(theme);
$('#selTheme').value = theme;
$('#selTheme').onchange = e => { theme = e.target.value; store.set('nf.theme', theme); applyTheme(theme); addons.sync(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (theme === 'auto') applyTheme('auto'); });

/* ---------- 도구 ---------- */
// 도구에 넘기는 OFP 값. 이륙시각은 입력한 이륙시간이 우선, 없으면 ETD (사용자 결정). OFP에 없는 값은 null로 둔다(추측하지 않음)
function addonOfp() {
  if (!state.R) return null;
  const { ofp, ctx } = state.R, tko = validHHMM(state.tko || '');
  if (ctx.etd == null || ofp.etd == null && !tko || !(ofp.flightMin > 0)) return null;
  const depKR = /^RK/.test(ofp.dep || ''), destKR = /^RK/.test(ofp.dest || ''), f = state.bfF || {};
  // 현지시각 기준: 도착지. 한국 도착편은 KST와 겹치므로 BRIEF에 넣은 출발지 시차(없으면 null)
  const typed = v => (v == null || v === '' ? null : parseOff(v));
  const off = destKR ? (depKR ? 540 : typed(f.depOff)) : typed(f.destOff) ?? state.bf?.destOff ?? null;
  const to = fmtZ(ctx.etd, false).slice(0, 4);
  return { key: [tkoKey(ofp), to, ofp.flightMin].join('|'), flight: ofp.flight || '', route: `${ofp.dep || ''}→${ofp.dest || ''}`, to, tko, ft: ofp.flightMin, off, asr: addonAsr() };
}
// ASR 초안에 채울 값. 읽지 못해도 다른 도구는 그대로 쓴다
function addonAsr() {
  try {
    const { ofp, ctx } = state.R, fr = state.rg?.fpl?.find(x => x.reg);
    return asrOfp({ ofp, ctx, pax: state.fu?.pax, reg: state.mel?.reg || state.rg?.ofpReg || fr?.reg, type: state.bf?.acType, takeoff: validHHMM(state.tko || '') ? ctx.etd : null });
  } catch (e) { console.error('ASR 값 읽기 실패', e); return null; }
}
const addons = initAddons({ ofp: addonOfp, theme: () => theme, onRest: () => paintTodo(), onView: shown => { if (!shown) { syncStickyTop(); updFirBar(); } } });

/* ---------- 파일 열기 ---------- */
document.addEventListener('click', e => { if (e.target.closest?.('[data-openpdf]')) $('#file').click(); });
$('#btnOpen').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  const isData = f => /\.(json|html?)$/i.test(f.name), json = files.filter(isData), pdfs = files.filter(f => !isData(f));
  if (json.length) await importTranslations(json);
  if (pdfs.length) await loadFiles(pdfs);
};
const drop = $('#drop');
drop.addEventListener('dragover', e => { e.preventDefault(); });
drop.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].filter(x => /pdf$/i.test(x.name)); if (f.length) loadFiles(f); });

const last = store.get('nf.last', null);
if (last && last.lines) { const b = $('#btnLast'); b.hidden = false; b.textContent = `마지막 OFP 다시 열기 (${last.name})`; b.onclick = () => { state.lines = last.lines; state.chImgs = null; state.ch = { loading: true }; state.prep = null; state.tko = null; state.name = last.name; const L = state.lines; analyzeAndRender(); loadCharts(last.at).then(c => { if (state.lines === L) { state.ch = c || { none: 'old' }; render(); } }); }; }

async function loadFiles(files) {
  addons.hide(); // 도구 화면에서 PDF를 열면 OFP 화면으로 돌아와 읽기 진행을 보여준다
  const st = $('#status'), pg = $('#prog'), bar = pg.querySelector('i');
  $('#result').hidden = true; drop.hidden = false; pg.hidden = false; bar.style.width = '0';
  const t0 = performance.now();
  try {
    let all = []; const imgs = [];
    for (let k = 0; k < files.length; k++) {
      st.textContent = `${files[k].name} 읽는 중…`;
      const buf = new Uint8Array(await files[k].arrayBuffer());
      const lines = await extractLines(pdfjs, buf, (p, n) => { bar.style.width = `${Math.round(((k + p / n) / files.length) * 100)}%`; st.textContent = `${files[k].name} — ${p}/${n} 페이지`; }, async (doc, p, lines) => {
        const kind = chartKind(lines); if (!kind && !maybeChart(lines)) return; // 난류 지도·수직 단면도 쪽만 그림으로 읽는다
        try { const c = await grabChart(pdfjs, await doc.getPage(p), kind, p); if (c) imgs.push(c); } catch (e) { console.error('차트 읽기 실패', p, e); if (kind) imgs.err = `${p}쪽: ${e && e.message || e}`; }
      });
      all = all.concat(lines.map(l => ({ t: l.t, p: l.p, f: k })));
    }
    // OFP가 먼저, NOTAM 패키지가 뒤에 오도록 파일 순서 정리
    const hasPkg = k => all.some(l => l.f === k && PKG_START_RE.test(l.t));
    if (files.length > 1) { const order = files.map((_, k) => k).sort((a, b) => hasPkg(a) - hasPkg(b)); all = order.flatMap(k => all.filter(l => l.f === k)); }
    state.lines = all.map(({ t, p }) => ({ t, p })); state.prep = null; state.tko = null;
    state.name = files.map(f => f.name).join(' + '); state.chImgs = imgs; state.ch = null; const at = Date.now();
    if (!store.set('nf.last', { name: state.name, lines: state.lines, at })) console.warn('저장 공간 부족 — 마지막 OFP 저장 생략');
    state.readMs = Math.round(performance.now() - t0);
    analyzeAndRender();
    saveCharts(at, state.ch);
  } catch (err) {
    console.error(err); st.textContent = `PDF를 읽지 못했습니다: ${err.message || err}`;
  } finally { pg.hidden = true; }
}

/* ---------- 분석 ---------- */
// 이륙시간(UTC HHMM): 입력이 없으면 OFP 계획 ETD를 그대로 사용
// FUEL & LOAD에서 직접 바꾼 BLOCK. 같은 OFP에서만 유지하고, 계획 연료·무게가 바뀐 새 OFP(재발행)면 쓰지 않는다
const blkKey = (ofp, fu) => [tkoKey(ofp), fu.ramp?.f, fu.trip?.f, fu.w.zfw].join('|');
let blkMem = store.get('nf.block', {});
const getBlk = (ofp, fu) => fu && fu.ok && blkMem && blkMem.k === blkKey(ofp, fu) && Number.isFinite(blkMem.v) ? blkMem.v : null;
const setBlk = (ofp, fu, v) => { blkMem = v == null ? {} : { k: blkKey(ofp, fu), v }; store.set('nf.block', blkMem); };
const tkoKey = ofp => `${ofp.flight || ''}|${ofp.date ?? ''}`;
function validHHMM(v) { return /^\d{4}$/.test(v) && +v.slice(0, 2) < 24 && +v.slice(2) < 60; }
// 도착 안내방송·TOD 알림: 이륙시간 입력이 없으면 계획 ETD 기준. 이륙시간이 바뀌면 완료·수정값을 새로 시작한다
const pa = initPa(() => {
  const R = state.R; if (!R || R.ofp.date == null || R.ctx.etd == null || !(R.ofp.flightMin > 0) || !Number.isFinite(R.ctx.eta)) return null;
  const set = validHHMM(state.tko || ''); return { k: `${tkoKey(R.ofp)}|${set ? state.tko : ''}`, plan: !set, eta: R.ctx.eta, etd: R.ctx.etd, tod: findTod(R.ctx.pts) };
}, () => { // clearance 요청: 이륙시간을 넣기 전까지만. 기준은 OFP 계획 ETD
  const o = state.R && state.R.ofp; return !o || !o.dep || o.date == null || !Number.isFinite(o.etd) || validHHMM(state.tko || '') ? null : { k: tkoKey(o), icao: o.dep, etd: o.etd };
}, store);
const autoClr = () => { if (navigator.onLine !== false) syncClr(store).then(d => { if (d) pa.tick(); }); }; // 공항별 요청 시점 최신 자료
autoClr(); addEventListener('online', autoClr);
function parseEtd(ofp) {
  const v = (state.tko || '').trim();
  if (!validHHMM(v) || ofp.date == null) return undefined;
  let t = ofp.date + (+v.slice(0, 2)) * 3600000 + (+v.slice(2)) * 60000;
  if (ofp.etd != null) { if (t < ofp.etd - 12 * 3600000) t += 86400000; else if (t > ofp.etd + 12 * 3600000) t -= 86400000; } // 자정 전후: ETD에 가까운 날짜로 (0010Z 계획을 2355Z에 이륙한 경우 포함)
  return t;
}
// 한 부분의 오류가 화면 전체를 막지 않게 한다. 실패는 숨기지 않고 화면에 적는다
const FAIL_NOTE = '원본 OFP로 확인하세요.';
function readPart(name, fn) { try { return fn(); } catch (e) { console.error(`${name} 읽기 실패`, e); state.fails.push(name); return null; } }
function drawPart(name, fn, alt) {
  try { return fn(); } catch (e) {
    console.error(`${name} 표시 실패`, e);
    return alt !== undefined ? alt : `<div class="warn">${esc(name)} 내용을 표시하지 못했습니다. ${FAIL_NOTE} (${esc(e && e.message || e)})</div>`;
  }
}
const ftOpen = new Set(); // 펼쳐 둔 OEB·TAB
function bindPart(name, fn) { try { return fn(); } catch (e) { console.error(`${name} 조작 연결 실패`, e); } }
function analyzeAndRender() {
  const t0 = performance.now();
  if (!state.prep) { // PDF 파싱은 한 번만
    state.prep = prepare(state.lines);
    state.grpClosed = new Set(); // 새 OFP: 접어 둔 그룹 초기화
    state.tab = 'rte'; // 새 OFP를 열면 항로 대조 탭부터 (사용자 결정)
    state.fails = []; // 읽지 못한 항목 이름 (화면 맨 위에 안내)
    const T = cleanLines(state.lines).map(l => l.t);
    state.rc = readPart('항로 대조', () => compareRoutes(T, state.prep.ofp));
    state.fu = readPart('FUEL & LOAD', () => parseFuel(T, state.prep.ofp));
    state.it = readPart('INIT', () => parseInit(T, state.prep.ofp));
    state.mel = readPart('MEL/CDL', () => parseMel(T));
    state.nt = readPart('NOTICE', () => parseNotice(T, state.prep.ofp));
    state.wx = readPart('WX', () => parseWx(T, state.prep.ofp));
    state.ed = readPart('EDTO', () => parseEdto(T, state.prep.ofp));
    state.rf = readPart('REFILE 연료', () => parseRefile(T, state.prep.ofp));
    state.sr = readPart('SR', () => parseSr(T));
    state.rg = readPart('등록기호 대조', () => parseRegCheck(T, state.mel && state.mel.reg));
    state.cf = readPart('COMPANY RADIO', () => parseCoFreq(T, state.prep.ofp, state.prep.notams));
    { // 기체 차이: 등록부호는 OFP(머리표·DISPATCH RELEASE), 없으면 FPL 18항 REG/
      const rg = state.rg, fr = rg && rg.fpl.find(x => x.reg);
      state.ac = readPart('기체 차이', () => acftInfo((rg && rg.ofpReg) || (state.mel && state.mel.reg) || (fr && fr.reg), state.fu));
    }
    state.bf = readPart('BRIEF', () => parseBrief(T, state.prep.ofp));
    { const s = store.get('nf.brief', {}); state.bfF = s.k === tkoKey(state.prep.ofp) && s.v ? s.v : {}; } // 브리핑 입력값: 같은 OFP만 유지
    loadGate(state.prep.ofp);
    state.rfFob = '';
    state.td = null; // 할 일: 새 OFP는 3시간 보기부터
    state.rl = rulesUi(); // AIP/JEPP: 새 OFP는 출발 공항부터
    autoRules();
    state.am = null; state.map = null; state.mapR = null; state.mapM = null; // 새 OFP: 지도 보기 초기화
  }
  if (state.tko == null) { const s = store.get('nf.tko', {}); state.tko = s.k === tkoKey(state.prep.ofp) ? s.v : ''; }
  const etdOverride = parseEtd(state.prep.ofp);
  state.R = evaluate(state.prep, etdOverride != null ? { ...settings, etdOverride } : settings);
  if (state.chImgs) { // 차트 판독은 새 PDF를 열 때 한 번 (항로 좌표가 필요해 evaluate 뒤에)
    const im = state.chImgs, p0 = state.R.ctx.pts && state.R.ctx.pts[0]; state.chImgs = null;
    try {
      state.ch = im.length && state.sr ? analyzeCharts(im, state.sr.legs, p0 && p0.name === state.prep.ofp.dep ? p0 : null) : { none: im.err ? 'error' : 'page', msg: im.err };
      if (state.ch.asc) for (const f of [...state.ch.asc, ...state.ch.cross]) { const g = im.find(x => x.p === f.p); f.jpg = g.jpg; f.vw = g.vw; f.vh = g.vh; }
    } catch (e) { console.error(e); state.ch = { none: 'error', msg: String(e && e.message || e) }; }
  }
  state.ms = Math.round(performance.now() - t0);
  drop.hidden = true; $('#result').hidden = false;
  render();
  addons.sync(); // 새 OFP·이륙시간 입력을 도구에 알린다
}

/* ---------- 렌더링 ---------- */
const STATUS_KO = { relevant: '관련', review: '검토', excluded: '제외' };
const TABS = [
  ['route', '경로·FIR'], ['airport', '출발·도착·교체'], ['secy', 'SECURITY'], ['alt', 'REFILE·ERA'], ['excluded', '제외됨'], ['all', '전체'], ['apmap', '공항 지도'], ['brief', 'BRIEF'], ['rules', 'AIP/JEPP'], ['bp', 'BP'], ['rte', '항로 대조'], ['map', '지도'], ['todo', '할 일'], ['notice', 'NOTICE'], ['mel', 'MEL/CDL'], ['wx', 'WX'], ['init', 'INIT'], ['fuel', 'FUEL & LOAD'], ['cont3', '3%CONT'], ['edto', 'EDTO'], ['refile', 'REFILE 연료'], ['sr', 'SR'],
];
const NOTAM_TABS = ['route', 'airport', 'secy', 'alt', 'excluded', 'all', 'apmap'];
function tabOfRaw(n) {
  if (n.sect === 'FIR' || n.sect === 'ENR') return 'route';
  if (n.sect === 'SECY') return 'secy';
  if (n.sect === 'DEP' || n.sect === 'DEST' || n.sect === 'ALTN') return 'airport';
  return 'alt';
}
function tabOf(n) {
  if (n.sect === 'SECY') return 'secy';
  if (n.a.status === 'excluded') return 'excluded';
  if (n.sect === 'FIR' || n.sect === 'ENR') return 'route';
  if (n.sect === 'SECY') return 'secy'; // 보안 공지는 SECURITY 탭 (유효하지 않아도 이 탭에 둔다)
  if (n.sect === 'DEP' || n.sect === 'DEST' || n.sect === 'ALTN') return 'airport';
  return 'alt';
}


// 출발·도착·교체 공항 이름줄 (PA 책자 공항 공식명칭, 한국어 / 영어 순). 이름표에 없는 공항은 ICAO만 표시(추측하지 않음)
function airLine(lbl, icao) {
  if (!icao) return '';
  const n = airName(icao);
  const nm = n ? `${esc(n.ko)} / ${esc(n.en)}${n.book ? '' : ' <span class="chip nobook" title="PA 책자에 없는 공항 — 일반 지식으로 채운 이름이라 참고용입니다">책자 외</span>'}` : '<span class="note">이름표에 없는 공항</span>';
  return `<div class="apn"><span class="apl">${lbl}</span> <b class="apc">${esc(icao)}</b> <span class="apname">${nm}</span></div>`;
}

function render() {
  const { ofp, notams, ctx, sections } = state.R;
  const el = $('#result');
  const counts = { relevant: 0, review: 0, excluded: 0 };
  const inTab = n => state.tab === 'all' || state.tab === 'excluded' || tabOf(n) === state.tab || (n.a.status === 'excluded' && tabOfRaw(n) === state.tab);
  notams.filter(inTab).forEach(n => counts[n.a.status]++);
  const tabN = {}; for (const [k] of TABS) tabN[k] = k === 'all' ? notams.length : notams.filter(n => tabOf(n) === k).length;
  const rc = state.rc, rcBad = rc && rc.counts ? rc.counts.bad : null;
  tabN.rte = !rc || !rc.coStr || !rc.fplStr ? '?' : rcBad ? `✗${rcBad}` : rc.counts.chk ? `확인${rc.counts.chk}` : '✓';
  const fu = state.fu, fuOk = fu && fu.ok;
  tabN.fuel = !fuOk ? '?' : fu.warnings.length ? '확인' : getBlk(ofp, fu) != null ? '변경' : '✓';
  const it = state.it;
  tabN.init = !it || !it.ok ? '?' : it.warnings.length ? '확인' : '✓';
  const mel = state.mel;
  tabN.mel = !mel || !mel.ok ? '?' : mel.items.length;
  tabN.notice = drawPart('NOTICE', () => noticeCount(state.nt), '?');
  const wx = state.wx;
  tabN.wx = !wx || !wx.ok ? '?' : wx.warnings.length ? '확인' : '✓';
  const ed = state.ed, hasEd = !!(ed && ed.isEdto);
  tabN.edto = !hasEd ? '' : !ed.ok ? '?' : ed.checks.some(c => c.st === 'bad') ? '✗' : ed.warnings.length || ed.checks.some(c => c.st === 'chk') ? '확인' : ed.etps.length ? `ETP${ed.etps.length}` : '✓';
  const rf = state.rf, hasRf = !!(rf && rf.isRefile);
  tabN.refile = !hasRf ? '' : !rf.ok ? '?' : (rf.rfPlan ?? 0) < (rf.R.rqrd?.f ?? 0) ? '✗' : rf.warnings.length || rf.checks.some(c => c.st !== 'ok') ? '확인' : '✓';
  const c3 = drawPart('3% CONT', () => parseCont3(fu, ofp, sections, hasRf), null) || { on: true, err: true }; // 읽지 못하면 탭을 숨기지 않고 알린다
  tabN.cont3 = c3.err ? '?' : drawPart('3% CONT', () => cont3Count(c3), '?');
  tabN.map = notams.filter(n => (n.sect === 'FIR' || n.sect === 'ENR') && n.a.status !== 'excluded' && (n.a.shapes || []).length).length; // 지도에 그려지는(좌표가 읽힌) 관련·검토 NOTAM 수
  tabN.apmap = drawPart('공항 지도', () => new Set(notams.filter(n => AP_SECTS.includes(n.sect) && n.a.status !== 'excluded' && surfaceOf(n).items.length).map(n => n.key)).size, '?'); // 활주로·유도로·주기장 폐쇄·제한을 읽은 관련·검토 공항 NOTAM 수
  const sr = state.sr;
  tabN.sr = !sr || !sr.ok ? '?' : sr.segs.length ? `${sr.segs.length}구간·${sr.max}` : `최대${sr.max}`;
  { const ov = drawPart('SR 차트', () => chartOver(state.ch), null); if (ov && ov.segs.length) tabN.sr += ` 중첩${ov.segs.length}`; }
  tabN.brief = state.bf ? `${Object.values(state.bfF?.ck || {}).filter(Boolean).length}/${CHECKLIST.length}` : '?'; // 누락 체크 개수
  const rlPair = drawPart('AIP', () => rulesPair(rulesStore.data, ofp, ctx), []);
  tabN.rules = drawPart('AIP', () => rulesCount(rulesStore.data, rlPair, !!jeppStore.data), '?');
  tabN.todo = drawPart('할 일', todoCount, '?');
  tabN.bp = drawPart('BP', () => bpCount(bpStore.data, bpUi()), '?');
  const hasSecy = secyNotams(notams).length > 0, secyLv = hasSecy ? drawPart('SECURITY', () => secyDepLevel(notams, ofp), null) : null;
  tabN.secy = !hasSecy ? '' : secyLv ? `ALERT ${secyLv}` : secyNotams(notams).length;
  // 비행 종류 탭: EDTO 비행이면 EDTO, REFILE 비행이면 REFILE 연료 (해당 없으면 숨김)
  const tabs = TABS.filter(([k]) => (k !== 'edto' || hasEd) && (k !== 'refile' || hasRf) && (k !== 'secy' || hasSecy) && (k !== 'cont3' || c3.on));
  if ((state.tab === 'edto' && !hasEd) || (state.tab === 'refile' && !hasRf) || (state.tab === 'secy' && !hasSecy) || (state.tab === 'cont3' && !c3.on)) state.tab = 'route';
  const isFuel = state.tab === 'fuel', isInit = state.tab === 'init', isMel = state.tab === 'mel', isWx = state.tab === 'wx', isEd = state.tab === 'edto', isRf = state.tab === 'refile', isSr = state.tab === 'sr', isMap = state.tab === 'map', isBf = state.tab === 'brief', isBp = state.tab === 'bp', isAm = state.tab === 'apmap', isNt = state.tab === 'notice', isC3 = state.tab === 'cont3', isRl = state.tab === 'rules';
  const isRc = state.tab === 'rte' || isMap || isAm || isFuel || isInit || isMel || isWx || isEd || isRf || isSr || isBf || isBp || isNt || isC3 || isRl || state.tab === 'todo';

  const isTd = state.tab === 'todo';
  const apList = isAm ? drawPart('공항 지도', () => airportList(state.R), []) : [];
  if (isAm && !state.am) state.am = { icao: apList[0]?.icao, exc: false, sel: null, v: {} };
  if (isMap) { // 지도 탭: 모델은 판정이 바뀔 때(이륙시간 입력 등)만 다시 만들고, 확대·이동 상태는 탭을 오가도 유지
    if (!state.map) { const sv = store.get('nf.map', {}); state.map = { k: null, tx: 0, ty: 0, show: { rel: true, rev: true, exc: false, ...(sv.show || {}) }, layers: sv.layers || {}, sel: null }; }
    if (state.mapR !== state.R) { try { const ed0 = state.ed; state.mapM = buildMap(state.R, { edto: ed0 && ed0.isEdto ? [...new Set([...(ed0.list || []), ...(ed0.suit || []).map(x => x.icao), ...(ed0.ralt || [])])] : [] }); } catch (e) { console.error(e); state.mapM = null; } state.mapR = state.R; }
  }
  const fir = Object.entries(ctx.firWin).filter(([k]) => (ofp.eet || []).some(e => e.fir === k) || k === (ofp.pkgFirs || [])[0])
    .sort((a, b) => a[1][0][0] - b[1][0][0]);
  // FIR별 NOTAM 개수 (관련·검토 = 경로·FIR 탭에 보이는 건수, 제외는 제외됨 탭)
  const firCnt = {};
  for (const n of notams) {
    if (n.sect !== 'FIR' && n.sect !== 'ENR') continue;
    const c = firCnt[n.sectIcao] || (firCnt[n.sectIcao] = { rel: 0, rev: 0, exc: 0 });
    c[n.a.status === 'relevant' ? 'rel' : n.a.status === 'review' ? 'rev' : 'exc']++;
  }
  const firChip = ([k, w]) => {
    const c = firCnt[k] || { rel: 0, rev: 0, exc: 0 }, n = c.rel + c.rev;
    return `<button type="button" class="chip firchip${n ? '' : ' dim'}" data-fir="${esc(k)}" title="${esc(k)} · 관련 ${c.rel} · 검토 ${c.rev} · 제외 ${c.exc}"><b>${esc(k)}</b> <span class="ft">${w.map(x => fmtZ(x[0], false)).join('/')}</span><span class="fcn ${c.rel ? 'r' : c.rev ? 'v' : ''}">${n}</span></button>`;
  };
  const tkoSet = validHHMM(state.tko || '');
  const ic = drawPart('INITIAL 상승', () => findInitClimb(ofp), null);
  const plannedZ = ofp.etd != null ? fmtZ(ofp.etd, false).slice(0, 4) : '';
  let h = '';
  for (const w of ofp.warnings || []) h += `<div class="warn">${esc(w)}</div>`;
  if (state.fails.length) h += `<div class="warn">읽지 못한 항목: ${state.fails.map(esc).join(' · ')} — ${FAIL_NOTE}</div>`;
  if (!notams.length) h += `<div class="warn">NOTAM 패키지를 찾지 못했습니다. NOTAM이 들어 있는 PDF도 함께 선택하세요.</div>`;
  h += `<div class="panel">
    <div class="flt">
      <span class="big">${esc(ofp.flight || '—')} ${esc(ofp.dep || '')} → ${esc(ofp.dest || '')}</span>
      ${(ofp.flightType || []).map(t => `<span class="ftype">${esc(t)}</span>`).join('')}
      ${((state.mel && state.mel.reg) || (state.rg && state.rg.ofpReg)) ? `<span class="reg" title="항공기 등록부호 (OFP)">${esc((state.mel && state.mel.reg) || state.rg.ofpReg)}</span>` : ''}
      <button type="button" id="goRest" class="tool-go noprint">교대 휴식 계획</button>
    </div>
    ${state.rg ? drawPart('등록기호 대조', () => renderRegCheck(state.rg)) : ''}
    ${state.ac ? drawPart('기체 차이', () => renderAcft(state.ac)) : ''}
    ${state.ac ? drawPart('OEB·TAB', () => renderTabs(tabStore.data, state.ac.reg, renderAcft(state.ac, 'tab'))) : ''}
    <div class="apnames">${airLine('출발', ofp.dep)}${airLine('도착', ofp.dest)}${airLine('교체', ofp.altn)}</div>
    ${state.cf ? drawPart('COMPANY RADIO', () => renderCoFreq(state.cf, notams)) : ''}
    <div class="flt sub">
      <span class="kv">날짜 <b>${ofp.date != null ? fmtZ(ofp.date).slice(0, 5) + String(new Date(ofp.date).getUTCFullYear()).slice(2) : '—'}</b></span>
      <span class="kv">ETD <b>${ofp.etd != null ? fmtZ(ofp.etd, false) : '—'}</b></span>
      <span class="kv tkobox noprint-in">이륙 <input id="tko" class="tko${tkoSet ? ' set' : ''}" type="text" inputmode="numeric" maxlength="4" autocomplete="off"
        placeholder="${plannedZ}" value="${esc(state.tko || '')}" aria-label="이륙시간 UTC HHMM"><b>Z</b>${tkoSet ? ' <button id="tkoClr" class="mini" title="계획 ETD로 되돌리기">계획으로</button>' : ''}</span>
      <span class="kv">ETA <b>${fmtZ(ctx.eta, false)}</b>${tkoSet ? ' <span class="chip">이륙 기준</span>' : ''}</span>
      <span class="kv">비행시간 <b>${ofp.flightMin != null ? `${Math.floor(ofp.flightMin / 60)}:${String(ofp.flightMin % 60).padStart(2, '0')}` : '—'}</b></span>
      <span class="kv gbox" id="gateBar">${drawPart('게이트', gateBar, 'GATE 표시 실패')}</span>
    </div>
    <div class="flt sub">
      <span class="kv">ALTN <b>${esc(ofp.altn || '—')}</b></span>
      <span class="kv">CFP PLAN <b>${esc(ofp.cfpPlan || '—')}</b></span>
      ${drawPart('PA 알림', () => pa.bar(), 'PA 알림 표시 실패')}
      ${ic ? `<span class="kv" title="${esc(SEOUL_INIT_CLIMB_SRC)}">INITIAL 상승 <b>FL${ic.fl}</b> <span class="note">${esc(ic.fix)}</span></span>` : ''}
    </div>
    <div class="route">${esc(ofp.item15 || '')}</div>
    <div class="note" style="margin-top:6px">${esc(state.name)} ·${state.readMs ? ` PDF 읽기 ${(state.readMs / 1000).toFixed(1)}초 ·` : ''} 항법점 ${ofp.wpts.length}개 · 항로 ${ofp.airways.size}개 · NOTAM ${notams.length}건 · 판정 ${state.ms}ms · 판정 폭 ${settings.bufferNM}NM · 시간여유 −${settings.before}/+${settings.after}분</div>
  </div>`;
  // FIR 칩: 본문에는 전체를 줄바꿈으로 보여주고, 아래로 스크롤하면 같은 칩이 한 줄 바(상단 고정)로 따라온다. 누르면 해당 FIR NOTAM으로 이동
  // 출발·도착·교체 탭: FIR 칩 대신 ETD · ETA · 교체공항 ETA 칩을 헤더 아래에 고정(sticky)으로 보여준다 (교체공항 ETA = ETA + OFP ALTN 비행시간, 값이 없으면 —)
  if (state.tab === 'airport') {
    const am = state.wx && state.wx.altnMin != null ? state.wx.altnMin : null;
    const apChip = (lbl, ic, t, tip) => `<span class="chip apchip${t == null ? ' dim' : ''}" title="${esc(tip)}"><span class="apl">${lbl}</span> <b>${esc(ic || '—')}</b> <span class="apt">${t == null ? '—' : fmtZ(t, false)}</span></span>`;
    h += `<div class="apbar" id="apbar">
      ${apChip('ETD', ofp.dep, ctx.etd, tkoSet ? '이륙시간 입력 기준' : 'OFP 계획 ETD')}
      ${apChip('ETA', ofp.dest, ctx.eta, tkoSet ? '이륙시간 입력 기준' : 'OFP 계획 ETA')}
      ${apChip('ALTN ETA', ofp.altn, ofp.altn && am != null ? ctx.eta + am * 60000 : null, am != null ? `ETA + ALTN 비행시간 ${Math.floor(am / 60)}:${String(am % 60).padStart(2, '0')}` : 'OFP에 ALTN 비행시간 없음')}
    </div>`;
  } else if (fir.length) {
    const chips = fir.map(firChip).join('');
    h += `<div class="firs firs-full" id="firfull">${chips}</div><div class="firbar noprint" id="firbar" hidden><div class="firs">${chips}</div></div>`;
  }
  h += `<div class="toolbar">
    <div class="tabs" id="tabs">${[['OFP', null], ['NOTAM', NOTAM_TABS]].map(([g, keys]) => {
      const bs = tabs.filter(([k]) => keys ? keys.includes(k) : !NOTAM_TABS.includes(k));
      return `<div class="tabrow"><span class="tabgrp">${g}</span><div class="tabbtns${bs.length > 10 ? ' many' : ''}">${bs.map(([k, l]) => `<button data-t="${k}" class="${state.tab === k ? 'on' : ''}${k === 'rte' && rcBad ? ' rc-alert' : ''}"><span class="tl">${(l).replace('/', '/<wbr>')}</span><span class="n">${tabN[k] ?? ''}</span></button>`).join('')}</div></div>`;
    }).join('')}</div>
    ${isRc ? '' : `<div class="counts" title="현재 탭 기준">${state.tab === 'excluded' ? '' : `<span class="count c-rel">관련 ${counts.relevant}</span><span class="count c-rev">검토 ${counts.review}</span>`}<span class="count c-exc">제외 ${counts.excluded}</span></div>
    <span class="grow"></span>
    <input id="q" type="search" placeholder="검색 (ID·지점·단어)" value="${esc(state.q)}" style="width:190px">
    <div class="seg" id="view">${[['both', '해석+원문'], ['ko', '해석'], ['raw', '원문']].map(([k, l]) => `<button data-v="${k}" class="${state.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="seg" id="grpAll" title="그룹 머리(FIR·공항)를 모두 접거나 펼칩니다"><button type="button" data-a="close"${state.q.trim() ? ' disabled' : ''}>모두 접기</button><button type="button" data-a="open"${state.q.trim() ? ' disabled' : ''}>모두 펼치기</button></div>`}
  </div>`;
  h += drawPart((TABS.find(([k]) => k === state.tab) || [])[1] || state.tab, () => isTd ? `<div id="todo">${todoHtml()}</div>` : isC3 ? (c3.err ? `<div class="warn">3% Contingency Fuel 적용 여부를 읽지 못했습니다. ${FAIL_NOTE}</div>` : `<div id="cont3">${renderCont3(c3, { ofp, ctx, fu })}</div>`) : isNt ? `<div id="notice">${renderNotice(state.nt, { ofp, ctx, fu, blk: getBlk(ofp, fu), fpl: state.rg && state.rg.fpl })}</div>` : isRl ? `<div id="rules">${renderRules(rulesStore.data, rlPair, state.rl, rulesBar(rl), c => airName(c)?.ko || '', jeppStore.data, { l: drawPart('경유 FIR', () => enrouteList(rulesStore.data?.fir, ofp, ctx), []), etd: ctx.etd })}</div>` : isBp ? `<div id="bp">${renderBp(bpStore.data, bpUi())}</div>` : isBf ? (state.bf ? `<div id="brief">${renderBrief({ B: state.bf, ofp, ctx, fu, mel, wx, sr, gate: state.gate, gateSt: state.gateSt, gateReg: ofpReg() }, state.bfF, briefG(), store.get('nf.briefMode', 'edit'))}</div>` : '<div class="warn">브리핑 대본 데이터를 만들지 못했습니다.</div>') : isAm ? `<div id="airmap">${renderAirMap(apList, state.am)}</div>` : isMap ? (state.mapM ? `<div id="map">${renderMap(state.mapM, state.map)}</div>` : '<div class="warn">지도 데이터를 만들지 못했습니다.</div>') : isSr ? `<div id="sr">${renderSr(sr, ctx, state.ch)}</div>` : isRf ? `<div id="refile">${renderRefile(rf, ctx, notams, state.rfFob)}</div>` : isEd ? `<div id="edto">${renderEdto(ed, ctx, notams)}</div>` : isWx ? `<div id="wx">${renderWx(wx, ofp, ctx)}</div>` : isMel ? `<div id="mel">${renderMel(mel, melStore.data, (state.rg && state.rg.ofpReg) || (mel && mel.reg))}</div>` : isInit ? `<div id="init">${renderInit(it, ofp, findInitClimb(ofp))}</div>` : isFuel ? `<div id="fuel">${renderFuel(fu, ofp, ctx, getBlk(ofp, fu))}</div>` : isRc ? `<div id="rc">${renderRouteCheck(rc)}</div>` : state.tab === 'alt' ? `${eraPanel(state.R)}<div id="list">${renderList()}</div>` : state.tab === 'secy' ? `<div id="secy">${renderSecy(notams, ofp, state.bfF && state.bfF.alert)}</div><div class="grp">원문 · 해석<span class="ln"></span></div><div id="list">${renderList()}</div>` : `<div id="list">${renderList()}</div>`);
  h += `<p class="note noprint" style="margin-top:20px">규칙 기반 자동 분류·해석입니다. 공식 브리핑을 대신하지 않으며, '검토'·'제외' 항목도 최종 확인은 원문으로 하세요. · v${APP_VERSION}/${CORE_VERSION}</p>`;
  el.innerHTML = h;
  syncStickyTop(); updFirBar();
  const lst = el.querySelector('#list');
  const ga = el.querySelector('#grpAll');
  if (ga) ga.onclick = e => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) grpAll(b.dataset.a, b); };
  if (lst) { lst.onclick = grpToggle; lst.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('grp')) { e.preventDefault(); grpToggle(e); } }; }

  el.querySelector('#goRest').onclick = () => addons.show('rest');
  el.querySelector('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.tab = b.dataset.t; render(); };
  const ep = el.querySelector('#erapanel'); if (ep) ep.onclick = e => { const c = e.target.closest('.erachip'); if (c && !c.disabled) goGroup(c.dataset.tab, c.dataset.g); };
  for (const box of el.querySelectorAll('#firfull, #firbar')) box.onclick = e => { const c = e.target.closest('.firchip'); if (c) goFir(c.dataset.fir); };
  if (isRf) { // FOB 입력: 판정 줄만 다시 그림 (입력 포커스 유지)
    const inp = el.querySelector('#rfFob');
    if (inp) inp.oninput = () => { state.rfFob = inp.value; const tmp = document.createElement('div'); tmp.innerHTML = renderRefile(rf, ctx, notams, state.rfFob); el.querySelector('#rfVerdict').innerHTML = tmp.querySelector('#rfVerdict').innerHTML; };
  }
  // 이륙시간 입력은 모든 탭에서 동작 (SR·EDTO·REFILE 탭 ETO도 다시 계산)
  const tko = el.querySelector('#tko');
  if (tko) {
    const apply = v => { state.tko = v; store.set('nf.tko', { k: tkoKey(ofp), v }); analyzeAndRender(); };
    tko.oninput = () => { const v = tko.value.replace(/\D/g, '').slice(0, 4); tko.value = v; tko.classList.toggle('bad', v.length === 4 && !validHHMM(v));
      if ((v.length === 4 && validHHMM(v)) || (v === '' && state.tko)) apply(v); };
    tko.onkeydown = e => { if (e.key === 'Enter') tko.blur(); };
    const clr = el.querySelector('#tkoClr'); if (clr) clr.onclick = () => apply('');
  }
  bindPart('OEB·TAB', () => { bindTabs(el, ftOpen); const b = $('#ftImport'); if (b) b.onclick = () => $('#trFile').click(); });
  bindPart('PA 알림', () => { pa.bind(el, () => { const y = scrollY; render(); scrollTo(0, y); }); pa.tick(); });
  if (isFuel && fuOk) bindPart('FUEL & LOAD', () => bindFuel(el.querySelector('#fuel'), fu, v => { setBlk(ofp, fu, v); const y = scrollY; render(); scrollTo(0, y); }));
  if (isTd) bindPart('할 일', bindTodo);
  if (isWx) bindPart('ATIS', () => { paintAtis(); autoAtis(); });
  if (isRl) bindPart('AIP', () => bindRules(el.querySelector('#rules'), state.rl, rulesHooks));
  if (isBp) bindPart('BP', () => bindBp(el.querySelector('#bp'), bpStore.data, bpUi(), bpHooks));
  if (isBf && state.bf) bindPart('BRIEF', () => bindBrief(el.querySelector('#brief'), state.bfF, briefG(), briefHooks(ofp)));
  if (isAm && apList.length) bindAirMap(el.querySelector('#airmap'), state.R, state.am, airHooks()).catch(e => console.error('공항 지도 오류', e));
  if (isMap && state.mapM) bindMap(el.querySelector('#map'), state.mapM, state.map, mapHooks()).catch(e => console.error('지도 오류', e));
  for (const b of el.querySelectorAll('.mel-import, .bp-import')) b.onclick = () => $('#trFile').click();
  if (isRc) return;
  el.querySelector('#view').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.view = b.dataset.v; store.set('nf.view', state.view); render(); };
  const q = el.querySelector('#q');
  q.oninput = () => { state.q = q.value; refreshList(); for (const b of document.querySelectorAll('#grpAll button')) b.disabled = !!state.q.trim(); }; // 검색 중에는 모두 펼쳐 보이므로 접기 버튼도 끈다
  bindCards();
}

/* ---------- AIP 카드 (rules.js) ---------- */
// 앱을 열 때, OFP를 열 때, 다시 온라인이 됐을 때 새 카드가 있는지 본다(10분에 한 번). 받지 못해도 저장된 카드를 쓴다
const rl = { key: store.get('nf.rulesKey', ''), at: store.get('nf.rulesAt', null), st: '', err: '', next: 0, stop: false };
const paintRulesBar = () => { const b = document.querySelector('#rlBar'); if (b) b.innerHTML = rulesBar(rl); };
function redrawRules() { if (!state.R) return; const y = scrollY; render(); scrollTo(0, y); }
async function loadRules() {
  if (!rl.key || rl.st) return;
  const key = rl.key; rl.st = 'load'; rl.err = ''; paintRulesBar(); let got = false;
  try { got = await syncRules(key); rl.at = Date.now(); store.set('nf.rulesAt', rl.at); rl.next = rl.at + 10 * 60000; }
  catch (e) { rl.err = rulesErr(e); rl.stop = [401, 403, 404].includes(e?.status); rl.next = Date.now() + 60000; }
  rl.st = ''; if (key !== rl.key) return; // 받는 동안 키를 바꾸거나 지움
  if (got) redrawRules(); else paintRulesBar(); rulesInfo();
}
function autoRules() { if (rl.key && !rl.stop && Date.now() >= rl.next && navigator.onLine !== false) loadRules(); }
addEventListener('online', autoRules);
const rulesHooks = { rerender: redrawRules, sync: () => loadRules(), settings: () => { openSettings(); $('#sRulesKey').focus(); }, file: () => $('#trFile').click(), img: p => jeppStore.img(p) };
function rulesInfo() { const d = rulesStore.data; $('#rulesInfo').textContent = `${rl.key ? `저장된 키: 끝자리 ${rl.key.slice(-4)}` : '저장된 키 없음'} · ${d ? `카드 ${Object.keys(d.airports).length}개 공항` : '받은 카드 없음'}${rl.err ? ` · ${rl.err}` : ''}`; const j = jeppStore.data; $('#jeppInfo').textContent = j ? `Jeppesen ${Object.keys(j.states).length}개 나라 · ${j.made} 자료` : '불러온 Jeppesen 자료 없음'; }
Promise.all([rulesStore.load(), jeppStore.load()]).then(([d, j]) => { rulesInfo(); if (d || j) redrawRules(); autoRules(); });
$('#sSaveRules').onclick = () => {
  const v = $('#sRulesKey').value.trim(); if (!v) { alert('GitHub 키를 붙여넣은 뒤 저장해 주세요.'); return; }
  rl.key = v; rl.stop = false; rl.err = ''; rl.next = 0; $('#sRulesKey').value = '';
  if (!store.set('nf.rulesKey', v)) alert('이 기기에 키를 저장하지 못했습니다. 앱을 닫으면 다시 넣어야 합니다.');
  rulesInfo(); loadRules();
};
$('#sImportRules').onclick = $('#sImportJepp').onclick = () => $('#trFile').click();
$('#sClearJepp').onclick = async () => {
  if (!jeppStore.data || !confirm('이 기기에 저장된 Jeppesen 자료를 지울까요?')) return;
  try { await jeppStore.clear(); } catch (e) { alert(`지우지 못했습니다: ${e.message || e}`); }
  rulesInfo(); redrawRules();
};
$('#sClearRules').onclick = async () => {
  if (!rl.key && !rulesStore.data || !confirm('이 기기에 저장된 AIP · 경유 FIR 카드와 키를 지울까요?')) return;
  Object.assign(rl, { key: '', at: null, err: '' }); store.set('nf.rulesKey', ''); store.set('nf.rulesAt', null);
  try { await rulesStore.clear(); } catch (e) { alert(`지우지 못했습니다: ${e.message || e}`); }
  rulesInfo(); redrawRules();
};

/* ---------- 할 일 탭 (todo.js) ---------- */
// 완료 표시와 휴식 계획 사용 여부는 같은 OFP(편명·날짜)에서만 유지하고, 숨긴 종류(nf.todoHide)는 모든 비행 공통
function todoUi() {
  const k = tkoKey(state.R.ofp);
  if (!state.td) { const s = store.get('nf.todo', {}) || {}, same = s.k === k; state.td = { all: false, past: false, done: same && s.done || {}, rest: !!(same && s.rest), hide: [].concat(store.get('nf.todoHide', []) || []) }; if (state.td.rest) addons.loadRest(); }
  return state.td;
}
const saveTodo = () => store.set('nf.todo', { k: tkoKey(state.R.ofp), done: state.td.done, rest: state.td.rest });
function todoData() {
  const { ofp, ctx } = state.R, ui = todoUi(), h = liveHooks(), rows = ui.rest ? addons.restRows() : null, part = (n, fn) => drawPart(n, fn, null);
  const o = part('SR 차트', () => chartOver(state.ch)), s = state.ch?.track?.s;
  const over = o && s ? { s, segs: o.segs.map(g => ({ i0: g.i0, i1: g.i1, n: g.n, sr: g.sr, asc: g.asc, ascKo: ASC_KO[g.asc] || '', vws: g.vws, name: `${posName(state.ch.track, g.i0)} → ${posName(state.ch.track, g.i1)}` })) } : null;
  const T = buildTodo({ ofp, ctx, takeoff: h.takeoff, ato: h.state.ato, firs: part('경유 FIR', () => enrouteList(rulesStore.data?.fir, ofp, ctx)), steps: state.it?.steps, sr: state.sr, over,
    secs: (state.nt?.items || []).filter(x => x.kind === 'sec'), edto: state.ed?.isEdto ? state.ed.points : [], refile: state.rf?.isRefile ? state.rf.pointMain?.name || state.rf.point : null, rest: rows, pa: part('PA 알림', () => pa.peek()) });
  return { T, ui, m: { etd: ctx.etd, tko: h.takeoff != null, fir: !!rulesStore.data?.fir, rest: !ui.rest ? '' : rows == null ? 'load' : rows.length ? 'on' : 'none' } };
}
const todoHtml = () => { const { T, ui, m } = todoData(); return renderTodo(T, Date.now(), m, ui); };
const todoCount = () => { const { T, ui, m } = todoData(), n = sortTodo(T.items, Date.now(), m.etd, T.eta, ui).next; return n ? `${fmtZ(n.t, false)}` : ''; };
let todoLast = '';
function paintTodo() { // 바뀐 것이 있을 때만 다시 그린다
  const el = document.querySelector('#todo'); if (!el || !state.R || state.tab !== 'todo') return;
  const h = drawPart('할 일', todoHtml); if (h !== todoLast) { el.innerHTML = h; todoLast = h; }
  const n = document.querySelector('#tabs button[data-t="todo"] .n'); if (n) n.textContent = drawPart('할 일', todoCount, '?');
}
function bindTodo() {
  const el = document.querySelector('#todo'); todoLast = '';
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const ui = todoUi(), d = b.dataset;
    if (d.tdid) { if (ui.done[d.tdid]) delete ui.done[d.tdid]; else ui.done[d.tdid] = 1; saveTodo(); }
    else if (d.tdk) { ui.hide = ui.hide.includes(d.tdk) ? ui.hide.filter(x => x !== d.tdk) : [...ui.hide, d.tdk]; store.set('nf.todoHide', ui.hide); }
    else if (d.td === 'all' || d.td === 'past') ui[d.td] = !ui[d.td];
    else if (d.td === 'rest') { ui.rest = !ui.rest; saveTodo(); if (ui.rest) addons.loadRest(); }
    else if (d.td === 'planner') return addons.show('rest');
    else if (d.td === 'map') { if (state.live) state.live.open = true; state.tab = 'map'; render(); document.querySelector('#mpLive')?.scrollIntoView({ block: 'center' }); return; }
    paintTodo();
  };
}
setInterval(() => { if (document.visibilityState !== 'hidden') paintTodo(); }, 10000);
document.addEventListener('visibilitychange', paintTodo); addEventListener('pageshow', paintTodo);

/* ---------- WX 탭 ATIS (atis.js) ---------- */
const atis = { key: store.get('nf.atisKey', ''), st: '', err: '', stop: false, next: 0, asked: '', ...store.get('nf.atis', { rows: [] }) }; // at: 마지막으로 받은 시각
function paintAtis() {
  const bar = document.querySelector('#atisBar'); if (!bar || !state.prep) return;
  const ofp = state.prep.ofp, now = Date.now();
  bar.innerHTML = atisBar(atis, now);
  for (const d of document.querySelectorAll('#wx [data-atis-ap]')) d.innerHTML = atisHtml(atis, d.dataset.atisAp, d.dataset.role, now);
  const box = document.querySelector('#atisExtra'), x = atisExtra(atis, atisAirports(ofp, state.wx), [ofp.dep, ofp.dest, ofp.altn], now);
  box.hidden = !x.n; box.querySelector('summary').textContent = `그 외 공항 ATIS (${x.n}) — REFILE·ERA 등`; box.querySelector('div').innerHTML = x.html;
}
async function loadAtis() {
  const ofp = state.prep?.ofp, key = atis.key, list = ofp ? atisAirports(ofp, state.wx) : [];
  if (!key || !list.length || atis.st) return;
  atis.st = 'load'; atis.asked = list.join(); paintAtis();
  try {
    const rows = await fetchAtis(key, list), now = Date.now();
    atis.rows = mergeRows(atis.rows, rows, list, now); atis.at = now; atis.err = ''; atis.next = now + 5 * 60000;
    if (atis.key) store.set('nf.atis', { rows: atis.rows, at: now });
  } catch (e) { atis.err = atisErr(e); atis.stop = e.status === 401 || e.status === 403; atis.next = Date.now() + (e.status === 429 ? 10 : 1) * 60000; }
  atis.st = ''; paintAtis();
  autoAtis(); // 받는 사이 다른 OFP를 열었으면 그 공항으로 다시 받는다
}
// WX 탭을 보고 있을 때만 받는다: 탭을 열 때, 그 뒤 5분마다
function autoAtis() {
  if (state.tab !== 'wx' || !document.querySelector('#atisBar') || document.visibilityState === 'hidden' || !atis.key || atis.stop) return;
  if (atis.asked !== atisAirports(state.prep.ofp, state.wx).join() || Date.now() >= atis.next) loadAtis();
}
setInterval(() => { if (state.tab === 'wx') { paintAtis(); autoAtis(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (state.tab === 'wx') { paintAtis(); autoAtis(); } });
document.addEventListener('click', e => { const a = e.target.dataset?.atis; if (a === 'get') loadAtis(); else if (a === 'set') { openSettings(); $('#sAtisKey').focus(); } });
function atisInfo() { $('#atisInfo').textContent = atis.key ? `저장된 키: 끝자리 ${atis.key.slice(-4)}` : '저장된 키 없음'; $('#sAtisKey').value = ''; }
$('#sSaveAtis').onclick = () => {
  const v = $('#sAtisKey').value.trim(); if (!v) return;
  if (!/^[\x21-\x7e]+$/.test(v)) { alert('API 키에 쓸 수 없는 글자가 있습니다. 다시 복사해 주세요.'); return; }
  atis.key = v; atis.stop = false; atis.err = ''; atis.next = 0;
  if (!store.set('nf.atisKey', v)) alert('이 기기에 키를 저장하지 못했습니다. 앱을 닫으면 다시 넣어야 합니다.');
  atisInfo(); paintAtis(); autoAtis();
};
$('#sClearAtis').onclick = () => {
  if (!atis.key && !atis.rows.length || !confirm('이 기기에 저장된 ATIS 키와 받은 ATIS를 지울까요?')) return;
  Object.assign(atis, { key: '', rows: [], at: null, err: '' }); store.set('nf.atisKey', ''); store.set('nf.atis', { rows: [] }); atisInfo(); paintAtis();
};

/* ---------- BRIEF 탭 연결 ---------- */
// 회사 표준 문구·기장 이름 등은 모든 비행 공통(nf.briefG), 그 비행 입력값은 OFP별(nf.brief, 새 OFP를 열면 초기화)
let _briefG = null;
function briefG() { return _briefG ||= store.get('nf.briefG', {}); }
function briefHooks(ofp) {
  const keepY = () => { const y = scrollY; render(); scrollTo(0, y); };
  return {
    saveF: () => { store.set('nf.brief', { k: tkoKey(ofp), v: state.bfF }); const n = document.querySelector('#tabs button[data-t="brief"] .n'); if (n) n.textContent = `${Object.values(state.bfF.ck || {}).filter(Boolean).length}/${CHECKLIST.length}`; },
    saveG: () => store.set('nf.briefG', briefG()),
    rerender: keepY,
    gate: () => loadGate(ofp), gateTyped, gateDone: () => setTimeout(paintGate),
    setMode: m => { store.set('nf.briefMode', m); keepY(); },
    clearF: () => { if (!confirm('이 비행에 입력한 값(이름·게이트·Alert Level·체크 등)을 지울까요? 회사 표준 문구는 남습니다.')) return; state.bfF = {}; store.set('nf.brief', { k: tkoKey(ofp), v: {} }); keepY(); },
  };
}

// 인천 게이트·주기장: 저장해 둔 값을 먼저 보이고, 온라인이면 새로 받는다. 받지 못해도 다른 기능에는 영향 없음
// auto('불러오기'): 자료에 값이 있으면 입력값을 지우고 자료 값을 쓴다. 없으면 입력값을 지키고 이유를 알린다
function loadGate(ofp, auto = false) {
  const k = tkoKey(ofp), blank = findGate(null, ofp);
  state.gate = null; state.gateSt = ''; state.gateMsg = '';
  const done = ok => {
    if (!auto) return;
    const f = gateField(state.gate);
    if (apiGate(state.gate) && state.bfF[f]) { delete state.bfF[f]; delete state.bfF[f + 'Api']; store.set('nf.brief', { k, v: state.bfF }); }
    state.gateMsg = autoMsg(state.gate, state.bfF, ok);
  };
  if (!blank) return; // 인천 출발·도착편이 아님
  const s = store.get('nf.gate', {});
  state.gate = s.k === k && s.v ? s.v : blank;
  state.gateSt = 'load'; paintGate();
  const cur = () => state.prep && state.prep.ofp === ofp; // 받는 사이 다른 OFP를 열었으면 버림
  fetchGates().then(d => {
    if (!cur()) return;
    const g = findGate(d, ofp);
    if (g.row || !state.gate.row) { state.gate = g; store.set('nf.gate', { k, v: g }); } // 자료에서 빠진 지난 편은 마지막 값을 유지
    state.gateSt = ''; done(true);
  }).catch(() => { if (cur()) { state.gateSt = 'fail'; done(false); } }).finally(() => { if (cur()) paintGate(); });
}
const ofpReg = () => state.rg?.ofpReg || state.mel?.reg || null;
const gateBar = () => gateBarHtml(state.gate, state.bfF, state.gateSt, state.gateMsg);
function paintGate() { // 입력 중인 칸이 사라지지 않게 게이트 부분만 바꾼다
  const info = document.querySelector('#gateBarInfo'), inp = document.querySelector('#gateIn'), pk = pickGate(state.gate, state.bfF);
  if (info) info.innerHTML = gateBarInfo(state.gate, state.bfF, state.gateSt, state.gateMsg);
  if (inp) { inp.classList.toggle('set', pk.man); if (inp !== document.activeElement) inp.value = pk.val; }
  const box = document.querySelector('#gateInfo'); if (!box) return;
  if (store.get('nf.briefMode', 'edit') === 'read' && document.activeElement !== inp) { const y = scrollY; render(); scrollTo(0, y); return; }
  box.innerHTML = gateHtml(state.gate, state.bfF, ofpReg(), state.gateSt);
  const p = pickGate(state.gate, state.bfF);
  for (const i of document.querySelectorAll(`#brief input[data-k="f.${gateField(state.gate)}"]`)) if (i !== document.activeElement) { i.value = p.val; i.classList.toggle('bf-o', !!p.val && !p.man); }
}
// 직접 입력: 그때의 자료값을 함께 적어 두어, 나중에 자료가 바뀌면 자료가 우선하게 한다
function gateTyped(k) {
  state.gateMsg = '';
  if (k === gateField(state.gate)) state.bfF[k + 'Api'] = apiGate(state.gate);
  store.set('nf.brief', { k: tkoKey(state.prep.ofp), v: state.bfF });
  paintGate();
}
// 정보줄 게이트 칸: BRIEF 탭의 입력칸과 같은 값을 쓴다
document.addEventListener('click', e => {
  if (e.target.id === 'gateMap') goGate();
  else if (e.target.id === 'gateAuto') loadGate(state.prep.ofp, true);
});
document.addEventListener('input', e => {
  if (e.target.id !== 'gateIn') return;
  const k = gateField(state.gate); state.bfF[k] = e.target.value; gateTyped(k);
});
document.addEventListener('change', e => { if (e.target.id === 'gateIn') setTimeout(paintGate); });
document.addEventListener('keydown', e => { if (e.target.id === 'gateIn' && e.key === 'Enter') e.target.blur(); });
function goGate() {
  state.tab = 'brief'; render();
  document.querySelector('#gateInfo')?.closest('tr')?.scrollIntoView({ block: 'center' });
}

/* ---------- BP(Best Practice) 탭 연결 ---------- */
// 보기·답 가리기·셀프 체크는 모든 비행 공통(nf.bp). 내용은 bpStore(IndexedDB)
let _bpUi = null;
function bpUi() { return _bpUi ||= store.get('nf.bp', {}); }
const bpHooks = {
  save: () => store.set('nf.bp', bpUi()),
  rerender: () => { const y = scrollY; render(); scrollTo(0, y); },
  count: t => { const n = document.querySelector('#tabs button[data-t="bp"] .n'); if (n) n.textContent = t; },
};

/* ---------- 지도 탭 연결 ---------- */
// 항공기 위치 상태: 같은 OFP(편명·날짜·항로·비행시간)에서만 유지한다. GPS 좌표는 저장하지 않는다
const liveKey = R => [tkoKey(R.ofp), R.ofp.dep, R.ofp.dest, R.ofp.flightMin, R.ctx.pts.length, R.ctx.pts.map(p => p.name).join(' ')].join('|');
function liveHooks() {
  const { ofp, ctx } = state.R, k = liveKey(state.R), set = validHHMM(state.tko || '');
  if (!state.live || state.live.k !== k) { const s = store.get('nf.live', {}) || {}, same = s.k === k; state.live = { k, ato: same && s.ato && Number.isFinite(s.ato.t) ? s.ato : null, gps: !!(same && s.gps), tkoAt: same ? s.tkoAt ?? null : null, fix: null, open: false }; }
  const lv = state.live, save = () => store.set('nf.live', { k, ato: lv.ato, gps: lv.gps, tkoAt: lv.tkoAt });
  // '지금 이륙'은 초까지 기억한다. 이륙 칸의 분과 다르면(직접 고쳤으면) 칸의 값을 쓴다
  const exact = set && lv.tkoAt != null && Math.floor(lv.tkoAt / 60000) === Math.floor(ctx.etd / 60000);
  return { state: lv, save, plan: ofp.etd ?? ctx.etd, tkoText: set ? state.tko : '', takeoff: set && ofp.date != null ? (exact ? lv.tkoAt : ctx.etd) : null,
    setTko: (v, at) => { lv.tkoAt = at; save(); state.tko = v; store.set('nf.tko', { k: tkoKey(ofp), v }); const y = scrollY; analyzeAndRender(); scrollTo(0, y); } };
}
function mapHooks() {
  return {
    save: ms => store.set('nf.map', { show: ms.show, layers: ms.layers }), // 칩(상태·레이어)만 저장. 확대·이동은 저장하지 않음
    detail: mapDetail,
    openList: key => { const n = state.R.notams.find(x => x.key === key); if (!n) return; state.q = n.id; state.tab = 'all'; render(); document.querySelector('#list')?.scrollIntoView({ block: 'start' }); },
    openAirport: tab => { state.tab = tab || 'airport'; render(); },
    setView: v => { state.view = v; store.set('nf.view', v); },
    live: drawPart('항공기 위치', liveHooks, null),
  };
}
function airHooks() {
  return {
    rerender: () => { const y = scrollY; render(); scrollTo(0, y); },
    setView: v => { state.view = v; store.set('nf.view', v); },
    when: ic => { const n = state.R.notams.find(x => x.sectIcao === ic && AP_SECTS.includes(x.sect) && x.a.when); return n ? `${n.a.when.label} (${fmtZ(n.a.when.ws, false)}–${fmtZ(n.a.when.we, false)})` : '이 비행'; },
    detail: key => { const n = state.R.notams.find(x => x.key === key); if (!n) return '';
      return `<div class="mp-dh"><span class="pill p-${n.a.status}">${STATUS_KO[n.a.status]}</span> <b>${esc(n.loc)} ${esc(n.id)}</b> <span class="note">${esc(CAT_KO[n.cat] || n.cat)}</span></div>
      <div class="mp-vw">${[['ko', '해석'], ['raw', '원문'], ['both', '둘 다']].map(([v, t]) => `<button type="button" data-v="${v}" class="${state.view === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <article class="card ${n.a.status} mp-card">${cardBody(n, state.view)}</article>`; },
  };
}
function mapDetail(id) {
  const s = state.mapM && state.mapM.shapes.find(x => x.id === id); if (!s) return '';
  const n = state.R.notams.find(x => x.key === s.key); if (!n) return '';
  if (n._Ir !== state.R) { n._I = interpret(n, state.R.ctx); n._Ir = state.R; }
  const I = n._I, a = n.a;
  const nameBased = s.type === 'named' ? `좌표 없음 — 본문의 이름으로 표시: ${s.names.join(', ')}${s.unresolved.length ? ` · 지도에 못 그린 이름(navlog에 없음): ${s.unresolved.join(', ')}` : ''}` : '';
  const near = nameBased || s.minNM == null ? nameBased : `경로 최근접 ${s.minNM === 0 ? '구역 통과' : s.minNM + 'NM'}${s.nearName ? ` (${s.nearName} 부근)` : ''}${s.eto != null ? ` · 그 지점 ETO ${fmtZ(s.eto, false)}` : ''}`;
  const sameFir = state.R.notams.filter(x => x.id === n.id && x.key !== n.key && (x.sect === 'FIR' || x.sect === 'ENR')).map(x => x.loc);
  const meta = I.meta.filter(([k]) => ['유효기간', '고도', '본 비행'].includes(k));
  const why = [...a.reasons.map(r => `<span class="chip">${esc(r)}</span>`), ...a.excl.map(r => `<span class="chip x">${esc(r)}</span>`), ...a.notes.map(r => `<span class="chip nt">${esc(r)}</span>`)].join('');
  return `<div class="mp-dh"><span class="pill p-${a.status}">${STATUS_KO[a.status]}</span> <b>${esc(n.loc)} ${esc(n.id)}</b> <span class="note">${esc(CAT_KO[n.cat] || n.cat)}</span></div>
    ${near ? `<div class="note">${esc(near)}</div>` : ''}
    ${sameFir ? `<div class="note">같은 NOTAM(${esc(n.id)})이 ${esc([n.loc, ...sameFir].join('·'))} FIR에 함께 있어 지도에는 겹쳐 그려집니다. 해석·원문은 같습니다.</div>` : ''}
    <ul class="mp-sum">${I.summary.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <dl class="meta">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="why">${why}</div>
    <div class="mp-vw">${[['ko', '해석'], ['raw', '원문'], ['both', '둘 다']].map(([v, t]) => `<button type="button" data-v="${v}" class="${state.view === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <article class="card ${a.status} mp-card">${cardBody(n, state.view)}</article>
    <button type="button" class="mp-open" data-k="${esc(n.key)}">목록에서 보기 (전체 탭)</button>`;
}

function refreshList() { $('#list').innerHTML = renderList(); bindCards(); }
// 그룹 머리 접기/펼치기 — 누른 머리가 화면에서 움직이지 않도록 스크롤을 보정한다
function grpToggle(e) {
  const g = e.target.closest('.grp[data-g]'); if (!g || g.classList.contains('dis')) return;
  const k = g.dataset.g, top = g.getBoundingClientRect().top;
  if (state.grpClosed.has(k)) state.grpClosed.delete(k); else state.grpClosed.add(k);
  refreshList();
  const g2 = [...document.querySelectorAll('#list .grp[data-g]')].find(x => x.dataset.g === k);
  if (g2) { scrollBy(0, g2.getBoundingClientRect().top - top); if (e.type === 'keydown') g2.focus({ preventScroll: true }); } // 키보드로 눌렀으면 포커스 유지
}
// 모두 접기 / 모두 펼치기 — 지금 목록에 있는 그룹 전부. 누른 버튼이 화면에서 움직이지 않도록 스크롤을 보정한다
function grpAll(act, btn) {
  const top = btn.getBoundingClientRect().top;
  for (const g of document.querySelectorAll('#list .grp[data-g]')) { if (act === 'close') state.grpClosed.add(g.dataset.g); else state.grpClosed.delete(g.dataset.g); }
  refreshList();
  scrollBy(0, btn.getBoundingClientRect().top - top);
}
addEventListener('beforeprint', () => { if (state.grpClosed.size && document.getElementById('list')) { state.printAll = true; refreshList(); } });
addEventListener('afterprint', () => { if (state.printAll) { state.printAll = false; if (document.getElementById('list')) refreshList(); } });

/* ---------- FIR 칩 이동 · 상단 고정 · 맨 위로 ---------- */
// 고정 칩 바가 헤더 바로 아래에 붙도록 헤더 높이를 CSS 변수로 전달
function syncStickyTop() {
  const hd = document.querySelector('header');
  if (hd) document.documentElement.style.setProperty('--hdrH', hd.offsetHeight + 'px');
}
// 본문의 FIR 칩이 헤더 위로 스크롤돼 사라지면 한 줄 고정 바를 보여준다
function updFirBar() {
  const full = document.getElementById('firfull'), bar = document.getElementById('firbar');
  if (!bar) return;
  const hd = document.querySelector('header');
  bar.hidden = !(full && full.getBoundingClientRect().bottom <= (hd ? hd.offsetHeight : 0));
  if (!bar.hidden && pendingFir) { centerFirChip(pendingFir); pendingFir = null; }
}
let pendingFir = null; // 바가 아직 숨겨져 있을 때 눌렀으면, 나타나는 순간 해당 칩을 가운데로
function centerFirChip(k) { // 한 줄 바는 가로 스크롤이므로 누른 칩이 가운데 오도록 맞춘다
  const bar = document.getElementById('firbar'); if (!bar || bar.hidden) return false;
  const strip = bar.querySelector('.firs'), c = [...strip.children].find(x => x.dataset.fir === k); if (!c) return false;
  const r = c.getBoundingClientRect(), s = strip.getBoundingClientRect();
  strip.scrollLeft += (r.left + r.width / 2) - (s.left + s.width / 2);
  return true;
}
function firBarHeight() { // 숨겨져 있어도 높이를 잰다
  const b = document.getElementById('firbar'); if (!b) return 0;
  const was = b.hidden; b.hidden = false; const h = b.offsetHeight; b.hidden = was; return h;
}
// REFILE·ERA 탭: 패키지 머리의 REFILE / n% ERA / ERA 목록을 한 번에 보여주는 칩 (OFP 순서). 누르면 그 공항 그룹으로 이동
function eraPanel(R) {
  const { ofp, notams, sections } = R;
  const lists = [['REFILE', 'REFILE', '', ofp.refile || []], ['ERA', `${ofp.era3Pct || ''} ERA`.trim(), ofp.era3Pct || '', ofp.era3 || []], ['ERA', 'ERA', '', ofp.era || []]];
  // 목록 줄이 없는 양식이면 섹션 머리 순서로
  if (!lists.some(l => l[3].length)) for (const s of sections) if (s.type === 'REFILE' || s.type === 'ERA') {
    const l = lists.find(x => x[0] === s.type && x[2] === (s.pct || '')); if (l && !l[3].includes(s.icao)) l[3].push(s.icao);
  }
  const rows = lists.filter(l => l[3].length);
  if (!rows.length) return '';
  const cnt = arr => ({ rel: arr.filter(n => n.a.status === 'relevant').length, rev: arr.filter(n => n.a.status === 'review').length, exc: arr.filter(n => n.a.status === 'excluded').length });
  const chip = (type, lbl, pct, icao) => {
    const sec = sections.find(s => s.type === type && s.icao === icao && (s.pct || '') === pct);
    let mine = notams.filter(n => n.sect === type && n.sectIcao === icao && (n.sectPct || '') === pct);
    let tab = 'alt', g = `${type}|${icao}`, refTxt = '';
    if (!mine.length && sec && /SEE THE SAME AIRPORT/.test(sec.note || '')) { // 다른 패키지(출발·도착·교체 또는 3% ERA)에 같은 공항이 있음
      const other = ['DEP', 'DEST', 'ALTN', 'REFILE', 'ERA'].map(t => notams.filter(n => n.sect === t && n.sectIcao === icao && !(n.sect === type && (n.sectPct || '') === pct))).find(a => a.length);
      if (other) { mine = other; const t = other[0].sect; g = `${t}|${icao}`; tab = ['DEP', 'DEST', 'ALTN'].includes(t) ? 'airport' : 'alt'; refTxt = t === 'ERA' && other[0].sectPct ? `${other[0].sectPct} ERA` : sectKo(t); }
    }
    const c = cnt(mine), live = c.rel + c.rev;
    if (!live && c.exc) tab = 'excluded';
    const an = airName(icao), nm = an ? (AIRNAMES[icao]?.koCity || an.ko) : (sec ? sec.name.split(',')[0] : '');
    const tip = `${lbl} ${icao}${an ? ` · ${an.ko}` : sec ? ` · ${sec.name}` : ''} · 관련 ${c.rel} · 검토 ${c.rev} · 제외 ${c.exc}${refTxt ? ` · ${refTxt} 그룹에 수록` : ''}${sec ? '' : ' · NOTAM 섹션 없음'}`;
    return `<button type="button" class="chip erachip${live ? '' : ' dim'}" data-tab="${tab}" data-g="${esc(g)}"${mine.length ? '' : ' disabled'} title="${esc(tip)}">
      <b>${esc(icao)}</b>${an?.iata ? ` <span class="ft">${esc(an.iata)}</span>` : ''}${nm ? ` <span class="ern">${esc(nm)}</span>` : ''}${refTxt ? ` <span class="ft">→${esc(refTxt)}</span>` : ''}
      <span class="fcn ${c.rel ? 'r' : c.rev ? 'v' : ''}">${live}${c.exc ? `<small>+${c.exc}</small>` : ''}</span></button>`;
  };
  return `<div class="panel erapanel noprint" id="erapanel">
    <div class="erahd"><b>REFILE · ERA 목록</b> <span class="note">${rows.map(r => `${esc(r[1])} ${r[3].length}곳`).join(' · ')} · 숫자 = 관련+검토(+제외)</span></div>
    ${rows.map(r => `<div class="erarow"><span class="eralbl">${esc(r[1])}</span>${r[3].map(ic => chip(r[0], r[1], r[2], ic)).join('')}</div>`).join('')}
  </div>`;
}
function goGroup(tab, g) {
  if (state.tab !== tab) { state.tab = tab; render(); }
  let el = document.querySelector(`#list .grp[data-g="${CSS.escape(`${tab}|${g}`)}"]`);
  if (!el && state.q) { state.q = ''; render(); el = document.querySelector(`#list .grp[data-g="${CSS.escape(`${tab}|${g}`)}"]`); }
  if (el && el.classList.contains('closed')) { state.grpClosed.delete(el.dataset.g); refreshList(); el = document.querySelector(`#list .grp[data-g="${CSS.escape(`${tab}|${g}`)}"]`); }
  if (!el) return;
  const hd = document.querySelector('header'), off = (hd ? hd.offsetHeight : 0) + firBarHeight() + 8;
  scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - off), behavior: 'smooth' });
}
function findFirGroup(k) { return [...document.querySelectorAll('#list .grp[data-fir]')].find(g => g.dataset.fir === k); }
function scrollToFir(g, k) {
  const hd = document.querySelector('header');
  const off = (hd ? hd.offsetHeight : 0) + firBarHeight() + 8;
  scrollTo({ top: Math.max(0, g.getBoundingClientRect().top + scrollY - off), behavior: 'smooth' });
  if (!centerFirChip(k)) { pendingFir = k; setTimeout(() => { pendingFir = null; }, 2000); }
}
function goFir(k) {
  const mine = state.R.notams.filter(n => (n.sect === 'FIR' || n.sect === 'ENR') && n.sectIcao === k);
  let g = NOTAM_TABS.includes(state.tab) ? findFirGroup(k) : null;
  if (!g) { // 현재 탭에 없으면: 관련·검토가 있으면 경로·FIR 탭, 제외뿐이면 제외됨 탭으로 이동
    const to = mine.some(n => n.a.status !== 'excluded') ? 'route' : mine.length ? 'excluded' : null;
    if (!to) return; // NOTAM이 전혀 없는 FIR
    state.tab = to; render(); g = findFirGroup(k);
    if (!g && state.q) { state.q = ''; render(); g = findFirGroup(k); } // 검색어 때문에 가려진 경우
  }
  if (g && g.classList.contains('closed')) { state.grpClosed.delete(g.dataset.g); refreshList(); g = findFirGroup(k); } // 접힌 FIR이면 펼치고 이동
  if (g) scrollToFir(g, k);
}
addEventListener('resize', () => { syncStickyTop(); updFirBar(); });
addEventListener('orientationchange', () => { syncStickyTop(); updFirBar(); });
{
  const toTop = $('#toTop');
  let tick = false;
  const upd = () => { tick = false; toTop.hidden = scrollY < 400; updFirBar(); };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  toTop.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
}
function bindCards() {
  document.querySelectorAll('.card.compact .ch, .card .ch[data-k]').forEach(ch => ch.onclick = () => {
    const k = ch.dataset.k; if (state.open.has(k)) state.open.delete(k); else state.open.add(k);
    const card = ch.closest('.card'); card.classList.toggle('compact', !state.open.has(k) && card.dataset.cmp === '1');
  });
}

function currentList() {
  const q = state.q.trim().toUpperCase();
  let list = state.R.notams.filter(n => state.tab === 'all' || tabOf(n) === state.tab);
  if (q) list = list.filter(n => (n.id + ' ' + n.loc + ' ' + n.raw + ' ' + n.a.reasons.join(' ')).toUpperCase().includes(q));
  return list;
}
function renderList() {
  const { ctx } = state.R;
  let list = currentList();
  if (!list.length) return `<div class="empty">해당 항목이 없습니다.</div>`;

  // 그룹: 경로 탭은 비행 순서(FIR), 공항 탭은 공항별
  const groups = new Map();
  const firOrder = k => { const w = ctx.firWin[k]; return w ? w[0][0] : Infinity; };
  const keyOf = n => n.sect === 'FIR' || n.sect === 'ENR' ? `FIR|${n.sectIcao}` : `${n.sect}|${n.sectIcao}`;
  const sectRank = state.tab === 'excluded' ? { FIR: 0, ENR: 0, DEP: 1, DEST: 2, ALTN: 3, SECY: 3.5, REFILE: 4, ERA: 5 } : { DEP: 0, DEST: 1, ALTN: 2, SECY: 2.5, REFILE: 3, ERA: 4, FIR: 5, ENR: 5 };
  list.sort((a, b) => {
    const ra = sectRank[a.sect] ?? 9, rb = sectRank[b.sect] ?? 9;
    if (ra !== rb) return ra - rb;
    if (a.sect === 'FIR' && b.sect === 'FIR') {
      const fa = firOrder(a.sectIcao), fb = firOrder(b.sectIcao); if (fa !== fb) return fa - fb;
      const sa = { relevant: 0, review: 1, excluded: 2 }[a.a.status], sb = { relevant: 0, review: 1, excluded: 2 }[b.a.status];
      if (sa !== sb) return sa - sb;
      return (a.a.when?.ws ?? 0) - (b.a.when?.ws ?? 0);
    }
    return ra - rb || 0;
  });
  for (const n of list) { const k = keyOf(n); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
  let h = '';
  for (const [k, arr] of groups) {
    const [sect, icao] = k.split('|');
    const n0 = arr[0];
    const win = sect === 'FIR' && ctx.firWin[icao] ? ` · ${ctx.firWin[icao].map(w => `${fmtZ(w[0], false)}–${fmtZ(w[1], false)}`).join(', ')}` : '';
    // 그룹 머리를 누르면 접고 펼친다(탭마다 따로 기억). 검색 중에는 결과가 가려지지 않도록 모두 펼쳐 보이고, 인쇄할 때도 모두 펼친다
    const gkey = `${state.tab}|${k}`, searching = !!state.q.trim();
    const closed = !state.printAll && !searching && state.grpClosed.has(gkey);
    h += `<div class="grp${closed ? ' closed' : ''}${searching ? ' dis' : ''}" data-g="${esc(gkey)}" role="button" tabindex="0" aria-expanded="${closed ? 'false' : 'true'}" title="${searching ? '검색 중에는 접을 수 없습니다' : closed ? '펼치기' : '접기'}"${sect === 'FIR' ? ` data-fir="${esc(icao)}"` : ''}><span class="gchev" aria-hidden="true">▾</span><span class="gt">${sect === 'FIR' ? 'FIR' : sect === 'ERA' && n0.sectPct ? `${esc(n0.sectPct)} ERA` : sectKo(sect)} ${esc(icao)} <span style="font-weight:400">${esc(n0.sectName || '')}${win}</span></span><span class="ln"></span><span class="gcnt">${arr.length}</span></div>`;
    if (closed) continue;
    const compactDefault = state.tab === 'excluded' || (state.tab === 'alt' && n0.sect === 'ERA') || (state.tab === 'all' && n0.a.status === 'excluded');
    for (const n of arr) h += card(n, compactDefault);
  }
  return h;
}

// 카드 본문(해석·원문) — 목록 카드와 지도 상세 패널이 같이 쓴다
function cardBody(n, view) { // 해석에 실패해도 원문은 반드시 보인다
  try { return cardBody0(n, view); } catch (e) {
    console.error('NOTAM 해석 실패', n.id, e);
    return `<div class="body"><div class="warn">이 NOTAM을 해석하지 못했습니다. 원문으로 확인하세요.</div>${rawPane(n)}</div>`;
  }
}
const rawPane = n => `<div class="orig"><div class="lbl">원문</div><pre>${esc(`${n.startTxt} - ${n.endTxt}${n.est ? ' EST' : ''}  ${n.loc} ${n.id}\n${n.raw}`)}</pre></div>`;
function cardBody0(n, view) {
  if (n._Ir !== state.R) { n._I = interpret(n, state.R.ctx); n._Ir = state.R; } // 검색 입력 때 재해석 생략
  const I = n._I;
  if (!n._D) n._D = decodeBlock(n);
  const mode = settings.koMode || 'auto';
  const tr = mode === 'literal' ? null : trStore.get(n);
  const showLit = !tr || mode === 'both';
  if (showLit && !n._L) n._L = literalBlock(n);
  const ko = `<div class="ko-pane">
    <div class="lbl">요약</div>
    <ul>${I.summary.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    ${tr ? `<div class="lbl">전문 번역 · 번역 파일${tr.src ? ` (${esc(tr.src)})` : ''}${tr.exact ? '' : ' <span class="warnc">원문이 바뀌었을 수 있음</span>'}</div><div class="aitr">${esc(tr.ko)}</div>` : ''}
    ${showLit ? `<div class="lbl">전문 직역 (오프라인)</div><div class="lit">${esc(n._L)}</div>` : ''}
    <dl class="meta">${I.meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <details class="gl" ${state.decOpen ? 'open' : ''}><summary>영문 디코딩 (ICAO·FAA 약어 풀이)</summary><div class="gloss">${n._D}</div></details>
  </div>`;
  const raw = rawPane(n);
  return `<div class="body ${view === 'both' ? 'both' : ''}">${view === 'ko' ? ko : view === 'raw' ? raw : ko + raw}</div>`;
}
function card(n, compactDefault) {
  const a = n.a;
  const open = state.open.has(n.key), compact = compactDefault && !open;
  const val = `${n.startTxt} – ${n.endTxt}${n.est ? ' EST' : ''}`;
  const why = [
    ...a.reasons.map(r => `<span class="chip">${esc(r)}</span>`),
    ...a.excl.map(r => `<span class="chip x">${esc(r)}</span>`),
    ...a.notes.map(r => `<span class="chip nt">${esc(r)}</span>`),
  ].join('');
  return `<article class="card ${a.status}${compact ? ' compact' : ''}" data-cmp="${compactDefault ? 1 : 0}">
    <div class="ch" data-k="${esc(n.key)}"><span class="pill p-${a.status}">${STATUS_KO[a.status]}</span>
      <span class="nid">${esc(n.loc)} ${esc(n.id)}</span><span class="cat">${esc(CAT_KO[n.cat] || n.cat)}</span><span class="val">${esc(val)}</span></div>
    <div class="why">${why}</div>
    ${cardBody(n, state.view)}
  </article>`;
}

function decodeBlock(n) {
  const parts = [];
  if (n.D) parts.push(`<span class="dl">SCHEDULE</span> ${decodeEN(n.D).html}`);
  parts.push(decodeEN(n.E || n.raw).html);
  if (n.F || n.G) parts.push(`<span class="dl">LIMITS</span> ${decodeEN(`${n.F || ''} - ${n.G || ''}`).html}`);
  if (n.comment) parts.push(`<span class="dl">COMMENT</span> ${decodeEN(n.comment).html}`);
  return parts.join('\n\n');
}

function literalBlock(n) {
  const parts = [];
  if (n.D) parts.push(`[운용시간] ${literalKO(n.D)}`);
  parts.push(literalKO(n.E || n.raw));
  if (n.F || n.G) parts.push(`[고도] ${literalKO(`${n.F || 'SFC'} ~ ${n.G || 'UNL'}`)}`);
  if (n.comment) parts.push(`[회사 COMMENT] ${literalKO(n.comment)}`);
  return parts.join('\n\n');
}
function refreshListKeepScroll() { const y = scrollY; refreshList(); scrollTo(0, y); }

/* ---------- 번역 파일 ---------- */
async function importTranslations(files) { // 번역 파일, MEL·CDL 데이터 파일, Best Practice 파일을 함께 받는다
  const msgs = []; let melIn = false, bpIn = false, rlIn = false, ftIn = false;
  for (const f of files) {
    try {
      const text = await f.text();
      if (isBpFile(text)) { msgs.push(`${f.name}: ${await bpStore.import(text, f.name)}`); bpIn = true; continue; }
      if (isRulesFile(text)) { msgs.push(`${f.name}: ${await rulesStore.put(JSON.parse(text))}`); rlIn = true; continue; }
      if (isJeppFile(text)) { msgs.push(`${f.name}: ${await jeppStore.put(JSON.parse(text))}`); rlIn = true; continue; }
      if (isTabFile(text)) { msgs.push(`${f.name}: ${await tabStore.import(JSON.parse(text))}`); ftIn = true; continue; }
      if (isManualFile(text)) { msgs.push(`${f.name}: ${await melStore.import(JSON.parse(text))}`); melIn = true; continue; }
      const r = trStore.importText(text); msgs.push(`${f.name}: ${r.added}건 불러옴${r.flight ? ` (${r.flight})` : ''}`);
    } catch (e) { msgs.push(`${f.name}: ${e.message}`); }
  }
  alert(msgs.join('\n'));
  if (state.R) { if (bpIn || rlIn || ftIn || (melIn && state.tab === 'mel')) { const y = scrollY; render(); scrollTo(0, y); } else if (document.getElementById('list')) refreshListKeepScroll(); }
  melInfo(); ftInfo(); bpInfo(); rulesInfo();
  const c = $('#trCount'); if (c) c.textContent = `저장된 번역 ${trStore.count()}건`;
}

/* ---------- MEL·CDL 데이터 ---------- */
function melInfo() { const d = melStore.data; $('#melInfo').innerHTML = ['mel', 'cdl'].map(k => `${k.toUpperCase()}: ${d[k] ? esc(melLabel(d[k])) : '없음'}`).join('<br>'); }
melStore.load().then(() => { melInfo(); if (state.R && state.tab === 'mel') render(); });
$('#sImportMel').onclick = () => $('#trFile').click();
$('#sClearMel').onclick = async () => {
  if (!(melStore.data.mel || melStore.data.cdl) || !confirm('이 기기에 저장된 MEL·CDL 데이터를 지울까요?')) return;
  try { await melStore.clear(); } catch (e) { alert(`지우지 못했습니다: ${e.message || e}`); }
  melInfo(); if (state.R && state.tab === 'mel') render();
};

/* ---------- OEB·TAB 데이터 ---------- */
function ftInfo() { const d = tabStore.data; $('#ftInfo').textContent = d ? `${tabLabel(d)} · 만든 날 ${d.made || '—'}` : '없음'; }
tabStore.load().then(d => { ftInfo(); if (d && state.R) { const y = scrollY; render(); scrollTo(0, y); } });
$('#sImportFt').onclick = () => $('#trFile').click();
$('#sClearFt').onclick = async () => {
  if (!tabStore.data || !confirm('이 기기에 저장된 OEB·TAB 데이터를 지울까요?')) return;
  try { await tabStore.clear(); } catch (e) { alert(`지우지 못했습니다: ${e.message || e}`); }
  ftInfo(); if (state.R) render();
};

/* ---------- Best Practice 데이터 ---------- */
function bpInfo() { const d = bpStore.data; $('#bpInfo').textContent = d ? d.name || '불러옴' : '없음'; }
bpStore.load().then(d => { bpInfo(); if (d && state.R) { const y = scrollY; render(); scrollTo(0, y); } });
$('#sImportBp').onclick = () => $('#trFile').click();
$('#sClearBp').onclick = async () => {
  if (!bpStore.data || !confirm('이 기기에 저장된 Best Practice 내용을 지울까요?')) return;
  try { await bpStore.clear(); } catch (e) { alert(`지우지 못했습니다: ${e.message || e}`); }
  bpInfo(); if (state.R) render();
};

/* ---------- 설정 ---------- */
const dlg = $('#dlg');
function openSettings() {
  $('#sBuf').value = settings.bufferNM; $('#sBefore').value = settings.before; $('#sAfter').value = settings.after;
  $('#sAlt').value = settings.altMargin;
  $('#sKoMode').value = settings.koMode || 'auto';
  $('#sDec').checked = !!state.decOpen;
  $('#trCount').textContent = `저장된 번역 ${trStore.count()}건`;
  atisInfo(); rulesInfo();
  dlg.showModal();
}
$('#btnSettings').onclick = openSettings;
$('#sClearTr').onclick = () => { if (confirm('이 기기에 저장된 번역 파일 내용을 모두 지울까요?')) { trStore.clear(); $('#trCount').textContent = '저장된 번역 0건'; if (state.R) refreshList(); } };
$('#sImportTr').onclick = () => $('#trFile').click();
$('#trFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importTranslations(f); };
$('#sReset').onclick = () => { settings = { ...DEFAULTS, koMode: settings.koMode }; store.set('nf.settings', settings); dlg.close(); if (state.lines) analyzeAndRender(); };
$('#sClose').onclick = () => {
  const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) && v >= 0 ? v : d; };
  settings.bufferNM = num('#sBuf', DEFAULTS.bufferNM); settings.before = num('#sBefore', DEFAULTS.before);
  settings.after = num('#sAfter', DEFAULTS.after); settings.altMargin = num('#sAlt', DEFAULTS.altMargin);
  settings.koMode = $('#sKoMode').value; delete settings.aiKey; delete settings.aiModel;
  for (const n of state.R?.notams || []) n._L = null;
  state.decOpen = $('#sDec').checked; store.set('nf.decOpen', state.decOpen);
  delete settings.etdHHMM; store.set('nf.settings', settings);
  dlg.close(); if (state.lines) analyzeAndRender();
};
$('#btnPrint').onclick = () => { if (!addons.print()) print(); };
