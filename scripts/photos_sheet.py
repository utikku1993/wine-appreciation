"""Contact sheets of downloaded candidates, for choosing by eye: data/sheets/N.jpg. One row per subject."""
import json,os,sys,hashlib
from PIL import Image,ImageDraw
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));os.makedirs(R+'/data/sheets',exist_ok=True)
pool=json.load(open(R+'/data/pool.json'));f=lambda x:f"{R}/data/thumbs/{hashlib.sha1(x['title'].encode()).hexdigest()[:16]}.jpg"
pk=R+'/data/photo_picks.json';done=json.load(open(pk)) if os.path.exists(pk) else {}
rows=[(k,[(n,x) for n,x in enumerate(v['c']) if os.path.exists(f(x))]) for k,v in pool.items() if k not in done];rows=[r for r in rows if r[1]]
W,H,C,PER=190,143,8,20
for s in range(0,len(rows),PER):
    b=rows[s:s+PER];im=Image.new('RGB',(W*C//1,(H+16)*len(b)),'white');d=ImageDraw.Draw(im)
    for r,(k,c) in enumerate(b):
        y=r*(H+16);d.text((4,y+2),k,fill='red')
        for n,x in c:
            t=Image.open(f(x)).convert('RGB');t.thumbnail((W-4,H));im.paste(t,(n*W,y+16));d.rectangle((n*W,y+16,n*W+12,y+28),fill='black');d.text((n*W+3,y+16),str(n),fill='white')
    im.save(f'{R}/data/sheets/{s//PER}.jpg',quality=85)
print(len(rows),'subjects waiting;',(len(rows)+PER-1)//PER,'sheets; none yet:',[k for k,v in pool.items() if k not in done and not any(os.path.exists(f(x)) for x in v['c'])])
