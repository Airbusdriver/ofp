// charts-load.js — PDF의 차트 쪽을 캔버스로 그려 판독용 픽셀과 화면용 그림을 만들고, 결과를 이 기기(IndexedDB)에만 저장한다
import { CHART_W, guessKind } from './charts.js';

// 쪽 안에서 가장 큰 그림(차트)의 위치 [x, y, w, h] (PDF 좌표, 왼쪽 아래 기준)
async function imageBox(pdfjs, page) {
  const { fnArray: F, argsArray: A } = await page.getOperatorList(), O = pdfjs.OPS, st = [];
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  let c = [1, 0, 0, 1, 0, 0], best = null;
  for (let i = 0; i < F.length; i++) {
    const f = F[i], a = A[i];
    if (f === O.save) st.push(c); else if (f === O.restore) c = st.pop() || c;
    else if (f === O.transform) c = mul(c, a);
    else if (f === O.paintFormXObjectBegin) { st.push(c); if (a && a[0]) c = mul(c, a[0]); } else if (f === O.paintFormXObjectEnd) c = st.pop() || c;
    else if ((f === O.paintImageXObject || f === O.paintInlineImageXObject) && c[0] > 0 && c[3] > 0 && Math.abs(c[1]) < 0.01) { if (!best || c[0] * c[3] > best[2] * best[3]) best = [c[4], c[5], c[0], c[3]]; }
  }
  return best;
}

export async function grabChart(pdfjs, page, kind, p) {
  const v0 = page.getViewport({ scale: 1 }), full = [0, 0, v0.width, v0.height];
  let box = null; try { box = await imageBox(pdfjs, page); } catch (e) { console.warn('그림 위치를 찾지 못해 쪽 전체를 읽습니다', e); }
  if (!box || box[2] < v0.width * 0.4) { if (!kind) return null; box = full; } // 차트 그림은 쪽 너비를 꽉 채운다
  const scale = CHART_W / box[2], h = Math.round(box[3] * scale), v1 = page.getViewport({ scale });
  const [x, y] = v1.convertToViewportPoint(box[0], box[1] + box[3]);
  const cv = document.createElement('canvas'); cv.width = CHART_W; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, CHART_W, h);
  await page.render({ canvasContext: cx, viewport: page.getViewport({ scale, offsetX: -x, offsetY: -y }), annotationMode: 0 }).promise;
  const img = cx.getImageData(0, 0, CHART_W, h);
  if (!kind) { kind = guessKind(img); if (!kind) { cv.width = cv.height = 0; return null; } }
  // 화면용: 차트 부분만 1300px 폭으로 (로고 여백 제외)
  const ch = Math.min(h, kind === 'asc' ? 1080 : 1230), out = document.createElement('canvas'), k = 1300 / CHART_W;
  out.width = 1300; out.height = Math.round(ch * k);
  const ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(cv, 0, 0, CHART_W, ch, 0, 0, out.width, out.height);
  const jpg = out.toDataURL('image/jpeg', 0.8);
  cv.width = cv.height = out.width = out.height = 0; // iPad 캔버스 메모리 바로 돌려주기
  return { kind, p, img, jpg, vw: CHART_W, vh: ch };
}

/* ---------- 마지막 OFP의 판독 결과 (다시 열기용) ---------- */
const DB = 'ofp-charts', ST = 'kv', KEY = 'last';
async function tx(mode, fn) {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('저장소가 다른 창에서 사용 중입니다'));
  });
  try {
    return await new Promise((ok, no) => { const t = db.transaction(ST, mode), q = fn(t.objectStore(ST)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장 실패')); });
  } finally { db.close(); }
}
export const saveCharts = (at, ch) => tx('readwrite', s => s.put({ at, ch }, KEY)).catch(e => console.warn('차트 저장 생략', e));
export const loadCharts = async at => { try { const v = await tx('readonly', s => s.get(KEY)); return v && v.at === at ? v.ch : null; } catch { return null; } };
