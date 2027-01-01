import requests,bs4,urllib.parse as up
root='https://results.pngec.picl.co.uk/'
def get(u):
 r=requests.get(u,timeout=25);r.raise_for_status()
 return bs4.BeautifulSoup(r.content,'html.parser')
import json,re,concurrent.futures as cf,time,threading
def parse(t):
 return [[c.get_text(' ',strip=True) for c in r.select('td')] for r in t.select('tr') if r.select('td')]
def number(n):
 n=n.replace(',','').strip()
 return int(n) if n.isdigit() else None
def links(t):
 return [(a.get_text(' ',strip=True),a['href']) for a in t.select('a[href]')] if t else []
def fetch(job):
 p,seat,d,l,u=job
 assert u.startswith(root)
 for attempt in range(3):
  try:
   time.sleep(.22)
   s=get(u);break
  except Exception:
   if attempt==2:return job,[],[],None,'error'
   time.sleep(2)
 more=[]
 for name,path in links(s.select_one('table#pp')):
  url=up.urljoin(u,path)
  if 'District-' in path:more.append((p,seat,name,'',url))
  elif 'LLG-' in path:more.append((p,seat,d or seat.removesuffix(' OPEN'),name,url))
  else:print('OTHER',path)
 t=s.select_one('table#fp')
 rows=parse(t) if t else []
 formal=next((number(r[-2]) for r in rows if r[0].lower()=='formal'),None)
 data=[(r[0],r[1],number(r[2])) for r in rows if len(r)==4 and r[0].lower() not in ['total','formal','informal'] and number(r[2])!=None]
 status='ok' if data and formal and sum(r[2] for r in data)==formal else 'check'
 return job,more,data,formal,status
start=get(root).select_one('#progressofSeats')
jobs=[(row[1],row[0],'','',up.urljoin(root,a['href'])) for row,tr in [([c.get_text(' ',strip=True) for c in tr.select('td')],tr) for tr in start.select('tr')] for a in tr.select('td:first-child a[href]')]
print('START',len(jobs),jobs[:2],flush=True)
seen=set()
with cf.ThreadPoolExecutor(6) as pool:
 while jobs:
  nextjobs=[]
  for job,more,data,formal,status in pool.map(fetch,jobs):
   p,seat,d,l,u=job
   if u in seen:continue
   seen.add(u);nextjobs.extend(more)
   print('RESULT='+json.dumps([p,seat,d,l,u[len(root):],formal,data,status],separators=(',',':')),flush=True)
  print('LEVEL',len(seen),len(nextjobs),flush=True)
  jobs=nextjobs
