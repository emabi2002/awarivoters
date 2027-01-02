import requests,json
from shapely.geometry import shape
meta=requests.get('https://www.geoboundaries.org/api/current/gbOpen/PNG/ADM1/',timeout=45)
print(meta.status_code,meta.text[:1500])
try:
 url=meta.json()['simplifiedGeometryGeoJSON'].replace('github.com/wmgeolab/geoBoundaries/raw/','media.githubusercontent.com/media/wmgeolab/geoBoundaries/')
 data=requests.get(url,timeout=60).json()
except Exception:
 data=requests.get('https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/PNG/ADM1/geoBoundaries-PNG-ADM1_simplified.geojson',timeout=60).json()
for f in data['features']:
 g=shape(f['geometry']).simplify(.025,preserve_topology=True)
 a=g.representative_point()
 path=''
 for poly in getattr(g,'geoms',[g]):
  if poly.area<.001 and g.area>.01:continue
  path+='M'+' '.join(f'{round((x-140)*70)},{round((1-y)*70)}' for x,y in poly.exterior.coords)+'Z'
 print('GEO='+json.dumps([f['properties']['shapeName'],round((a.x-140)*70),round((1-a.y)*70),path]))
