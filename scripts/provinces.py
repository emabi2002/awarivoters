import requests,json
from shapely.geometry import shape
from shapely import union_all,make_valid
from collections import defaultdict
url='https://services6.arcgis.com/C0HVLQJI37vYnazu/ArcGIS/rest/services/PNG_adm3_pop/FeatureServer/0/query'
groups=defaultdict(list)
def emit(key,g):
 g=g.simplify(.002,preserve_topology=True)
 parts=[g] if g.geom_type=='Polygon' else [v for v in g.geoms if v.geom_type=='Polygon']
 parts.sort(key=lambda p:-p.area)
 if not parts:return
 a=parts[0].representative_point()
 def pt(x,y):return [round((x-140)*1000),round((1-y)*1000)]
 path=''
 for poly in parts:
  if poly.area<parts[0].area*.0002:continue
  for ring in [poly.exterior,*poly.interiors]:
   path+='M'+' '.join('%d,%d'%tuple(pt(x,y)) for x,y in ring.coords)+'Z'
 print('SHAPE='+json.dumps([*key,*pt(a.x,a.y),path]))
for start in range(0,600,50):
 r=requests.get(url,params=dict(where='1=1',outFields='ADM1_EN,ADM2_EN,ADM3_EN',outSR=4326,f='geojson',resultOffset=start,resultRecordCount=50,maxAllowableOffset=.001),timeout=60)
 data=r.json()
 print('PAGE',start,len(data.get('features',[])),data.get('error'))
 for f in data['features']:
  p,d,l=[f['properties']['ADM%d_EN'%i] for i in [1,2,3]]
  g=make_valid(shape(f['geometry']))
  groups[p,d].append(g)
  emit((p,d,l),g)
 if len(data['features'])<50:break
for (p,d),gs in groups.items():emit((p,d,''),union_all(gs))
