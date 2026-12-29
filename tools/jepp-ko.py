#!/usr/bin/env python3
"""*_jepp.json에 한글 번역을 넣는다. 번역도 회사 매뉴얼 내용이므로 번역 파일과 결과를 이 공개 저장소에 올리지 않는다.
번역 넣기:   python3 tools/jepp-ko.py <자료_jepp.json> <번역_jepp_spec.json> <결과_jepp.json>
이전 것 옮기기: python3 tools/jepp-ko.py <새 자료_jepp.json> <이전_jepp.json> <결과_jepp.json>   (바뀐 원문은 앱이 '다시 번역 필요'로 표시)
번역 파일: {at, states:{KR:{skip:{쪽 이름:[소제목·머리글…]}, secs:[{h, i:[{t, v?, s?, lv?, w?, src:[[쪽 이름, 원문]…]}]}]}}}
  t 번역 · v 값(표) · s 아래 항목 · lv M 의무/R 권고 · w 원문 낱말(shall, should…) · src 번역한 원문(글자 그대로)
원문에 없는 인용, 번역에서 빠진 원문, 번역에 없는 숫자·코드, shall/should 표시가 다른 항목이 하나라도 있으면 쓰지 않는다."""
import json, re, sys

sq = lambda s: re.sub(r'\s+', '', s)
MUST = r'\bshall\b|\bmust\b|\bno person may\b|\brequired\b|\bprohibited\b'; REC = r'\bshould\b|\brecommended\b(?! practices)|\brequested to\b'


def check(cc, st, k):
    pg = {p['l']: p['t'] for p in st['pages']}; bad = []; rest = {l: sq(t) for l, t in pg.items()}; used = []
    for s in k['secs']:
        for x in s['i']:
            name = f"{cc} 「{s['h']}」 {x['t'][:24]}"; q = ' '.join(re.sub(r'\s+', ' ', y[1]) for y in x['src']); ko = ' '.join([s['h'], x['t'], x.get('v', ''), *x.get('s', [])])
            for l, y in x['src']:
                if sq(y) not in sq(pg.get(l, '')): bad.append(f'{name}: {l}에 없는 원문')
                used.append((l, sq(y)))
            for n in sorted({n.strip('.,–-') for n in re.findall(r'\d[\d.,–-]*', q)} - {n.strip('.,–-') for n in re.findall(r'\d[\d.,–-]*', ko)}): bad.append(f'{name}: 숫자 {n} 없음')
            for n in sorted(set(re.findall(r'\b[A-Z][A-Z0-9]{2,}\b', q)) - set(re.findall(r'[A-Z][A-Z0-9]{2,}', ko)) - {'NOTE', 'COMPLIANT', 'ANNEX'}): bad.append(f'{name}: 코드 {n} 없음')
            m, r = re.search(MUST, q, re.I), re.search(REC, q, re.I); want = 'M' if m else 'R' if r else ''
            if m and r: bad.append(f'{name}: shall과 should가 함께 있음 — 항목을 나눌 것')
            elif want != x.get('lv', ''): bad.append(f"{name}: 의무/권고 표시 {x.get('lv', '')!r}, 원문은 {want!r}")
            elif want and x['w'].lower() not in q.lower(): bad.append(f"{name}: 원문 낱말 {x['w']} 없음")
    for l, y in sorted(used + [(l, sq(y)) for l, v in k['skip'].items() for y in v], key=lambda z: -len(z[1])):
        if y not in rest.get(l, ''): bad.append(f'{cc} {l}: 두 번 썼거나 없는 글 {y[:50]}')
        else: rest[l] = rest[l].replace(y, '\0', 1)
    for l, t in rest.items():
        for y in t.split('\0'):
            if y: bad.append(f'{cc} {l}: 번역에서 빠진 원문 {y[:80]}')
    return bad


def main():
    if len(sys.argv) != 4 or not sys.argv[3].endswith('_jepp.json'): sys.exit(__doc__)
    d, src = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:3]); bad = []
    for cc, k in src['states'].items():
        st = d['states'].get(cc)
        if src.get('format') == 'jepp-rules-v1':  # 이전 자료: 그대로 옮기고 바뀐 쪽만 알린다
            if not k.get('ko'): continue
            if not st: print('새 자료에 없는 나라라 옮기지 않음:', cc); continue
            st['ko'] = k['ko']; now = {p['l']: sq(p['t']) for p in st['pages']}; old = {l: sq(t) for l, t in k['ko']['pages'].items()}
            for l in sorted(now.keys() | old.keys()):
                if now.get(l) != old.get(l): print('다시 번역 필요:', cc, l)
            continue
        if not st: sys.exit(f'자료에 없는 나라: {cc}')
        bad += check(cc, st, k); st['ko'] = {'at': src['at'], 'pages': {p['l']: p['t'] for p in st['pages']}, 'secs': k['secs']}
        print(cc, len(k['secs']), '주제', sum(len(s['i']) for s in k['secs']), '항목')
    if bad: sys.exit('중단:\n' + '\n'.join(bad))
    json.dump(d, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)


main()
