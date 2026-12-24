"""Compare saved pilot inputs without regenerating or selecting new graphs."""
import base64, gzip, hashlib, io, json, sys, zlib
import numpy as np
from PIL import Image
from rl_render import Worker

for size in (900,192):
    payload=json.loads(gzip.decompress(sys.stdin.buffer.read(int(sys.stdin.buffer.readline()))))
    worker=Worker(size)
    try:
        for i,row in enumerate(payload):
            idx=row["id"]
            result=worker.request([(idx,row["g"])])
            out=dict(size=size,id=idx)
            if isinstance(result,str):
                out["error"]=result
                worker.close()
                worker=Worker(size)
            else:
                im=result[0]
                assert im.shape==(size,size,3)
                out["hash"]=hashlib.sha256(im.tobytes()).hexdigest()
                if "ref" in row:
                    ref=np.frombuffer(zlib.decompress(base64.b64decode(row["ref"])),np.uint8).reshape(im.shape)
                    delta=np.abs(im.astype(float)-ref)
                    out.update(mae=float(delta.mean()),peak=int(delta.max()),changed=int(np.any(delta,axis=2).sum()))
            print(json.dumps(out),flush=True)
    finally:
        worker.close()
