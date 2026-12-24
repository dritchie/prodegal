"""Render the preselected IDs from stdin on Endymion, without policy inference."""
import sys,io,base64,time,json,gzip
import numpy as np
from PIL import Image
from rl_render import Worker
job=json.load(gzip.GzipFile(fileobj=sys.stdin.buffer))
size=job['size']
worker=Worker(size)
def render(id,g):
 global worker
 start=time.perf_counter()
 a=worker.request([(id,g)])
 row={'id':id,'seconds':time.perf_counter()-start}
 if isinstance(a,str):
  worker.close()
  worker=Worker(size)
  row['error']=a
 else:
  im=a[0]
  assert im.shape==(size,size,3) and np.isfinite(im).all()
  row['spread']=float(im.std(axis=(0,1)).mean())
  row['black']=float((im.max(2)<10).mean())
  row['chroma']=float(np.ptp(im,axis=2).mean())
  if size==900:
   row['solid']=not accept_render(im)
   if row['solid']:return row
   buf=io.BytesIO()
   Image.fromarray(im).save(buf,format='WEBP',lossless=True,method=1)
   row['image']=base64.b64encode(buf.getvalue()).decode()
 return row
try:
 if size!=900:
  for k in ['g','og']:render(0,job['rows'][0][k])
 quotas={False:285,True:15}
 for i,r in enumerate(job['rows']):
  if size==900:
   target=r['id']>=9500
   if quotas[target]==0:continue
   row=render(r['id'],r['g'])
   if 'image' in row:quotas[target]-=1
  else:
   row={'id':r['id']}
   for k in (['og','g'] if i%2 else ['g','og']):row[k]=render(r['id'],r[k])
  print(json.dumps(row),flush=True)
finally:worker.close()
