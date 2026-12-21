import json,csv,base64,datetime as dt
import numpy as np
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.linear_model import LinearRegression
from pathlib import Path
from PIL import Image,ImageDraw
D=np.load('data/grid.npz')
z,land,built,A,S,P,rain=[D[k] for k in ['base','land','built','A','S','P','rain']]
roads,care=json.load(open('data/geo.json'))
hosp=[c for c in care if c[1]=='hospital' and c[0].lower().startswith(('rs','rumah sakit'))]
ids={};edges={};pts=[]
for typ,bridge,way in roads:
 last=None
 for nid,x,y in way:
  if not (0<=x<6000 and 0<=y<4800):last=None;continue
  if nid not in ids:ids[nid]=len(ids);pts.append([x,y])
  k=ids[nid]
  if last!=None and last!=k:edges[tuple(sorted((last,k)))]=(typ,bridge)
  last=k
pts=np.array(pts);u,v=np.array(list(edges)).T;dist=np.linalg.norm(pts[u]-pts[v],axis=1)
bridge=np.array([b for t,b in edges.values()])
tree=cKDTree(pts)
hd,hs=tree.query([c[2:4] for c in hosp])
print('roads, care, snap',len(edges),len(hosp),hd.max())
orig=np.array([(x,y) for x in range(60,6000,120) for y in range(60,4800,120) if built[y//30-2:y//30+2,x//30-2:x//30+2].mean()>=.5])
od,oi=tree.query(orig)
def reach(mask):
 graph=csr_matrix((np.maximum(.1,dist[mask]),(u[mask],v[mask])),shape=(len(pts),)*2)
 return dijkstra(graph,indices=hs,directed=False,min_only=True,limit=1500)[oi]+od<=1500
dry=reach(dist>=0)&(od<=120)
print('origins',len(orig),sum(od<=120),sum(dry))
parts=np.maximum(1,np.ceil(dist/10).astype(int));seg=np.repeat(np.arange(len(dist)),parts+1);frac=(np.arange(len(seg))-np.repeat(np.cumsum(parts+1)-parts-1,parts+1))/parts[seg]
xx,yy=((1-frac[:,None])*pts[u[seg]]+frac[:,None]*pts[v[seg]]).T
cell=(yy//30*200+xx//30).astype(int)
# road texture
img=Image.new('RGB',(2400,1920),'#141F2B')
pix=np.zeros((160,200,3))
for i,c in enumerate([(55,103,84),(119,130,126)]):pix+=np.array(c)*((1-built if i==0 else built)[:,:,None])
pix[~land]=[19,65,88]
img=Image.fromarray(pix.astype('uint8')).resize(img.size,Image.Resampling.BILINEAR)
dr=ImageDraw.Draw(img)
for flag in (False,True):
 for (i,j),(t,b) in edges.items():
  if (t.split('_')[0] in ('primary','trunk','secondary','tertiary'))==flag:dr.line([tuple(pts[i]*.4),tuple(pts[j]*.4)],fill=('#e8d4a8' if flag else '#a8b2af'),width=4 if flag else 1)
img.save('data/texture.jpg',quality=92)
def enc(a):return base64.b64encode(a.tobytes()).decode()
def zones(a):return a.reshape(8,20,10,20).transpose(0,2,1,3).reshape(80,400)
def back(a):return a.reshape(8,10,20,20).transpose(0,2,1,3).reshape(160,200)
# Level storage independently in each zone, excluding permanent water.
zz=np.where(zones(land),zones(z),1e6).astype(float)
sort=np.sort(zz,axis=1);cs=np.cumsum(sort,axis=1);num=np.arange(1,401)
def flood(V):
 h=np.min((cs+V[:,None]/900)/num,axis=1)
 out=back(np.maximum(0,h[:,None]-zz))
 assert np.max(abs(zones(out).sum(1)*900-V))<.01
 return out
def metrics(d,threshold):
 heights=np.maximum.reduceat(d.ravel()[cell],np.cumsum(parts+1)-parts-1)
 closed=(heights>=threshold)&~bridge
 lost=dry&~reach(~closed)
 return round(dist[closed].sum()/1000,3),lost
def export(name,rows):
 with open(name,'w',newline='',encoding='utf-8') as f:w=csv.writer(f);w.writerows(rows)
export('hospitals.csv',[['name','tag','x_from_west_m','y_from_north_m','osm_id','snap_m']]+[c+[round(d,1)] for c,d in zip(hosp,hd)])
obj=dict(z=z.round(2).tolist(),built=enc((built*100).astype('uint8')),land=enc(land.astype('uint8')),hosp=hosp,orig=orig[dry].tolist(),rain=rain.tolist(),sc=[])
sc=[('reference',1,3),('constrained',1,1.5),('intense',1.5,3),('combined',1.5,1.5),('upgraded',1.5,5)]
out=[['scenario','rain_mm','drain_mm_h','peak_Q_m3_s','peak_storage_m3','time_WITA','land_ge15cm_km2','flagged_road_km','lost10','lost15','lost20','dry_origins','runoff_err_pct','routing_err_pct']]
ts=[['scenario','hour','runoff_m3s','storage_m3','land_ge15cm_km2','flagged_km','lost15']]
for name,m,c in sc:
 run=np.load('runs/'+name+'.npz');V=run['vol'];q=run['q'].sum(0);peak=int(V.sum(0).argmax())
 frames=[]
 for j in sorted(set([*range(-1,384,4),peak])):
  vol=V[:,j] if j>=0 else A*0
  depth=flood(vol);km,lost=metrics(depth,.15)
  vals=[(j+1)/4,round(float(q[j]),2) if j>=0 else 0,round(vol.sum()),round((depth>=.15).sum()*.0009,4),km,int(lost.sum())]
  ts.append([name,*vals])
  frames.append([*vals,enc(np.rint(depth*1000).astype('<u2')),np.where(lost[dry])[0].tolist()])
  if j==peak:
   pk=len(frames)-1
   losses=[int(metrics(depth,t)[1].sum()) for t in (.1,.15,.2)]
   stamp=(dt.datetime(2023,2,12)+dt.timedelta(hours=vals[0])).isoformat()
   out.append([name,round(rain.sum()*m,2),c,round(q.max(),3),vals[2],stamp,*vals[3:5],*losses,dry.sum(),*run['errors']])
   np.save('runs/'+name+'_depth.npy',depth)
 obj['sc'].append(dict(name=name,m=m,c=c,pk=pk,frames=frames))
 print(out[-1],flush=True)
export('summary.csv',out);export('hourly.csv',ts)
# hold out contiguous east-west pairs of columns
X=np.c_[A/1e4,P,S];y=np.load('runs/reference.npz')['q'].max(1)
fold=np.arange(80)%10//2
pred=np.zeros((80,3))
for k in range(5):
 test=fold==k
 for j,model in enumerate([ExtraTreesRegressor(n_estimators=250,random_state=11),LinearRegression()]):
  pred[test,j]=model.fit(X[~test],y[~test]).predict(X[test])
 pred[test,2]=y[~test].mean()
obj['mae']=abs(pred-y[:,None]).mean(0).round(5).tolist()
obj['zone']=np.c_[X,y,pred[:,0]].round(4).tolist()
export('emulator.csv',[['zone','fold','land_ha','impervious_pct','slope_pct','swmm_peak','trees','linear','mean']]+np.c_[np.arange(80),fold,X,y,pred].tolist())
print('MAE',obj['mae'])
Path('data/scene.json').write_text(json.dumps(obj,separators=(',',':')))
