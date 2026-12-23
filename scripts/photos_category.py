"""Candidates from named Commons categories, for subjects the articles did not cover.
Usage: photos_category.py key=Category name|Another ...  Adds up to 6 to data/pool.json and fetches thumbnails."""
import sys,os,json,re,hashlib,urllib.parse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import photos_find as P
want={a.split('=')[0]:a.split('=')[1].split('|') for a in sys.argv[1:]};files={}
for k,cs in want.items():
    for c in cs:
        d=P.api('commons.wikimedia.org',list='categorymembers',cmtitle='Category:'+c,cmtype='file',cmlimit=60)
        files.setdefault(k,[]).extend(x['title'] for x in d['query']['categorymembers'] if re.search(r'\.jpe?g$',x['title'],re.I))
info=P.details({f for v in files.values() for f in v[:60]});pool=json.load(open(P.PF));todo={}
for k,v in files.items():
    c=[x for _,x in sorted((info[f] for f in dict.fromkeys(v) if f in info),key=lambda y:-y[0])][:6]
    pool[k]=dict(c=c);print(k,len(c),flush=True)
    for x in c: todo[f"{P.R}/data/thumbs/{hashlib.sha1(x['title'].encode()).hexdigest()[:16]}.jpg"]=x
json.dump(pool,open(P.PF,'w'),ensure_ascii=False,indent=1)
def one(fx):
    if not os.path.exists(fx[0]): open(fx[0],'wb').write(P.get(fx[1]['thumb'],.25))
with ThreadPoolExecutor(3) as t: list(t.map(one,todo.items()))
print('done')
