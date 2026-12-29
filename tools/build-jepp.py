#!/usr/bin/env python3
"""회사 매뉴얼 PDF(Jeppesen 일반 규정편) → AIP 탭에 함께 보여 줄 자료 파일(*_jepp.json).
사용: python3 tools/build-jepp.py <PDF> <대조표.json> <이름>_jepp.json --made=YYYY-MM-DD
필요: poppler(pdftotext·pdftoppm), pypdf, Pillow
회사 자료가 담기므로 PDF·대조표·결과 파일은 이 공개 저장소에 올리지 않는다.
대조표의 인용문(j.q)이 PDF의 그 쪽에 글자 그대로 없으면 아무것도 쓰지 않는다."""
import base64, io, json, re, subprocess, sys, tempfile, glob
import pypdf
from PIL import Image

# 책갈피의 나라 이름 → (코드, 한국어, ICAO 앞 글자). 코드는 aip-cards의 cc와 같게 쓴다
ST = {'ARMENIA': ('AM', '아르메니아', 'UD'), 'AUSTRALIA': ('AU', '호주', 'Y'), 'AUSTRIA': ('AT', '오스트리아', 'LO'), 'AZERBAIJAN': ('AZ', '아제르바이잔', 'UB'), 'BANGLADESH': ('BD', '방글라데시', 'VG'), 'BELGIUM & LUX': ('BE', '벨기에·룩셈부르크', 'EB EL'), 'BELGIUM & LUXEMBOURG': ('BE', '벨기에·룩셈부르크', 'EB EL'), 'BHUTAN': ('BT', '부탄', 'VQ'), 'CAMBODIA': ('KH', '캄보디아', 'VD'), 'CHINA, PR OF': ('CN', '중국', 'ZB ZG ZH ZJ ZL ZP ZS ZU ZW ZY'), 'CZECHIA': ('CZ', '체코', 'LK'), 'EGYPT': ('EG', '이집트', 'HE'), 'ETHIOPIA': ('ET', '에티오피아', 'HA'), 'FRANCE': ('FR', '프랑스', 'LF'), 'GEORGIA': ('GE', '조지아', 'UG'), 'GERMANY': ('DE', '독일', 'ED ET'), 'GREECE': ('GR', '그리스', 'LG'), 'HONG KONG,CHINA': ('HK', '홍콩', 'VH'), 'HUNGARY': ('HU', '헝가리', 'LH'), 'INDIA': ('IN', '인도', 'VA VE VI VO'), 'INDONESIA': ('ID', '인도네시아', 'WA WI WQ WR'), 'IRAN': ('IR', '이란', 'OI'), 'IRAQ': ('IQ', '이라크', 'OR'), 'ISRAEL': ('IL', '이스라엘', 'LL'), 'ITALY': ('IT', '이탈리아', 'LI'), 'JAPAN': ('JP', '일본', 'RJ RO'), 'KAZAKHSTAN': ('KZ', '카자흐스탄', 'UA'), 'KENYA': ('KE', '케냐', 'HK'), 'KOREA,DPR': ('KP', '북한', 'ZK'), 'KOREA,REP': ('KR', '한국', 'RK'), 'KOREA REP': ('KR', '한국', 'RK'), 'KYRGYZSTAN': ('KG', '키르기스스탄', 'UC'), 'LEBANON': ('LB', '레바논', 'OL'), 'LITHUANIA': ('LT', '리투아니아', 'EY'), 'MALAYSIA': ('MY', '말레이시아', 'WBG WBK WM'), 'MOLDOVA': ('MD', '몰도바', 'LU'), 'MONGOLIA': ('MN', '몽골', 'ZM'), 'MYANMAR': ('MM', '미얀마', 'VY'), 'NETHERLANDS': ('NL', '네덜란드', 'EH'), 'OMAN': ('OM', '오만', 'OO'), 'PAKISTAN': ('PK', '파키스탄', 'OP'), 'PAPUA NEW GUINEA': ('PG', '파푸아뉴기니', 'AY'), 'PHILIPPINES': ('PH', '필리핀', 'RP'), 'POLAND': ('PL', '폴란드', 'EP'), 'PORTUGAL': ('PT', '포르투갈', 'LP'), 'ROMANIA': ('RO', '루마니아', 'LR'), 'RUSSIA': ('RU', '러시아', 'UE UH UI UL UM UN UO UR US UU UW'), 'SAUDI ARABIA': ('SA', '사우디아라비아', 'OE'), 'SINGAPORE': ('SG', '싱가포르', 'WS'), 'SLOVAKIA': ('SK', '슬로바키아', 'LZ'), 'SOUTH SUDAN': ('SS', '남수단', 'HJ'), 'SPAIN': ('ES', '스페인', 'LE GC GE'), 'SUDAN': ('SD', '수단', 'HS'), 'SWEDEN': ('SE', '스웨덴', 'ES'), 'TAIWAN': ('TW', '대만', 'RC'), 'THAILAND': ('TH', '태국', 'VT'), 'TURKIYE': ('TR', '튀르키예', 'LT'), 'TURKMENISTAN': ('TM', '투르크메니스탄', 'UTA'), 'UAE': ('AE', '아랍에미리트', 'OM'), 'UGANDA': ('UG', '우간다', 'HU'), 'UKRAINE': ('UA', '우크라이나', 'UK'), 'UNITED KINGDOM': ('GB', '영국', 'EG'), 'UNITED STATES': ('US', '미국', 'K PA PF PH PO PP'), 'US PAC TERRITORIES': ('PU', '미국 태평양 지역', 'PG PM PW NS'), 'UZBEKISTAN': ('UZ', '우즈베키스탄', 'UTF UTN UTS UTT'), 'VIETNAM': ('VN', '베트남', 'VV')}
IMG = {'KR', 'JP', 'CN', 'HK', 'TW'}  # 표가 글자로는 흐트러지므로 자주 가는 나라는 쪽 그림도 넣는다
M = 'JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC'
norm = lambda s: re.sub(r'[\s\-\u00ad•*]+', '', s).lower()


def header(t):
    h = '\n'.join([l for l in t.splitlines() if l.strip()][:8])
    e = re.search(rf'\bEff\b[\s\S]{{0,25}}?(\d{{1,2}} (?:{M}))\b(?! \d\d)', h, re.I)
    d = re.search(rf'\b(\d{{1,2}} (?:{M}) \d\d)(?!\d)', h)
    return (d.group(1) if d else ''), (e.group(1).upper() if e else '')


def clean(t):  # 글자는 그대로 두고 단 너비 때문에 끊긴 줄만 잇는다
    t = re.sub(r'q\$[iz]\s*', '', t).replace('\f', ''); t = re.sub(r'\n{3,}', '\n\n', t)
    return re.sub(r'(?<=[^\n]{28})\n(?=[a-z(])', ' ', t).strip()


def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; made = next((x[7:] for x in sys.argv if x.startswith('--made=')), '')
    if len(a) != 3 or not re.fullmatch(r'\d{4}-\d\d-\d\d', made) or not a[2].endswith('_jepp.json'): sys.exit(__doc__)
    pdf, spec, out = a; cmp = json.load(open(spec, encoding='utf-8')); r = pypdf.PdfReader(pdf); marks = {}
    def walk(l):
        for x in l:
            if isinstance(x, list): walk(x)
            else:
                p = r.get_destination_page_number(x)
                if p is not None and p >= 0: marks.setdefault(p + 1, x.title)
    walk(r.outline); states = {}; img = {}; bad = []; miss = set()
    for p, title in sorted(marks.items()):
        m = re.fullmatch(r'(ATC|EMERGENCY) ?([A-Z][A-Z ,&]+?)\s*-?\s*(\d+)', title.strip())
        if not m or re.search(r' (CH|EE|FE|ME|NP|AT|E|P)-\d+$', title): continue  # 지역 공통 편
        if m.group(2) not in ST:
            miss.add(title); continue
        cc, name, pre = ST[m.group(2)]; t = subprocess.run(['pdftotext', '-f', str(p), '-l', str(p), pdf, '-'], capture_output=True, text=True, check=True).stdout
        broken = 'JEPPESEN' not in t  # 글꼴 문제로 글자를 읽을 수 없는 쪽: 깨진 글자 대신 그림만 넣는다
        d, e = header(t); s = states.setdefault(cc, {'name': name, 'prefix': pre.split(), 'pages': [], 'cmp': []})
        s['pages'].append({'p': p, 'l': ('비상 ' if m.group(1) == 'EMERGENCY' else 'ATC ') + m.group(2) + '-' + m.group(3), 'd': d, 'e': e, 't': '' if broken else clean(t)})
        if cc in IMG or broken:
            with tempfile.TemporaryDirectory() as w:
                subprocess.run(['pdftoppm', '-f', str(p), '-l', str(p), '-r', '150', '-gray', '-png', pdf, w + '/p'], check=True)
                b = io.BytesIO(); Image.open(glob.glob(w + '/p*.png')[0]).convert('L').quantize(8).save(b, 'PNG', optimize=True)
            img[str(p)] = base64.b64encode(b.getvalue()).decode()
    for cc, rows in cmp['states'].items():
        for x in rows:
            assert x['st'] in ('same', 'diff', 'aip', 'jepp'), x
            if x['st'] != 'aip':
                pg = next((q for q in states[cc]['pages'] if q['p'] == x['j']['p']), None)
                for l in x['j']['q'].split('\n'):
                    if not pg or norm(l) not in norm(pg['t']): bad.append(f"{cc} 「{x['k']}」 {x['j']['p']}쪽에 없음: {l}")
            states[cc]['cmp'].append(x)
    if bad: sys.exit('중단 — 원문과 맞지 않음:\n' + '\n'.join(bad))
    for x in sorted(miss): print('나라로 읽지 않은 책갈피:', x)
    for cc, s in states.items():
        for q in s['pages']:
            if not q['d'] or len(q['t']) < 60: print('확인:', cc, q['p'], q['l'], '개정일 없음' if not q['d'] else '', '글자를 읽지 못해 그림만 넣음' if not q['t'] else '')
    json.dump({'format': 'jepp-rules-v1', 'src': cmp['src'], 'made': made, 'cmpAt': cmp['at'], 'states': states, 'img': img}, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
    print(len(states), '개국', sum(len(s['pages']) for s in states.values()), '쪽, 그림', len(img), '쪽, 대조', sum(len(s['cmp']) for s in states.values()), '건')


main()
