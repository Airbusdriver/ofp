#!/usr/bin/env python3
"""나라별 번역 글(CC.txt)을 *_jepp.json에 넣는다. 번역도 회사 매뉴얼 내용이므로 글과 결과를 이 공개 저장소에 올리지 않는다.
원문 토막 보기: python3 tools/jepp-mkko.py <자료_jepp.json> --show CC
검사:          python3 tools/jepp-mkko.py <자료_jepp.json> <번역 폴더> [CC …]
넣기:          python3 tools/jepp-mkko.py <자료_jepp.json> <번역 폴더> --out=<결과_jepp.json> --made=YYYY-MM-DD   (문제가 없는 나라만 들어간다)
글 형식: '# 주제' / '5 글' '5+6 글'(원문 토막 번호), 앞에 ! 의무 · ? 권고 · t 표(숫자 대조 안 함) / '- 아래 항목'
        '~ 7' required 등이 규정이 아닌 토막 / 'x 7 8-9' 머리글이라 옮기지 않는 토막
        '@쪽 이름| 글' 글이 뽑히지 않은 쪽(그림만). 자동으로 대조하지 못하므로 쪽 그림과 직접 맞춰 본다
빠진 토막·숫자, 의무/권고 표시가 맞지 않으면 '문제', 코드가 안 보이면 '(확인)'으로 알린다."""
import glob,json,os,re,sys
D={}
MUST=r'\bshall\b|\bmust\b|\bno person may\b|\brequired\b|\bprohibited\b'; REC=r'\bshould\b|\brecommended\b(?! practices)|\brequested to\b'
HEAD=re.compile(r'^(JEPPESEN|©.*JEPPESEN.*|.*ALL RIGHTS RESERVED.*|AIR TRAFFIC CONTROL|EMERGENCY|\d{1,2} [A-Z]{3} \d\d|[A-Z ,&]+-\d+|Eff .*|\d{1,3})$')
def blocks(cc):
    out=[]
    for p in D['states'][cc]['pages']:
        for para in re.split(r'\n\s*\n',p['t']):
            ls=[l.strip() for l in para.split('\n') if l.strip()]
            t=' '.join(ls)
            if not t: continue
            parts=[t]
            if re.search(MUST,t,re.I) and re.search(REC,t,re.I) or len(t)>900:
                parts=re.split(r'(?<=[.;:])\s+(?=[A-Z(•–-])',t)
                m=[]
                for x in parts:
                    lv=lambda s:(bool(re.search(MUST,s,re.I)),bool(re.search(REC,s,re.I)))
                    if m and len(m[-1])+len(x)<700:
                        a=lv(m[-1]+' '+x)
                        if not(a[0] and a[1]): m[-1]+=' '+x; continue
                    m.append(x)
                parts=m
            for x in parts: out.append((p['l'],x))
    return out
AUTO=re.compile(r'^(\d{1,2} [A-Z]{3} \d\d( Eff.*)?|AIR TRAFFIC CONTROL( \d.*)?|EMERGENCY|JEPPESEN|Eff .*|©.*RESERVED\.?|[A-Z][A-Z ,&.()\'-]*(?:of)?-\s?\d+|.{0,60} - (RULES AND PROCEDURES|ICAO DIFFERENCES.*|NATIONAL REGULATIONS AND REQUIREMENTS|STATE RULES AND PROCEDURES)|\d{1,3}|\|)$')
DROP={'NOTE','COMPLIANT','ANNEX','AND','THE','FOR','WITH','GENERAL','JEPPESEN','ALL','RIGHTS','RESERVED','AIR','TRAFFIC','CONTROL','RULES','PROCEDURES','FROM','ICAO','OF','NOT','ANY'}
def words(q): return {w for w in re.findall(r'\b[A-Z][A-Z0-9]{2,}\b',q)}
def build(cc,at,src):
    B=blocks(cc); txt=open(f'{src}/{cc}.txt',encoding='utf-8').read().split('\n'); secs=[]; bad=[]; used={}; skip=set(); nolv=set()
    EMPTY={p['l'] for p in D['states'][cc]['pages'] if not p['t'].strip()}; seen=set()
    for n,l in enumerate(txt,1):
        l=l.rstrip()
        if not l: continue
        if l[0]=='#': secs.append({'h':l[1:].strip(),'i':[]}); continue
        if l.startswith('- '): secs[-1]['i'][-1].setdefault('s',[]).append(l[2:].strip()); continue
        if l.startswith('~ '): nolv|={int(z) for z in l[2:].split()}; continue
        if l.startswith('x '):
            for a in l[2:].split():
                p=[int(z) for z in a.split('-')]; skip|=set(range(p[0],p[-1]+1))
            continue
        m=re.match(r'([!?]?)@([^|]+)\| ?(.+)$',l)  # 글이 뽑히지 않은 쪽(그림만): 쪽 그림을 보고 옮긴다
        if m:
            if m[2] not in EMPTY: bad.append(f'{cc} {n}줄 글이 있는 쪽이거나 없는 쪽: {m[2]}'); continue
            x={'t':m[3].strip(),'src':[[m[2],'']]}; seen.add(m[2])
            if m[1]: x['lv']='M' if m[1]=='!' else 'R'; x['w']='shall' if m[1]=='!' else 'should'
            secs[-1]['i'].append(x); continue
        m=re.match(r'([!?t]*)([\d+]+) (.+)$',l)
        if not m: bad.append(f'{cc} {n}줄 형식: {l[:40]}'); continue
        ids=[int(z) for z in m[2].split('+')]
        if max(ids)>len(B): bad.append(f'{cc} {n}줄 없는 토막'); continue
        x={'t':m[3].strip(),'src':[list(B[i-1]) for i in ids]}
        lv='M' if '!' in m[1] else 'R' if '?' in m[1] else ''
        q=' '.join(B[i-1][1] for i in ids)
        if lv:
            w=re.search(MUST if lv=='M' else REC,q,re.I)
            if not w: bad.append(f'{cc} {n}줄: 원문에 의무/권고 낱말 없음')
            else: x['lv']=lv; x['w']=w[0].lower()
        secs[-1]['i'].append(x)
        for i in ids: used.setdefault(i,[]).append((x,'t' in m[1],lv,secs[-1]['h']))
    for i,(l,q) in enumerate(B,1):
        q=re.sub(r'©.*?(?:RESERVED\.|$)','',q).strip()
        if not q: continue
        if AUTO.match(q): continue
        if i in skip:
            if i in used: bad.append(f'{cc} {i} 건너뜀인데 번역 있음')
            continue
        if i not in used: bad.append(f'{cc} {i} 빠짐: {q[:70]}'); continue
        U=used[i]; ko=' '.join([h+' '+x['t']+' '+' '.join(x.get('s',[])) for x,_,_,h in U])
        if any(t for _,t,_,_ in U): continue
        N=lambda s:{n.strip('.,–-').replace(',','') for n in re.findall(r'\d[\d.,]*',s)}
        d=N(q)-N(ko)-{a+b for a,b in re.findall(r'(\d+)-(\d+)',ko)}  # 줄 끝에서 '-'가 빠진 0430-2120
        if d: bad.append(f'{cc} {i} 숫자 {sorted(d)}')
        c={w for w in words(q) if re.search(r'\d',w) or len(w)<=5}-words(ko)-DROP
        c={w for w in c if w not in ko}
        if c: warn.append(f'{cc} {i} 코드 {sorted(c)}')
        if i in nolv: continue
        L={v for _,_,v,_ in U}
        if re.search(MUST,q,re.I) and 'M' not in L: bad.append(f'{cc} {i} 의무 표시 없음: {re.search(MUST,q,re.I)[0]}')
        if re.search(REC,q,re.I) and 'R' not in L: bad.append(f'{cc} {i} 권고 표시 없음: {re.search(REC,q,re.I)[0]}')
    for l in EMPTY-seen: bad.append(f'{cc} {l} 글이 없는 쪽 — 그림을 보고 @로 옮길 것')
    return {'at':at,'pages':{p['l']:p['t'] for p in D['states'][cc]['pages']},'secs':secs},bad
warn=[]
if __name__=='__main__':
    arg=[a for a in sys.argv[1:] if not a.startswith('--') or a=='--show']; opt=dict(a[2:].split('=',1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
    D.update(json.load(open(arg[0],encoding='utf-8')))
    if arg[1]=='--show':
        last=''
        for i,(l,t) in enumerate(blocks(arg[2]),1):
            if l!=last: print('##',l); last=l
            print(i,t)
        sys.exit()
    if 'out' in opt and 'made' not in opt: sys.exit('--made=YYYY-MM-DD가 필요합니다')
    ok=0; ng=0
    for cc in arg[2:] or sorted(os.path.basename(f)[:2] for f in glob.glob(arg[1]+'/??.txt')):
        k,bad=build(cc,opt.get('made',''),arg[1]); ng+=bool(bad)
        print(cc,len(k['secs']),'주제',sum(len(s['i']) for s in k['secs']),'항목','문제',len(bad))
        for b in bad: print('  ',b)
        if not bad: D['states'][cc]['ko']=k; ok+=1
    for w in warn: print('  (확인)',w)
    if 'out' in opt: json.dump(D,open(opt['out'],'w',encoding='utf-8'),ensure_ascii=False); print('저장',ok,'개국')
    sys.exit(1 if ng else 0)
