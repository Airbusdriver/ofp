#!/usr/bin/env python3
"""FCOM PDF에서 OEB·TAB 항목을 뽑아 앱 데이터(*_tab.json, 형식 ofp-tab-v1)를 만든다. 회사 매뉴얼 내용이므로 요약 파일(*_tab_spec.json)과 결과는 이 공개 저장소에 올리지 않는다.
사용: python3 tools/build-tabdata.py <FCOM.pdf> <요약_tab_spec.json> <이름>_tab.json --made=YYYY-MM-DD   (pymupdf, Pillow)
요약 파일: {items:[{k:OEB|TAB, id 항목 번호 8자리, ver 판 7자리, dt 항목 날짜, tabt TAB 목록표의 번호, sys, ko 한글 제목, s 상황[], a 조치[], note?, t? 제목, pages? 쪽 번호[]}]}
원본은 글자색이 뜻을 가지므로 그 항목만 잘라낸 그림으로 넣는다. 적용 기번은 PDF 본문의 Applicable to에서 읽는다.
PDF의 TAB 목록표·OEB와 요약 파일이 어긋나거나(새 항목, 없어진 항목) 판·날짜가 바뀌었으면 만들지 않는다. 개정되면 요약을 다시 확인하고 고친다."""
import base64, io, json, re, sys
import pymupdf
from PIL import Image

pdf, spec, out = sys.argv[1:4]
made = next(a[7:] for a in sys.argv if a.startswith('--made='))
d = pymupdf.open(pdf); S = json.load(open(spec, encoding='utf8'))['items']; bad = []
FOOT, HEAD = 545, 78
def lines(p):
    r = []
    for b in d[p].get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(s['text'] for s in l['spans']).strip()
            if t: r.append((l['bbox'][1], l['bbox'][3], l['bbox'][0], l['bbox'][2], t, l['spans'][0]['size'], 'Bold' in l['spans'][-1]['font']))
    return sorted(r)
def ref(L): return next((re.sub(r' P \d+/\d+$', '', x[4]) for x in L if x[0] > FOOT and re.search(r' P \d+/\d+$', x[4])), '')
IDT = re.compile(r'Ident\.: (\S+)-(\d{8})\.(\d{7}) / (\d\d [A-Z]{3} \d\d)')
P, at, toc = {}, {}, {}
first = {}
for l, t, p in d.get_toc(): first.setdefault(t, p)
for p in range(len(d)):
    if 'Ident.:' not in d[p].get_text(): continue
    P[p] = lines(p)
    for x in P[p]:
        m = IDT.match(x[4])
        if m: at.setdefault(m[2], (p, x[0], m))
def L(p): return P.setdefault(p, lines(p)) if 0 <= p < len(d) else []
def appl(p, y):  # Ident 줄 아래(또는 바로 위)의 적용 기번
    z = [x for x in L(p) if -14 < x[0] - y < 40 and x[5] < 7.5]
    i = next((k for k, x in enumerate(z) if re.match(r'\d*\s*Applicable to:', x[4])), None)  # 앞의 숫자는 여백의 개정 표시
    if i is None: return None
    t = z[i][4]
    for x in z[i + 1:]:
        if x[4].startswith('Ident') or not re.match(r'HL\d', x[4]): break
        t += ' ' + x[4]
    return 'ALL' if re.search(r': ALL\b', t) else sorted(set(re.findall(r'HL\d{4}', t)))
def head(p, y):  # 제목 상자 위쪽 y와 제목
    q, t = y, []
    for x in reversed([x for x in L(p) if HEAD < x[0] < y and x[6] and 9 < x[5] < 10]):
        if q - x[0] > 20: break
        q = x[0]; t.insert(0, x[4])
    return q - 5, ' '.join(t)
def crop(p, a, b):
    g = d[p]; ys = [x[1] for x in L(p) if a <= x[0] < b - 1] + [i['bbox'][3] for i in g.get_image_info() if a <= i['bbox'][1] < b - 1]
    if not ys: return None
    x0 = min([i['bbox'][0] for i in g.get_image_info() if i['bbox'][3] < 60] or [62]) - 14
    pm = g.get_pixmap(dpi=190, clip=pymupdf.Rect(x0, a, x0 + 370, min(b, max(ys) + 6)))
    f = io.BytesIO(); Image.frombytes('RGB', (pm.width, pm.height), pm.samples).save(f, 'WEBP', quality=72, method=6)
    return {'p': p + 1, 'w': pm.width, 'h': pm.height, 'd': 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()}
fleet = sorted({h for p in range(60) if 'AIRCRAFT ALLOCATION TABLE' in d[p].get_text() and 'Registration Number' in d[p].get_text() for h in re.findall(r'HL\d{4}', d[p].get_text())})
cover = d[0].get_text() + d[1].get_text() + d[2].get_text()
rev = re.search(r'REV (\d\d)\b', cover)[1]; issue = re.search(r'issue date (\d\d [A-Z]{3} \d\d)', cover)[1]
# 목록 대조
tabt = {m[2] for p in P for x in P[p] for m in [IDT.match(x[4])] if m and m[1] == 'TAB-TABT'}
rows = {i for i in tabt if any(at[i][1] < x[0] < at[i][1] + 32 and re.match(r'Refer to link', x[4], re.I) for x in L(at[i][0]))}
want = {i['tabt'] for i in S if i['k'] == 'TAB'}
if rows != want: bad.append(f'TAB 목록표와 다름: 요약 없음 {sorted(rows - want)} / 목록표에 없음 {sorted(want - rows)}')
oeb = sorted({int(n) for t in first for n in re.findall(r'^OEB(\d+) ', t)}); have = sorted(int(i['sys'][3:]) for i in S if i['k'] == 'OEB')
if oeb != have: bad.append(f'OEB가 다름: PDF {oeb} / 요약 {have}')
items = []
for i in S:
    n = f"{i['k']} {i['id']} {i['ko']}"
    if i['id'] not in at: bad.append(f'{n}: PDF에 없음'); continue
    p, y, m = at[i['id']]
    if (m[3], m[4]) != (i['ver'], i['dt']): bad.append(f'{n}: 판이 바뀜 {m[3]} / {m[4]} — 요약을 다시 확인')
    ac = appl(p, y) or appl(p, 90)
    if not ac: bad.append(f'{n}: 적용 기번을 읽지 못함'); continue
    a, t = head(p, y); im = []
    if i.get('pages'): im = [crop(q - 1, HEAD + 1, FOOT) for q in i['pages']]
    else:
        q = p
        while True:
            nx = next((x[0] for x in L(q) if IDT.match(x[4]) and (q > p or x[0] > y + 1)), None)
            c = crop(q, a if q == p else HEAD + 1, head(q, nx)[0] - 1 if nx else FOOT)
            if c: im.append(c)
            q += 1
            if nx or ref(L(q)) != ref(L(p)) or any('Intentionally left blank' in x[4] for x in L(q)): break
    items.append({'k': i['k'], 'id': i['id'], 'sys': i['sys'], 't': i.get('t') or t, 'ko': i['ko'], 'dt': m[4], 'ref': ref(L(p)), 'ac': None if ac == 'ALL' or set(ac) >= set(fleet) else ac, 's': i['s'], 'a': i['a'], 'im': [x for x in im if x],
                  **{k: i[k] for k in ('note', 'col') if i.get(k)}})
if not fleet: bad.append('항공기 표를 읽지 못함')
if bad: sys.exit('만들지 않음\n- ' + '\n- '.join(bad))
json.dump({'format': 'ofp-tab-v1', 'rev': rev, 'issue': issue, 'made': made, 'fleet': fleet, 'items': items}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for x in items: print(x['k'], x['sys'], '|', x['t'], '|', x['dt'], '|', x['ref'], '|', x['ac'] or 'ALL', '|', [(g['p'], g['h']) for g in x['im']])
print(rev, issue, len(fleet), fleet)
