// 추가 도구(addon/*) 공통 — 화면 모드와 OFP 값을 OFP SUMMARY(부모 창)에서 받는다. 외부 요청 없음
// 받는 메시지: {type:'nf-theme', theme} · {type:'nf-ofp', ofp|null} / 보내는 메시지: {type:'nf-ready'} · 도구별 메시지
(function () {
  var root = document.documentElement, mq = window.matchMedia('(prefers-color-scheme: dark)');
  function saved() { try { return JSON.parse(localStorage.getItem('nf.theme') || 'null') || (JSON.parse(localStorage.getItem('nf.night') || 'false') ? 'night' : 'auto'); } catch (e) { return 'auto'; } }
  var theme = saved();
  function paint() { root.setAttribute('data-theme', theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme); }
  paint();
  if (mq.addEventListener) mq.addEventListener('change', paint); else if (mq.addListener) mq.addListener(paint);
  var embedded = window.parent !== window, onOfp = null, last;
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data) return;
    if (e.data.type === 'nf-theme') { theme = e.data.theme; paint(); }
    if (e.data.type === 'nf-ofp') { last = e.data.ofp || null; if (onOfp) onOfp(last); }
  });
  if (embedded) root.classList.add('embedded');
  window.nfAddon = {
    embedded: embedded,
    onOfp: function (fn) { onOfp = fn; if (last !== undefined) fn(last); },
    send: function (m) { if (embedded) window.parent.postMessage(m, location.origin); }
  };
  window.addEventListener('load', function () { window.nfAddon.send({ type: 'nf-ready' }); });
})();
