import requests,re,json
s=requests.get('https://pngelections.devpolicy.org/electorate-maps/',timeout=30).text
print(re.findall(r'https://ausnatuni.maps.arcgis.com/[^"<> ]+',s)[:4])
for id in set(re.findall(r'[a-f0-9]{32}',s)):
 if id not in ''.join(re.findall(r'https://ausnatuni.maps.arcgis.com/[^"<> ]+',s)):continue
 r=requests.get('https://www.arcgis.com/sharing/rest/content/items/'+id+'/data?f=json',timeout=30).json()
 key=r['map']['itemId'];print('WEBMAP',key)
 data=requests.get('https://www.arcgis.com/sharing/rest/content/items/'+key+'/data?f=json',timeout=40).json()
 for a in data['operationalLayers']:
  print('LAYER',a.get('title'),a.get('url'),a.keys())
  u=a.get('url')
  if not u or 'arcgisonline' in u or '/query' in u:continue
  meta=requests.get(u+'?f=json',timeout=30).json()
  print('META',str(meta.get('copyrightText')),str(meta.get('fields'))[:500])
  if not ('FeatureServer' in u or 'MapServer' in u):continue
  if not meta.get('fields'):continue
  r=requests.get(u+'/query',params=dict(where='1=1',outFields='*',outSR=4326,f='geojson',maxAllowableOffset=.002),timeout=80).json()
  print('ROWS',len(r.get('features',[])),str(r)[:350])
  if len(r.get('features',[])) in range(89,130):
   for f in r['features']:
    print('DIST='+json.dumps([f['properties'],f['geometry']],separators=(',',':')))
