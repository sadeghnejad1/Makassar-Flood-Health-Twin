import osmium,json,pyproj,numpy as np
from pathlib import Path
trans=pyproj.Transformer.from_crs(4326,32750,always_xy=True)
def xy(pt):
 x,y=trans.transform(pt.lon,pt.lat);return [round(x-767400,1),round(9434400-y,1)]
roads=[];care=[]
src='data/sulawesi.osm.pbf'
print(osmium.io.Reader(src).header().get('osmosis_replication_timestamp'))
flt=osmium.filter
class Get(osmium.SimpleHandler):
 def node(self,n):
  if n.tags.get('amenity') in ['hospital','clinic'] and 119.40<n.location.lon<119.48 and -5.17<n.location.lat<-5.1:care.append([n.tags.get('name',''),n.tags['amenity'],*xy(n.location),str(n.id)])
 def way(self,w):
  h=w.tags.get('highway','');a=w.tags.get('amenity','')
  if not len(w.nodes) or not w.nodes[0].location.valid():return
  b=w.nodes[0].location
  if not 119.38<b.lon<119.5 or not -5.19<b.lat<-5.08:return
  pts=[[n.ref,*xy(n.location)] for n in w.nodes if n.location.valid()]
  if a in ['hospital','clinic']:care.append([w.tags.get('name',''),a,*np.mean(pts,0)[1:].round(1),'w'+str(w.id)])
  if h.split('_')[0] in ['trunk','primary','secondary','tertiary','unclassified','service','residential','living','pedestrian','footway','path','steps'] and w.tags.get('access','') not in ['no','private'] and w.tags.get('foot')!='no':
   roads.append([h,w.tags.get('bridge','no')!='no',pts])
Get().apply_file(src,locations=True,filters=[flt.KeyFilter('highway','amenity')])
care=[c for c in care if 0<=c[2]<6000 and 0<=c[3]<4800]
print(len(roads),len(care),[c[:4] for c in care if c[1]=='hospital'])
Path('data/geo.json').write_text(json.dumps([roads,care]))
