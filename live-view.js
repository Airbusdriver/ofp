// live-view.js — 지도 탭의 항공기 위치 막대와 아이콘
// - 위치·방위만 2초마다 고친다. 지도(배경·NOTAM·라벨)는 다시 그리지 않는다
// - GPS는 지도 탭이 보일 때만 켠다. 좌표는 기기 안에서만 쓰고 저장하거나 보내지 않는다
import { esc } from './interp.js';
import { fmtZ, distNM } from './core.js';
import { unwrapTo } from './map.js';
import { buildTrack, baseOf, estimate, atCum, project, nearHHMM, checkAto, takeFix, GPS_STALE } from './live.js';

const TICK = 2000, RETRY = 60000, MIN = 60000;
const Z = t => fmtZ(t, false), HM = m => { const v = Math.max(0, Math.round(m)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
export const PLANE = 'M0 -13C1.3 -13 2 -11 2 -8.6V-4L13 3.4V6L2 2.6V8.4L5.4 11V12.8L0 11.4L-5.4 12.8V11L-2 8.4V2.6L-13 6V3.4L-2 -4V-8.6C-2 -11 -1.3 -13 0 -13Z';

export const liveBar = () => `<div class="mp-lv" id="mpLive">
  <div class="lv-row"><span class="lv-src" id="lvSrc">위치 없음</span><span class="lv-info" id="lvInfo"></span></div>
  <div class="lv-row noprint"><label class="lv-f">이륙 <input id="lvTko" class="tko" type="text" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="실제 이륙 시각 UTC HHMM"><b>Z</b></label>
    <button type="button" id="lvNow">지금 이륙</button><button type="button" id="lvGps" aria-pressed="false">GPS 켜기</button><button type="button" id="lvAto" aria-expanded="false">ATO 보정</button><button type="button" id="lvCtr">항공기로 이동</button></div>
  <div class="lv-row noprint" id="lvAtoRow" hidden><select id="lvFix" aria-label="통과 지점"></select><button type="button" id="lvPass">지금 통과</button>
    <label class="lv-f"><input id="lvAtoIn" class="tko" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="HHMM" aria-label="통과 시각 UTC HHMM"><b>Z</b></label><button type="button" id="lvSet">입력한 시각으로</button><button type="button" id="lvClr" hidden>보정 취소</button></div>
  <div class="lv-msg" id="lvMsg" role="status"></div></div>`;

/**
 * lv: 앱이 들고 있는 상태 {ato:{i,name,cum,t}|null, gps, fix, open}. H: {takeoff(ms|null), tkoText, plan(ms), setTko(HHMM, ms), save()}
 * V: 지도 쪽 {place(pos|null), center(pos), redraw(), alive(), seen()}
 */
export function bindLive(root, M, lv, H, V) {
  const $ = id => root.querySelector('#' + id), T = buildTrack(M.pts), src = $('lvSrc'), info = $('lvInfo'), msg = $('lvMsg'), sel = $('lvFix');
  const tko = $('lvTko'), atoIn = $('lvAtoIn'), row = $('lvAtoRow'), bGps = $('lvGps');
  const none = { eto: i => M.pts[i].eto, pick() {}, stop() {} };
  if (!T) { $('mpLive').innerHTML = '<div class="note">OFP에서 지점 좌표나 누적시간을 읽지 못해 항공기 위치를 표시하지 않습니다.</div>'; return none; }
  if (lv.ato) { const p = T[lv.ato.i]; if (!p || p.name !== lv.ato.name || p.cum !== lv.ato.cum || H.takeoff != null && lv.ato.t <= H.takeoff) { lv.ato = null; H.save(); } } // 다른 항로이거나 이륙보다 빠른 기록은 버린다

  const base = () => baseOf(T, H.takeoff, lv.ato), end = T[T.length - 1];
  const say = (t, bad) => { msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); };
  // 지점 예상 통과 시각: 통과 기록이 있으면 그 지점부터 뒤만 다시 계산한다 (지도 탭과 할 일 탭만)
  const eto = i => (lv.ato && i >= lv.ato.i ? lv.ato.t + (T[i].cum - T[lv.ato.i].cum) * MIN : M.pts[i].eto);
  let now = null, cur = null;

  /* ---- GPS ---- */
  let wid = null, wAt = 0, gErr = '';
  const geo = () => (typeof navigator !== 'undefined' && navigator.geolocation) || null;
  const gStop = () => { if (wid != null) { try { geo().clearWatch(wid); } catch { /* 이미 해제됨 */ } wid = null; } };
  const gStart = () => {
    if (wid != null || !lv.gps) return;
    wAt = Date.now();
    try {
      wid = geo().watchPosition(p => { if (!lv.gps || dead) return; const f = takeFix(p, lv.fix, Date.now()); if (f) { lv.fix = f; gErr = ''; } else gErr = '정확도가 낮은 좌표라 쓰지 않습니다'; tick(); },
        e => { if (dead) return; if (e && e.code === 1) { gOff('위치 권한이 거부되어 GPS를 껐습니다. iPad 설정의 개인정보 보호 및 보안 > 위치 서비스에서 Safari(또는 Chrome)를 허용한 뒤 다시 켜세요.'); return; } gErr = '신호를 받지 못했습니다'; tick(); },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
      if (dead || !lv.gps) gStop(); // 권한 오류가 곧바로 온 경우
    } catch (e) { gOff('이 브라우저에서 GPS를 켤 수 없습니다.'); }
  };
  const gOff = t => { gStop(); lv.gps = false; lv.fix = null; gErr = ''; H.save(); if (t) say(t, true); tick(); };
  bGps.onclick = () => {
    say('');
    if (lv.gps) return gOff();
    if (!geo()) return say('이 브라우저는 GPS를 지원하지 않습니다. OFP 추정 위치를 쓰세요.', true);
    if (typeof isSecureContext !== 'undefined' && !isSecureContext) return say('https 주소로 열어야 GPS를 쓸 수 있습니다. OFP 추정 위치를 쓰세요.', true);
    lv.gps = true; lv.fix = null; gErr = ''; H.save(); gStart(); tick();
  };

  /* ---- 2초마다: 위치만 갱신 ---- */
  let dead = false, timer = null, lastFix = -1;
  const onScreen = () => V.alive() && V.seen() && document.visibilityState !== 'hidden';
  function tick() {
    if (dead) return;
    if (!V.alive()) return stop();
    if (!onScreen()) return gStop(); // 다른 화면·백그라운드: GPS를 끄고 쉰다
    now = Date.now();
    if (lv.gps) { if (wid != null && now - Math.max(wAt, lv.fix ? lv.fix.t : 0) > RETRY) gStop(); gStart(); if (dead) return; } // 오래 응답이 없으면 다시 건다
    const dr = estimate(T, base(), now), age = lv.fix ? now - lv.fix.t : Infinity, live = lv.gps && age >= 0 && age <= GPS_STALE;
    let c = null, off = null, st, cls;
    if (live) {
      const pj = project(T, lv.fix.lat, lv.fix.lon, dr && dr.cum); off = pj.off; if (pj.on) c = pj.cum;
      cur = { lat: lv.fix.lat, lon: pj.on ? pj.lon : unwrapTo(lv.fix.lon, M.meanLon), hdg: lv.fix.hdg ?? (pj.on ? atCum(T, pj.cum).hdg : null), kind: 'gps' };
      st = 'GPS 활성'; cls = 'gps';
    } else if (dr) {
      cur = { lat: dr.lat, lon: dr.lon, hdg: dr.hdg, kind: 'dr' }; if (dr.st === 'enr') c = dr.cum;
      st = lv.gps ? (lv.fix ? 'GPS 유실 → OFP 추정' : 'GPS 대기 → OFP 추정') : 'OFP 추정'; cls = lv.gps ? 'lost' : 'dr';
    } else { cur = null; st = lv.gps ? (lv.fix ? 'GPS 유실' : 'GPS 대기') : '위치 없음'; cls = lv.gps ? 'lost' : ''; }
    src.textContent = st; src.className = 'lv-src ' + cls;
    const parts = [];
    if (c != null && c < end.cum) {
      const s = atCum(T, c), nx = T[s.to], left = nx.cum - c;
      parts.push(`<b>${esc(T[s.from].name)} → ${esc(nx.name)}</b>`, `ETA ${Z(now + left * MIN)} · 잔여 ${HM(left)}`);
      if (s.to !== end.i) parts.push(`${esc(end.name)} ${Z(now + (end.cum - c) * MIN)} · ${HM(end.cum - c)}`);
    } else if (!live && dr && dr.st === 'pre') parts.push(`이륙 전 · ${HM(T[0].cum - dr.cum)} 남음`);
    else if (!live && dr) parts.push(`도착 예정 시각(${Z(now - (dr.cum - end.cum) * MIN)})이 지났습니다`);
    else if (!live) parts.push(lv.gps ? '이륙 시각을 넣으면 GPS가 끊겨도 OFP 추정으로 이어집니다' : '이륙 시각을 넣거나 GPS를 켜면 항공기가 표시됩니다');
    if (live && off >= 3) parts.push(`항로에서 ${Math.round(off)} NM`);
    if (live && dr && dr.st === 'enr') { const d = Math.round(distNM([cur.lat, cur.lon], [dr.lat, dr.lon])); if (d >= 5) parts.push(`OFP 추정과 ${d} NM 차이`); }
    if (lv.gps && !live && gErr) parts.push(`GPS: ${gErr}`);
    if (lv.ato) parts.push(`기준 ${esc(lv.ato.name)} ${Z(lv.ato.t)} 통과`);
    info.innerHTML = parts.map(x => `<span>${x}</span>`).join('');
    bGps.textContent = lv.gps ? 'GPS 끄기' : 'GPS 켜기'; bGps.classList.toggle('on', !!lv.gps); bGps.setAttribute('aria-pressed', String(!!lv.gps));
    $('lvCtr').disabled = !cur;
    V.place(cur);
    const nf = c == null ? -1 : atCum(T, c).from; // 고르기 전에는 방금 지난 지점을 골라 둔다
    if (!touched && nf !== lastFix) { lastFix = nf; pickNear(nf); }
  }

  /* ---- 이륙 시각 ---- */
  tko.value = H.tkoText || ''; tko.placeholder = Z(H.plan).slice(0, 4); tko.classList.toggle('set', !!H.tkoText);
  $('lvNow').hidden = !!H.tkoText;
  $('lvNow').onclick = () => {
    const t = Date.now();
    if (Math.abs(t - H.plan) > 12 * 3600000) return say(`OFP 출발 예정(${Z(H.plan)})과 12시간 넘게 차이 납니다. 이 비행의 OFP인지 확인하세요.`, true);
    H.setTko(new Date(t).toISOString().slice(11, 16).replace(':', ''), t);
  };
  tko.oninput = () => { const v = tko.value.replace(/\D/g, '').slice(0, 4); tko.value = v; const ok = nearHHMM(v, H.plan) != null; tko.classList.toggle('bad', v.length === 4 && !ok); if (ok && v !== H.tkoText || v === '' && H.tkoText) H.setTko(v, null); };
  tko.onkeydown = e => { if (e.key === 'Enter') tko.blur(); };

  /* ---- ATO 보정 ---- */
  let touched = false, asked = '';
  const last = T.length - 1;
  sel.innerHTML = T.slice(1, last).map(p => `<option value="${p.i}">${esc(p.name)}</option>`).join('');
  const labels = () => { for (const o of sel.options) o.textContent = `${T[+o.value].name} · ${M.z(eto(+o.value))}`; };
  const pickNear = i => { const v = Math.min(last - 1, Math.max(1, i)); if (last > 1) sel.value = String(v); };
  const openRow = on => { lv.open = on; row.hidden = !on; $('lvAto').setAttribute('aria-expanded', String(on)); $('lvAto').classList.toggle('on', on); };
  if (last < 2) $('lvAto').hidden = true;
  $('lvAto').onclick = () => { openRow(!lv.open); say(''); };
  sel.onchange = () => { touched = true; asked = ''; say(''); };
  function apply(t) {
    const i = +sel.value, p = T[i]; if (!p) return;
    const ck = checkAto(t, eto(i), H.takeoff, Date.now()), key = `${i}|${Math.floor((t || 0) / MIN)}`;
    if (ck.err) { asked = ''; return say(ck.err, true); }
    if (ck.ask && asked.split('|')[0] !== String(i) || ck.ask && Math.abs(+asked.split('|')[1] - Math.floor(t / MIN)) > 1) { asked = key; return say(ck.ask, true); }
    asked = ''; touched = false; lastFix = -1; atoIn.value = '';
    lv.ato = { i, name: p.name, cum: p.cum, t }; H.save(); after(`${p.name} ${Z(t)} 통과로 보정했습니다. 지도와 할 일 탭에 적용됩니다.`);
  }
  const after = t => { $('lvClr').hidden = !lv.ato; labels(); say(t); tick(); V.redraw(); };
  $('lvPass').onclick = () => apply(Date.now());
  $('lvSet').onclick = () => apply(nearHHMM(atoIn.value, eto(+sel.value)));
  atoIn.oninput = () => { atoIn.value = atoIn.value.replace(/\D/g, '').slice(0, 4); };
  atoIn.onkeydown = e => { if (e.key === 'Enter') atoIn.blur(); };
  $('lvClr').onclick = () => { lv.ato = null; touched = false; lastFix = -1; H.save(); after('보정을 취소했습니다.'); };
  $('lvCtr').onclick = () => { if (cur) V.center(cur); };

  const onVis = () => tick();
  function stop() { if (dead) return; dead = true; clearInterval(timer); gStop(); document.removeEventListener('visibilitychange', onVis); removeEventListener('pagehide', gStop); removeEventListener('pageshow', onVis); }
  document.addEventListener('visibilitychange', onVis); addEventListener('pagehide', gStop); addEventListener('pageshow', onVis);
  openRow(!!lv.open); $('lvClr').hidden = !lv.ato; labels();
  timer = setInterval(tick, TICK); tick();
  return { eto, stop, atoOf: i => (lv.ato && lv.ato.i === i ? lv.ato.t : null),
    pick: i => { if (i < 1 || i >= last) return false; touched = true; asked = ''; sel.value = String(i); openRow(true); say(''); $('mpLive').scrollIntoView({ block: 'nearest' }); return true; }, can: i => i > 0 && i < last };
}
