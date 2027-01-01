import requests,bs4,urllib.parse as up
root='https://results.pngec.picl.co.uk/'
def get(u):
 r=requests.get(u,timeout=25);r.raise_for_status()
 return bs4.BeautifulSoup(r.content,'html.parser')
def show(u):
 s=get(u)
 print('PAGE',u,s.title.get_text(strip=True),[(a.get_text(strip=True),a['href']) for a in s.select('a[href]')][:16])
 for t in s.select('table'):
  print('TABLE',t.get('id'),[r.get_text('|',strip=True) for r in t.select('tr')[:2]])
 return s
u=root+'121/Election-121.html'
for n in ['TARI','PORI',None]:
 s=show(u)
 if n:u=up.urljoin(u,next(a['href'] for a in s.select('a[href]') if a.get_text(strip=True)==n))
show(root)
