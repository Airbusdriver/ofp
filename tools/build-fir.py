#!/usr/bin/env python3
"""FIR 경계 만들기: python3 tools/build-fir.py <vatspy-data-project 폴더>  (shapely 필요)
출처: https://github.com/vatsimnetwork/vatspy-data-project (CC BY-SA 4.0). 결과 mapdata/fir-vatspy.js도 CC BY-SA 4.0이다.
원본은 비행 시뮬레이션용이라 관제소(ACC)·하위 섹터가 섞여 있다. 실제 FIR 단위로 합치고, 겹치는 표시용 구역은 버린다.
경계는 한 번만 그리도록 선으로 모으고(점선이 겹치면 실선처럼 보인다), 이름은 따로 둔다."""
import json, subprocess, sys, pathlib
from shapely.geometry import shape, LineString, Point, Polygon
from shapely.ops import unary_union, linemerge, polylabel
from shapely.validation import make_valid

src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'mapdata' / 'fir-vatspy.js'
rev = subprocess.run(['git', '-C', str(src), 'log', '-1', '--format=%h %cs'], capture_output=True, text=True).stdout.strip()
base = {}
for f in json.loads((src / 'Boundaries.geojson').read_text())['features']:
    i = f['properties']['id']
    if '-' not in i: base.setdefault(i, []).append(make_valid(shape(f['geometry'])))
name = {}
for l in (src / 'VATSpy.dat').read_text(encoding='utf8', errors='ignore').splitlines():
    p = l.strip().split('|')
    if len(p) == 4: name.setdefault(p[3] or p[0], p[1]); name.setdefault(p[0], p[1])

# 실제 FIR이 아니거나 다른 구역을 덮는 표시용 구역
DROP = set('''ADR BAIRES GUY NAT UKR XVCL EDXX EGVV EGTL EGTM EGYP EIDW ENBD ENOS ENSV ESMM ESOS FASA FAMR FQMA HJJJ LECL LECP LLPT LLSC
LSAG LSAZ LTXX MMEX MMID MMTY MMZT NTTC NCRG NSFA OEJN OERD OERK RKDA SKCL SKMD CZZV
VAAH VABB VANP VEBN VECC VEGF VIAR VIJP VILK VIUX VOBG VOBL VOCI VOHS VOML VOMM VOTV WBGG'''.split())
# 여러 관제소로 나뉜 FIR → 실제 코드로 합친다. '-'가 붙은 것은 빼는 구역
MERGE = {
  'RJJJ': 'RJJJ RJDG RJBG RJTG', 'ZBPE': 'ZBAA ZBHH -ZHCC -ZSJN', 'ZSHA': 'ZSSS ZSAM ZSCN ZSOF ZSJN ZSQD', 'ZWUH': 'ZHHH ZHCC',
  'ZGZU': 'ZGGG ZGHA ZGNN -ZHHH', 'ZLHW': 'ZLLL ZLXY', 'ZPKM': 'ZPPP ZUGY ZUUU ZULS', 'ZYSH': 'ZYHB ZYTL ZYTX', 'ZWUQ': 'ZWWW', 'ZJSA': 'ZJSY',
  'NZZC': 'NZAA NZAR NZCB NZCK NZCS NZCT NZOH NZCM', 'NZZO': 'NZZO NZZT', 'DNKK': 'DNKK DNMM',
}
aus = [i for i in base if i[0] == 'Y' and len(i) == 4]
IND = {'YIND', 'YINE', 'YINS'}  # 인도양은 실제로 멜버른 FIR
MERGE['YMMM'] = ' '.join(i for i in aus if i in IND or name.get(i, '').startswith('Melbourne'))
MERGE['YBBB'] = ' '.join(i for i in aus if i not in MERGE['YMMM'].split())

one = lambda i: min(base[i], key=lambda g: g.area) if i in ('CZQM', 'CZQX') else unary_union(base[i])  # 캐나다 동부는 겹친 두 벌 중 나뉜 쪽
fir, used = {}, set()
for code, parts in MERGE.items():
    ps = [p for p in parts.split() if p in base or p[0] == '-']
    g = unary_union([one(p) for p in ps if p[0] != '-'])
    for p in ps:
        if p[0] == '-': g = g.difference(one(p[1:]))
    fir[code] = g; used.update(p for p in ps if p[0] != '-')
for i in base:
    if i not in DROP and i not in used and i not in fir: fir[i] = one(i)
# 남은 겹침은 작은 구역을 우선한다
done, seen = {}, []
for code, g in sorted(fir.items(), key=lambda kv: kv[1].area):
    near = [h for h in seen if h.intersects(g)]
    if near: g = g.difference(unary_union(near))
    g = unary_union([p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.buffer(-.03).area > 0])  # 가느다란 틈 제거
    if g.is_empty: continue
    done[code] = g; seen.append(g)

# 주인 없는 구멍(섬 주변 관제권 등)은 메운다
def fill(code, g):
    for p in getattr(g, 'geoms', [g]):
        for r in p.interiors:
            h = Polygon(r); o = unary_union([q for c, q in done.items() if c != code and q.intersects(h)])
            if h.area < 10 and h.intersection(o).area < h.area * .5: g = unary_union([g, h.buffer(.01)])
    return g
done = {c: fill(c, g) for c, g in done.items()}

def rings(g):
    if g.geom_type == 'Polygon': return [g.exterior, *g.interiors]
    return [r for p in getattr(g, 'geoms', []) for r in rings(p)]
edge = lambda a, b: (abs(a[0]) > 179.98 and abs(b[0]) > 179.98) or (abs(a[1]) > 89 and abs(b[1]) > 89)  # 날짜변경선·극점에서 잘린 자리는 경계가 아니다
# 이웃 구역은 같은 경계를 조금씩 다르게 그려 놓았다. 이미 그린 선에서 0.05° 안에 있는 부분은 다시 그리지 않는다
lines, drawn = [], []
for g in sorted(done.values(), key=lambda q: -q.area):
    for r in rings(g):
        if r.length < .3: continue
        c = [p[:2] for p in r.coords]
        l = unary_union([LineString([p, q]) for p, q in zip(c, c[1:]) if p != q and not edge(p, q)])
        near = [h for h in drawn if h.intersects(l)]
        if near: l = l.difference(unary_union(near))
        if l.is_empty: continue
        l = linemerge(l) if l.geom_type == 'MultiLineString' else l
        new = [q for q in getattr(l, 'geoms', [l]) if q.geom_type == 'LineString' and q.length > .12]
        lines += [q.simplify(.015) for q in new]; drawn += [q.buffer(.05, quad_segs=2) for q in new]
# 날짜변경선은 양쪽 FIR이 다를 때만 경계로 그린다
at = lambda x, y: next((c for c, g in done.items() if g.covers(Point(x, y))), None)
run = None
for n in range(-340, 341):
    y = n / 4; diff = (a := at(179.9, y)) != (b := at(-179.9, y)) and a and b
    if diff and run is None: run = y
    if not diff and run is not None:
        if y - run > .5: lines.append(LineString([(180, run), (180, y)]))
        run = None
def enc(l):
    q = [(round(x * 100), round(y * 100)) for x, y in l.coords]; o = list(q[0])
    for a, b in zip(q, q[1:]): o += [b[0] - a[0], b[1] - a[1]]
    return o
labels = []
for code, g in sorted(done.items()):
    p = max(getattr(g, 'geoms', [g]), key=lambda q: q.area)
    if p.geom_type != 'Polygon' or p.area < .5: continue
    c = polylabel(p, .1); R = p.boundary.distance(c); pts = [c]
    # 이름이 겹칠 때 쓸 다른 자리. 반드시 그 FIR 안쪽에서만 고른다
    x0, y0, x1, y1 = p.bounds; cand = [q for i in range(1, 16) for j in range(1, 16) if p.contains(q := Point(x0 + (x1 - x0) * i / 16, y0 + (y1 - y0) * j / 16)) and p.boundary.distance(q) > R * .45]
    while cand and len(pts) < 5:
        q = max(cand, key=lambda z: min(z.distance(k) for k in pts))
        if min(q.distance(k) for k in pts) < .8: break
        pts.append(q)
    labels.append({'n': code, 'c': [[round(q.x, 1), round(q.y, 1)] for q in pts]})
body = {'kind': 'fir', 'paths': [enc(l) for l in lines if len(l.coords) > 1], 'labels': labels}
out.write_text(f'''// fir — VATSIM vatspy-data-project {rev} (https://github.com/vatsimnetwork/vatspy-data-project)를 FIR 단위로 합치고 줄인 것 (tools/build-fir.py)
// 라이선스: CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). 비행 시뮬레이션용 자료라 실제 경계와 다를 수 있다. 참고용
export default {json.dumps(body, separators=(',', ':'))};
''')
print(f'FIR {len(done)}곳 · 선 {len(body["paths"])}개 · 점 {sum(len(p) // 2 for p in body["paths"])}개 · {out.stat().st_size // 1024}KB')
if '--dump' in sys.argv: import pickle; pickle.dump(done, open('/tmp/fir.pkl', 'wb'))
