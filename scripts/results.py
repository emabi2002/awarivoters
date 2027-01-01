import requests,io,openpyxl,bs4
url='https://pngelections.devpolicy.org/datasets/'
def get(u):
 r=requests.get(u,timeout=45)
 r.raise_for_status()
 return r
links=[a['href'] for a in bs4.BeautifulSoup(get(url).content,'html.parser').select('a[href]') if '.xls' in a['href'].lower()]
print(links)
book=openpyxl.load_workbook(io.BytesIO(get(links[-1]).content),read_only=True,data_only=True)
from collections import Counter
import json
rows=[r for r in book['data'].values if r[1]==2022]
print('SETS',Counter((r[3],r[4],r[6],r[12],r[2]) for r in rows))
print('SAMPLE',rows[0])
print('SEATS',sorted(set(r[10] for r in rows)))
for r in rows:
 if r[12]==1 and r[3]=='G':print('ANU='+json.dumps([r[i] for i in [8,10,6,15,16,17,18,21,30,37,2,4]],default=str))
