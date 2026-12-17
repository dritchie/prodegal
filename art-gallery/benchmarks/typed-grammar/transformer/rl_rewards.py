"""Frozen scoring models, graph evaluation, and fixed epoch-10 calibration."""
import json
from pathlib import Path
import subprocess
import sys
import time
import numpy as np
from PIL import Image
from transformers import SiglipVisionModel
import torch
from torch.nn import functional as F

from rl_policy import BATCH

HERE = Path(__file__).resolve().parent
from rl_render import Worker

SIGLIP = 'models/neighbor-pinned/75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'
ARCHIVE = 4096


class Scorer:
    def __init__(self):
        torch.set_num_threads(2)
        import rl_artclip
        self.artclip = rl_artclip.features
        self.siglip = SiglipVisionModel.from_pretrained(SIGLIP,local_files_only=True).eval().cuda()
        self.renderer = Worker()
        self.decoder = subprocess.Popen(['node',HERE/'evaluate.mjs','rollout'],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def close(self):
        self.decoder.stdin.close()
        self.decoder.wait()
        self.renderer.close()

    @torch.inference_mode()
    def score(self, ids, start):
        request = [dict(temp=1,index=start+i,ids=x) for i,x in enumerate(ids)]
        print(json.dumps(request,separators=(',',':')),file=self.decoder.stdin,flush=True)
        rows = json.loads(self.decoder.stdout.readline())
        assert len(rows)==len(ids)
        graphs = [(i,r.pop('graph')) for i,r in enumerate(rows) if r['stage']=='ready']
        pixels=self.renderer.render(graphs,rows)
        valid = sorted(pixels)
        if len(valid)<.9*len(rows):
            raise RuntimeError(('Excessive failures',[r.get('error') for r in rows if r['stage']!='ready'][:5]))
        features=[]
        for k in range(0,len(valid),32):
            indices=valid[k:k+32]
            imgs=[Image.fromarray(pixels[i]) for i in indices]
            scores=self.artclip([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in imgs])
            x=np.stack([np.asarray(im.resize((224,224),Image.Resampling.BILINEAR)) for im in imgs])
            x=torch.from_numpy(x).cuda().permute(0,3,1,2).float()/127.5-1
            features.append(F.normalize(self.siglip(pixel_values=x).pooler_output.float(),dim=-1).cpu())
            for i,s in zip(indices,scores.tolist(),strict=True):
                rows[i].update(stage='rendered',artclip=s)
        return rows,valid,torch.cat(features),pixels


def distance(x,archive):
    return 1-(x@archive.T).topk(5).values.mean(1)


def save(obj,path):
    tmp=path.with_suffix('.tmp')
    torch.save(obj,tmp)
    tmp.replace(path)


def calibrate(root):
    scorer=Scorer()
    all_rows=[]
    vectors=[]
    try:
        with (root/'calibration.jsonl').open() as f:
            for j in range(64):
                path=root/f'cal-{j:02}.pt'
                while True:
                    pos=f.tell()
                    line=f.readline()
                    if line.endswith('\n'):
                        break
                    f.seek(pos)
                    time.sleep(2)
                if not path.exists():
                    rows,_,emb,_=scorer.score(json.loads(line),j*BATCH)
                    save((rows,emb),path)
                rows,emb=torch.load(path,weights_only=True)
                all_rows.extend(r for r in rows if r['stage']=='rendered')
                vectors.append(emb)
                print('calibration scored',len(all_rows),flush=True)
    finally:
        scorer.close()
    vectors=torch.cat(vectors)
    archive=vectors[:ARCHIVE].clone()
    d=distance(vectors[ARCHIVE:],archive)
    q=torch.tensor([r['artclip'] for r in all_rows])
    stats=dict(count=len(q),mean=q.mean().item(),sd=q.std().item(),
               dmean=d.mean().item(),dsd=d.std().item(),
               nodes=float(np.median([r['generatedNodes'] for r in all_rows])))
    assert stats['sd']>0 and stats['dsd']>0 and len(q)>ARCHIVE
    save(dict(stats=stats,archive=archive),root/'reference.pt')
    (root/'reference.json').write_text(json.dumps(stats,allow_nan=False))
    print(stats,flush=True)


if __name__=='__main__':
    calibrate(Path(sys.argv[1]))
