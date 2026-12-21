from pathlib import Path
import numpy as np,csv,json
r=list(csv.DictReader(open('summary.csv')))
assert len(r)==5 and all(int(i['lost10'])>=int(i['lost15'])>=int(i['lost20']) for i in r)
v=lambda n:np.load('runs/'+n+'.npz')['vol'].sum(0)
diff=abs(v('combined').max()/v('fine').max()-1)*100
assert diff<.1
assert all(abs(v(i['scenario']).max()-float(i['peak_storage_m3']))<1 for i in r)
assert all(abs(float(i[k]))<.01 for i in r for k in ['runoff_err_pct','routing_err_pct'])
for i in r:
 a=np.load('runs/'+i['scenario']+'_depth.npy')
 assert abs(a.sum()*900-float(i['peak_storage_m3']))<1
 assert a.shape==(160,200)
print('Peak volume difference (%) under timestep refinement',diff)
print('All checks passed')
