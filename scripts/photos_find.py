"""Collect openly licensed photo candidates from Commons categories (c:) and Wikipedia articles (w:) in data/photo_sources.txt.
Uses plain listings, not the search service, which is often too busy. Resumable: writes data/pool.json and data/thumbs/."""
import json,os,re,hashlib,html,time,random,threading,sys,urllib.request,urllib.parse,urllib.error
from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));PF=R+'/data/pool.json';N=5
UA={'User-Agent':'photo-collector/1.0'}
gate=threading.Lock();until=[0.0]
def get(u,gap=.15):
    """Polite fetch: requests start at least `gap` apart, and a refusal pauses every worker for as long as the server asks."""
    for n in range(8):
        with gate:
            time.sleep(max(0,until[0]-time.time()));until[0]=time.time()+gap
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30).read()
        except urllib.error.HTTPError as e:
            if e.code not in(429,500,502,503): raise
            w=min(60,int(e.headers.get('retry-after') or 0) or 2*(n+1));print(e.code,'wait',w,flush=True)
            with gate: until[0]=max(until[0],time.time()+w)
        except OSError: pass
    raise RuntimeError('gave up')
SKIP=re.compile(r'map|carte|karte|label|logo|diagram|chart|poster|painting|stamp|1[5-8]\d\d|ampelograph|viala|drawing|coat of arms|étiquette|herbar|geograph\.org',re.I)
def listing(src):
    kind,name=src.split(':',1)
    p=dict(action='query',format='json',prop='imageinfo',iiprop='url|extmetadata|mime|size',iiurlwidth=330,iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|Categories')
    if kind=='c': host='commons.wikimedia.org';p|=dict(generator='categorymembers',gcmtitle='Category:'+name,gcmtype='file',gcmlimit=50)
    else: host='en.wikipedia.org';p|=dict(generator='images',titles=name,gimlimit=50,redirects=1)
    d=json.loads(get(f'https://{host}/w/api.php?'+urllib.parse.urlencode(p)));out=[]
    if 'error' in d: raise RuntimeError(d['error'].get('code'))
    for x in d.get('query',{}).get('pages',{}).values():
        if 'imageinfo' not in x: continue
        i=x['imageinfo'][0];m=i.get('extmetadata',{});t=lambda k:re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',str(m.get(k,{}).get('value',''))))).strip()
        if i['mime']!='image/jpeg' or i['width']<1000 or not .8<i['width']/i['height']<2.4 or not re.match(r'CC|Public|No restr',t('LicenseShortName')) or SKIP.search(x['title']) or 'commons' not in i['descriptionurl']: continue
        c=t('Categories').lower();land=i['width']/i['height']>1.1
        s=3*('quality images' in c)+4*('featured pictures' in c)+land+(kind=='w')*1.2+min(i['width'],4000)/4000+random.Random(x['title']).random()
        out.append((s,dict(title=x['title'],thumb=i['thumburl'],page=i['descriptionurl'],lic=t('LicenseShortName'),licurl=m.get('LicenseUrl',{}).get('value',''),by=t('Artist')[:80] or 'Unknown')))
    return out
def main():
    pool=json.load(open(PF)) if os.path.exists(PF) else {};lock=threading.Lock()
    def dump(): json.dump(pool,open(PF,'w'),ensure_ascii=False,indent=1)
    def one(l):
        k,*src=l.split('|');c={};bad=False
        for s in src:
            try:
                for sc,x in listing(s): c.setdefault(x['title'],(sc,x))
            except Exception as e: bad=True;print('fail',k,s,str(e)[:60],flush=True)
            if len(c)>=14: break
        if bad and len(c)<3: return   # left out, so a rerun tries again
        with lock: pool[k]=dict(q=l,c=[x for _,x in sorted(c.values(),key=lambda y:-y[0])][:N]);dump()
        if len(c)<3: print('few',k,len(c),flush=True)
    lines=[l for l in open(R+'/data/photo_sources.txt',encoding='utf-8').read().split('\n') if l]
    with ThreadPoolExecutor(3) as t: list(t.map(one,[l for l in lines if pool.get(l.split('|')[0],{}).get('q')!=l]))
    print('listed',len(pool),'of',len(lines),flush=True)
    path=lambda x:f"{R}/data/thumbs/{hashlib.sha1(x['title'].encode()).hexdigest()[:16]}.jpg"   # by title: shared photos download once
    def thumb(x):
        try:
            b=get(x['thumb'],.25);open(path(x),'wb').write(b)
        except Exception as e: print('thumb',x['title'][:50],str(e)[:60],flush=True)
    # first choices of every subject come first, so a partial run is already useful
    todo={path(v['c'][n]):v['c'][n] for n in range(N) for v in pool.values() if n<len(v['c'])}
    with ThreadPoolExecutor(3) as t: list(t.map(thumb,[x for f,x in todo.items() if not os.path.exists(f)]))
    print('thumbs',sum(map(os.path.exists,todo)),'of',len(todo),flush=True)
if __name__=='__main__': main()
