"""Approve candidates: python3 scripts/photos_pick.py key=n key=otherkey:n ... (n is the number on the contact sheet)."""
import json,os,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));PK=R+'/data/photo_picks.json'
pool=json.load(open(R+'/data/pool.json'));pk=json.load(open(PK)) if os.path.exists(PK) else {}
for a in sys.argv[1:]:
    k,v=a.split('=');src,n=v.split(':') if ':' in v else (k,v);assert k in pool,k;pk[k]=pool[src]['c'][int(n)]
json.dump(dict(sorted(pk.items())),open(PK,'w'),ensure_ascii=False,indent=1);print(len(pk),'approved')
