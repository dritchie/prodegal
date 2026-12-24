"""Run under the frozen renderer environment on Endymion."""
import json, sys, zlib, base64
import numpy as np
from rl_render import Worker
data=json.load(sys.stdin)
assert data['size']>=192
worker=Worker(data['size'])
try:
 for i,r in enumerate(data['requests']):
  row={'name':r['name']}
  try:
   result=worker.request([(i,r['program'])])
   if isinstance(result,str):
    raise ValueError(result[:450])
   im=result[0].astype(float)
   assert np.isfinite(im).all()
   ref=np.frombuffer(zlib.decompress(base64.b64decode(r['rgb'])),dtype=np.uint8).reshape(im.shape)
   diff=np.abs(im-ref)
   row['mae']=float(diff.mean())
   row['max']=int(diff.max())
   row['changed']=int(np.any(diff>0,axis=2).sum())
   row['range']=float(np.ptp(im))
  except Exception as e:
   if "EOFError" in str(e):raise
   row['error']=str(e)
   worker.close()
   worker=Worker(data['size'])
  print(json.dumps(row),flush=True)
finally:
 worker.close()
