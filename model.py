from pathlib import Path
import numpy as np, rasterio as rio, json, re, csv,datetime as dt
from rasterio.warp import reproject,Resampling
from scipy.ndimage import gaussian_filter,percentile_filter
from swmm.toolkit import solver,output,shared_enum as e
def grid(file,n,method):
 with rio.open('data/'+file+'.tif') as ds:
  a=np.empty((4800//n,6000//n),'float32')
  reproject(rio.band(ds,1),a,dst_transform=rio.transform.from_origin(767400,9434400,n,n),dst_crs='EPSG:32750',resampling=method,dst_nodata=-9999)
  assert (a>-100).all()
  return a
if Path('data/lc.tif').exists() and Path('data/dem.tif').exists():
 lc=grid('lc',10,Resampling.nearest)
 assert (lc>0).all()
 z=grid('dem',30,Resampling.bilinear)
 def agg(a,k):return a.reshape(4800//(k*10),k,-1,k).mean((1,3))
 water=agg(lc==80,3)>.5
 built=agg(lc==50,3)
 land=~water
 def zones(a):return a.reshape(8,20,10,20).transpose(0,2,1,3).reshape(80,400)
 # Surface model used only as a relative relief proxy
 base=gaussian_filter(percentile_filter(z,20,size=5),1.4)
 slope=np.hypot(*np.gradient(base,30))*100
 A=zones(land).sum(1)*900
 B=zones(built*land).sum(1)*900/A
 S=np.clip(np.median(zones(slope),1),.15,3)
 P=10+78*B
 print(z.min(),z.max(),A.min(),A.sum(),B.min(),B.max(),S.min(),S.max(),flush=True)
 assert min(A)>0
else:
 with np.load('data/grid.npz') as cache:
  z,base,built,land,A,B,S,P=[cache[k] for k in ('z','base','built','land','A','B','S','P')]
g=json.load(open('data/rain.json'))
h=g['hourly'];rain=np.array(h['precipitation'][1:])
assert len(rain)==71 and g['utc_offset_seconds']==28800 and h['precipitation'][0]==0
print('rain',rain.sum(),rain.max(),flush=True)
scenarios=[('reference',1,3),('constrained',1,1.5),('intense',1.5,3),('combined',1.5,1.5),('upgraded',1.5,5)]
Path('runs').mkdir(exist_ok=True)
def run(name,m,c,step=30):
 root='runs/'+name
 text="""[TITLE]
Makassar | conceptual drainage screening | WITA
[OPTIONS]
FLOW_UNITS CMS
INFILTRATION GREEN_AMPT
FLOW_ROUTING DYNWAVE
START_DATE 02/12/2023
REPORT_START_DATE 02/12/2023
END_DATE 02/16/2023
REPORT_STEP 00:15:00
WET_STEP 00:01:00
DRY_STEP 00:05:00
ROUTING_STEP 00:00:%02d
VARIABLE_STEP 0
[RAINGAGES]
ERA VOLUME 1:00 1 TIMESERIES RAIN
[TIMESERIES]
"""%step
 for i,r in enumerate(rain):
  d=dt.datetime(2023,2,12)+dt.timedelta(hours=i)
  text+=f'RAIN {d:%m/%d/%Y %H:%M} {m*r:.4f}\n'
 def section(k,fn):
  return '['+k+']\n'+'\n'.join(fn(i) for i in range(80))+'\n'
 text+=section('SUBCATCHMENTS',lambda i:f'Z{i} ERA J{i} {A[i]/1e4:.4f} {P[i]:.3f} {A[i]/300:.3f} {S[i]:.4f} 0')
 text+=section('SUBAREAS',lambda i:f'Z{i} 0.015 0.20 1.5 5 25 OUTLET')
 text+=section('INFILTRATION',lambda i:f'Z{i} 110 6 0.25')
 text+=section('STORAGE',lambda i:f'J{i} 0 3 0 FUNCTIONAL 0 1 {A[i]/10} 0 0')
 text+=section('OUTFALLS',lambda i:f'O{i} -1 FREE NO')
 text+=section('OUTLETS',lambda i:f'D{i} J{i} O{i} 0 TABULAR/DEPTH C{i} NO')
 text+=section('CURVES',lambda i:f'C{i} RATING 0 0\nC{i} 0.01 {A[i]*c/3.6e6:.8f}\nC{i} 3 {A[i]*c/3.6e6:.8f}')
 text+='[REPORT]\nSUBCATCHMENTS ALL\nNODES ALL\nLINKS NONE\n'
 Path(root+'.inp').write_text(text)
 solver.swmm_run(root+'.inp',root+'.rpt',root+'.out')
 report=Path(root+'.rpt').read_text()
 errors=[float(x) for x in re.findall(r'Continuity Error.*?([-+]?\d+\.\d+)',report)]
 print(name,errors,flush=True)
 assert len(errors)==2 and max(map(abs,errors))<1 and 'WARNING' not in report
 handle=output.init();output.open(handle,root+'.out');n=output.get_times(handle,e.Time.NUM_PERIODS)
 assert n==384
 q=np.array([output.get_subcatch_series(handle,i,e.SubcatchAttribute.RUNOFF_RATE,0,n-1) for i in range(80)])
 depth=np.array([output.get_node_series(handle,i,e.NodeAttribute.INVERT_DEPTH,0,n-1) for i in range(80)])
 output.close(handle)
 assert depth.max()<3
 np.savez(root+'.npz',q=q,vol=depth*A[:,None]/10,errors=errors)
 print('peak runoff, storage, time',q.sum(0).max(),(depth*A[:,None]/10).sum(0).max(),(depth*A[:,None]).sum(0).argmax(),flush=True)
if __name__=='__main__':
 print(solver.swmm_get_version())
 np.savez('data/grid.npz',z=z,base=base,built=built,land=land,A=A,B=B,S=S,P=P,rain=rain)
 for args in scenarios:run(*args)
 run('fine',1.5,1.5,15)
