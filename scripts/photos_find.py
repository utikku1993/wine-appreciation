"""Collect openly licensed photo candidates from the Wikipedia articles named in data/photo_sources.txt.
Asks for 50 at a time, because Wikimedia limits the number of requests. Resumable: writes data/pool.json and data/thumbs/."""
import json,os,re,hashlib,html,time,random,threading,sys,urllib.request,urllib.parse,urllib.error
from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));PF=R+'/data/pool.json';N=8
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
def api(host,**p):
    d=json.loads(get(f'https://{host}/w/api.php?'+urllib.parse.urlencode(dict(action='query',format='json',maxlag=5,**p)),1.2))
    if 'error' in d: raise RuntimeError(d['error'].get('code'))
    return d
def chunks(l,n): return [l[i:i+n] for i in range(0,len(l),n)]
def article_files(names):
    """{article: [File:...]} for many articles, 50 to a request."""
    out={}
    for b in chunks(sorted(names),50):
        cont={};alias={}
        while True:
            d=api('en.wikipedia.org',titles='|'.join(b),prop='images',imlimit=500,redirects=1,**cont);q=d['query']
            alias|={x['to']:x['from'] for k in('redirects','normalized') for x in q.get(k,[])}
            for x in q['pages'].values(): out.setdefault(x['title'],[]).extend(f['title'] for f in x.get('images',[]) if re.search(r'\.jpe?g$',f['title'],re.I))
            if 'continue' not in d: break
            cont=d['continue']
        for to,fr in alias.items(): out.setdefault(fr,out.get(to,[]))
    return out
def details(files):
    out={}
    for b in chunks(sorted(files),50):
        d=api('commons.wikimedia.org',titles='|'.join(b),prop='imageinfo',iiprop='url|extmetadata|mime|size',iiurlwidth=330,iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|Categories')['query']
        for x in d['pages'].values():
            if 'imageinfo' not in x: continue
            i=x['imageinfo'][0];m=i.get('extmetadata',{});t=lambda k:re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',str(m.get(k,{}).get('value',''))))).strip()
            if i['width']<900 or not .7<i['width']/i['height']<2.6 or not re.match(r'CC|Public|No restr',t('LicenseShortName')) or SKIP.search(x['title']): continue
            c=t('Categories').lower();s=3*('quality images' in c)+4*('featured pictures' in c)+(i['width']/i['height']>1.1)+min(i['width'],4000)/4000
            out[x['title']]=(s,dict(title=x['title'],thumb=i['thumburl'],page=i['descriptionurl'],lic=t('LicenseShortName'),licurl=m.get('LicenseUrl',{}).get('value',''),by=t('Artist')[:80] or 'Unknown'))
    return out
def main():
    pool=json.load(open(PF)) if os.path.exists(PF) else {};lock=threading.Lock()
    lines=[l for l in open(R+'/data/photo_sources.txt',encoding='utf-8').read().split('\n') if l]
    src={l.split('|')[0]:[x[2:] for x in l.split('|')[1:]] for l in lines}   # category names are often article names too
    if '--thumbs' not in sys.argv:
        af=article_files({n for v in src.values() for n in v});print('articles',len(af),'files',len({f for v in af.values() for f in v}),flush=True)
        info=details({f for v in af.values() for f in v})
        for k,v in src.items():
            c={x['title']:(9,x) for x in pool.get(k,{}).get('c',[])}
            for n in v:
                for f in af.get(n,[]):
                    if f in info: c.setdefault(f,info[f])
            pool[k]=dict(c=[x for _,x in sorted(c.values(),key=lambda y:-y[0])][:N])
        json.dump(pool,open(PF,'w'),ensure_ascii=False,indent=1)
        print('few:',[k for k,v in pool.items() if len(v['c'])<2],flush=True)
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
