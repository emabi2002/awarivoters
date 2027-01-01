import requests,io,openpyxl,bs4
url='https://pngelections.devpolicy.org/datasets/'
def get(u):
 r=requests.get(u,timeout=45)
 r.raise_for_status()
 return r
links=[a['href'] for a in bs4.BeautifulSoup(get(url).content,'html.parser').select('a[href]') if '.xls' in a['href'].lower()]
print(links)
book=openpyxl.load_workbook(io.BytesIO(get(links[-1]).content),read_only=True,data_only=True)
for s in book:
 print('SHEET',s.title,s.max_row,s.max_column)
 for i,row in enumerate(s.values):
  if i<3 or '2022' in str(row[:6]):
   print(str(row)[:1100])
   if i>=3:break
  if i>60000:break
