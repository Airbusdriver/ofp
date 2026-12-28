// gatemap.js — 인천 제2터미널 게이트 약식 배치도 (BRIEF 탭)
// 직접 그린 약식 그림이다. 축척·간격은 실제와 다르고 위치 감을 잡는 용도(지상활주에는 공식 차트 사용).
// 번호: 208~291 원형 스탠드. L/R 스탠드(236R 등)는 같은 번호 자리에 표시하고 이름표에 L/R을 적는다.
import { esc } from './interp.js';

const POS = Object.fromEntries((
  '208:82,606 209:36,618 210:34,666 211:75,692 212:38,722 213:75,751 214:33,776 215:52,822 216:98,808 217:144,799 218:192,796 219:240,784 220:292,780 ' +
  '221:342,778 222:397,775 224:455,780 225:525,772 231:592,770 232:654,782 233:711,808 234:768,816 235:790,860 236:822,824 237:867,812 238:916,801 ' +
  '239:868,765 240:940,705 241:891,674 242:840,694 243:800,716 245:754,719 246:704,698 247:664,674 248:638,626 249:636,574 250:637,504 251:637,441 ' +
  '252:636,384 253:644,322 254:690,294 255:734,266 256:780,259 257:828,266 258:870,248 259:926,198 260:870,188 261:904,136 262:847,117 263:810,150 ' +
  '264:766,166 265:723,177 266:676,194 267:613,212 268:552,218 275:462,201 276:410,200 277:362,198 278:316,194 279:268,192 280:215,184 281:167,175 ' +
  '282:121,169 283:76,152 284:30,160 285:32,208 286:73,230 287:40,266 288:73,302 289:28,310 290:28,356 291:70,382').split(' ').map(s => { const [k, v] = s.split(':'); return [k, v.split(',').map(Number)]; }));
export const baseStand = s => { const m = /^(\d{3})[LR]?$/.exec(s || ''); return m && POS[m[1]] ? m[1] : null; };

export function gateMapHtml(stand, gate, man = false) {
  const at = stand || gate, b = baseStand(at);
  if (!at) return '';
  if (!b) return `<div class="note">${esc(at)}번은 제2터미널 약식 배치도에 없는 위치입니다.</div>`;
  const [x, y] = POS[b], other = stand && gate && baseStand(gate) !== b ? baseStand(gate) : null;
  const dots = Object.entries(POS).filter(([k]) => k !== b).map(([k, [cx, cy]]) =>
    `<g class="${k === other ? 'gm-g' : 'gm-s'}"><circle cx="${cx}" cy="${cy}" r="21"/><text x="${cx}" y="${cy + 6}">${k}</text></g>`).join('');
  return `<svg class="gm" viewBox="0 85 970 810" role="img" aria-label="제2터미널 약식 배치도, ${esc(at)} 위치 표시">
    <g class="gm-t"><path d="M120 250H520L640 249L818 207M120 730L520 726L640 724L818 768" stroke-width="38"/><path d="M527 262V714" stroke-width="116" style="stroke-linecap:butt"/></g>
    <rect class="gm-h" x="170" y="350" width="250" height="280" rx="60"/><text class="gm-n" x="302" y="503">제2터미널</text>
    ${dots}
    <g class="gm-x"><circle class="gm-r" cx="${x}" cy="${y}" r="33"/><circle cx="${x}" cy="${y}" r="26"/><text x="${x}" y="${y + 7}"${at.length > 3 ? ' style="font-size:17px"' : ''}>${esc(at)}</text></g>
    <g class="gm-c" transform="translate(820 500)"><g transform="rotate(-54)"><path d="M0 34V-26M-9 -12L0 -30L9 -12"/></g><text x="-38" y="-24">N</text></g>
  </svg><div class="note">약식 배치도(축척 아님) · 채운 원 = ${man ? '입력한' : stand ? '주기장' : '게이트'} ${esc(at)}${other ? ` · 굵은 테두리 = 게이트 ${esc(gate)}` : ''} · 지상활주는 공식 차트로</div>`;
}
