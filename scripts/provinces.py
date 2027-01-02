import requests,re,json
s=requests.get('https://pngelections.devpolicy.org/electorate-maps/',timeout=30).text
print(re.findall(r'https://ausnatuni.maps.arcgis.com/[^"<> ]+',s)[:4])
for id in set(re.findall(r'[a-f0-9]{32}',s)):
 if id not in ''.join(re.findall(r'https://ausnatuni.maps.arcgis.com/[^"<> ]+',s)):continue
 r=requests.get('https://www.arcgis.com/sharing/rest/content/items/'+id+'/data?f=json',timeout=30).json()
 print('DATA',str(r)[:480])
 for a in r.get('operationalLayers',[]): print('LAYER',a.get('title'),a.get('url'),a.keys())
