import json,base64,numpy as np
from pathlib import Path
obj=json.load(open('data/scene.json'))
for sc in obj['sc']:
 for f in sc['frames']:
  v=np.frombuffer(base64.b64decode(f[6]),dtype='<u2')
  i=np.where(v>0)[0]
  f[6]=base64.b64encode(np.stack([i,v[i]],axis=1).astype('<u2').tobytes()).decode()
obj['z']=np.round(obj['z'],2).tolist()
obj['tex']='data:image/jpeg;base64,'+base64.b64encode(Path('data/texture.jpg').read_bytes()).decode()
s=Path('layout.html').read_text(encoding='utf8').replace('/*LIB*/',Path('data/three.min.js').read_text(encoding='utf8')).replace('/*LICENSE*/',Path('data/three-license.txt').read_text()).replace('/*SCENE*/',json.dumps(obj,separators=(',',':')))
Path('Makassar_Twin.html').write_text(s,encoding='utf8')
